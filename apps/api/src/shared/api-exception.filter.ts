import { ArgumentsHost, Catch, HttpException, HttpStatus } from '@nestjs/common';
import { BaseExceptionFilter, HttpAdapterHost } from '@nestjs/core';
import type { ApiError } from '@learnflow/contracts';
import type { Response } from 'express';

@Catch()
export class ApiExceptionFilter extends BaseExceptionFilter {
  constructor(adapterHost: HttpAdapterHost) {
    super(adapterHost.httpAdapter);
  }

  override catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const status =
      exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const exceptionResponse =
      exception instanceof HttpException ? exception.getResponse() : undefined;
    const message =
      typeof exceptionResponse === 'object' &&
      exceptionResponse !== null &&
      'message' in exceptionResponse
        ? String(exceptionResponse.message)
        : status === HttpStatus.INTERNAL_SERVER_ERROR
          ? 'Đã xảy ra lỗi nội bộ.'
          : 'Yêu cầu không hợp lệ.';

    const body: ApiError = {
      code: `HTTP_${status}`,
      message,
      requestId: String(response.locals.requestId ?? 'unknown'),
    };
    if (status === HttpStatus.INTERNAL_SERVER_ERROR && exception instanceof Error) {
      console.error(
        JSON.stringify({
          level: 'error',
          service: 'api',
          message: 'unhandled request error',
          requestId: body.requestId,
          errorName: exception.name,
          errorMessage: exception.message,
        }),
      );
    }
    response.status(status).json(body);
  }
}
