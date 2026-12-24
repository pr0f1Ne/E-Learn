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
  app.enableShutdownHooks();
  const port = Number(process.env.PORT ?? process.env.API_PORT ?? 3000);
  await app.listen(port, '0.0.0.0');
}

void bootstrap();
