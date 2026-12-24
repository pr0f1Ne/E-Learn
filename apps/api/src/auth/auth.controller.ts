import {
  Body,
  Controller,
  Inject,
  Get,
  Headers,
  HttpCode,
  Ip,
  Post,
  Req,
  Res,
  UnprocessableEntityException,
} from '@nestjs/common';
import { loginRequestSchema, registerRequestSchema } from '@learnflow/contracts';
import type { AuthSessionResponse } from '@learnflow/contracts';
import type { Request, Response } from 'express';
import { AuthService, sessionToken } from './auth.service.js';
import { LoginRateLimiter } from './login-rate-limiter.service.js';

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(LoginRateLimiter) private readonly rateLimiter: LoginRateLimiter,
  ) {}

  @Post('register')
  async register(
    @Body() input: unknown,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthSessionResponse> {
    const parsed = registerRequestSchema.safeParse(input);
    if (!parsed.success) throw new UnprocessableEntityException('Dữ liệu đăng ký không hợp lệ.');
    const result = await this.auth.register(parsed.data.email, parsed.data.password);
    setSessionCookie(response, result.token);
    return result.body;
  }

  @Post('login')
  @HttpCode(200)
  async login(
    @Body() input: unknown,
    @Ip() ip: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthSessionResponse> {
    const parsed = loginRequestSchema.safeParse(input);
    if (!parsed.success) throw new UnprocessableEntityException('Dữ liệu đăng nhập không hợp lệ.');
    const key = `${ip}:${parsed.data.email.trim().toLowerCase()}`;
    await this.rateLimiter.assertAllowedDistributed(key);
    try {
      const result = await this.auth.login(parsed.data.email, parsed.data.password);
      await this.rateLimiter.clearDistributed(key);
      setSessionCookie(response, result.token);
      return result.body;
    } catch (error) {
      await this.rateLimiter.recordFailureDistributed(key);
      throw error;
    }
  }

  @Post('logout')
  @HttpCode(204)
  async logout(
    @Req() request: Request,
    @Headers('x-csrf-token') csrfToken: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.auth.logout(sessionToken(request.headers.cookie), csrfToken);
    response.clearCookie('learnflow_session', sessionCookieOptions());
  }

  @Get('me')
  async me(@Req() request: Request): Promise<AuthSessionResponse> {
    return this.auth.refreshSession(sessionToken(request.headers.cookie));
  }
}

function setSessionCookie(response: Response, token: string): void {
  response.cookie('learnflow_session', token, {
    ...sessionCookieOptions(),
    maxAge: 7 * 24 * 60 * 60_000,
  });
}

function sessionCookieOptions() {
  const webOrigin = (process.env.WEB_ORIGIN ?? '').trim();
  const isHttpsOrigin = webOrigin.startsWith('https://');
  const secure =
    process.env.COOKIE_SECURE === 'true'
      ? true
      : process.env.COOKIE_SECURE === 'false'
        ? false
        : process.env.NODE_ENV === 'production' && (isHttpsOrigin || !webOrigin);
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure,
    path: '/',
  };
}
