import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { HttpAdapterHost, NestFactory } from '@nestjs/core';
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module.js';
import { ApiExceptionFilter } from './shared/api-exception.filter.js';
import { loadRootEnvironment } from './config/environment.js';

async function bootstrap(): Promise<void> {
  loadRootEnvironment();
  const app = await NestFactory.create(AppModule, { bodyParser: true });
  app.setGlobalPrefix('api/v1');

  const webOrigin = process.env.WEB_ORIGIN?.trim();
  if (webOrigin) {
    app.enableCors({
      origin: webOrigin.split(',').map((o) => o.trim()).filter(Boolean),
      credentials: true,
    });
  }

  app.use((request: Request, response: Response, next: NextFunction) => {
    const supplied = request.header('x-request-id');
    const requestId = supplied && supplied.length <= 128 ? supplied : randomUUID();
    response.locals.requestId = requestId;
    response.setHeader('x-request-id', requestId);
    next();
  });

  const adapterHost = app.get(HttpAdapterHost);
  app.useGlobalFilters(new ApiExceptionFilter(adapterHost));

  // Trang thông tin gốc cho API server (thay vì 404 Cannot GET / khi truy cập trực tiếp domain Render)
  const httpApp = app.getHttpAdapter().getInstance() as {
    get: (path: string, handler: (req: Request, res: Response) => void) => void;
  };
  httpApp.get('/', (_req: Request, res: Response) => {
    res.json({
      service: 'LearnFlow University Portal & LMS API',
      status: 'ok',
      webPortal: process.env.WEB_ORIGIN ?? 'http://localhost:5173',
      endpoints: {
        healthLive: '/api/v1/health/live',
        healthReady: '/api/v1/health/ready',
        auth: '/api/v1/auth/login | /api/v1/auth/register | /api/v1/auth/me',
        courses: '/api/v1/courses | /api/v1/courses/:courseId',
        curriculum: '/api/v1/curriculum/CN8',
        quizzes: '/api/v1/lessons/:lessonId/quiz',
        aiTutor: '/api/v1/ai/status | /api/v1/ai/chat/stream | /api/v1/ai/metrics',
      },
    });
  });

  app.enableShutdownHooks();
  const port = Number(process.env.PORT ?? process.env.API_PORT ?? 3000);
  await app.listen(port, '0.0.0.0');
}

void bootstrap();
