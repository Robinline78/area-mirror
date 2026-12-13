import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Request, Response } from 'express';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const statusCode =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const code = HttpStatus[statusCode]
      ? String(HttpStatus[statusCode])
      : 'HTTP_ERROR';
    const message = this.getSafeMessage(exception, statusCode);
    const errors = this.getValidationErrors(exception);

    response.status(statusCode).json({
      statusCode,
      code,
      message,
      ...(errors ? { errors } : {}),
      timestamp: new Date().toISOString(),
      path: request.path,
    });
  }

  private getValidationErrors(exception: unknown): unknown[] | undefined {
    if (!(exception instanceof HttpException)) return undefined;
    const body = exception.getResponse();
    if (typeof body !== 'object' || body === null || !('errors' in body)) return undefined;
    const errors = (body as { errors?: unknown }).errors;
    return Array.isArray(errors) ? errors : undefined;
  }

  private getSafeMessage(exception: unknown, statusCode: number): string {
    if (statusCode >= HttpStatus.INTERNAL_SERVER_ERROR) {
      return statusCode === HttpStatus.SERVICE_UNAVAILABLE
        ? 'Service unavailable'
        : 'Internal server error';
    }

    if (!(exception instanceof HttpException)) return 'Request failed';

    const exceptionResponse = exception.getResponse();
    if (typeof exceptionResponse === 'string') return exceptionResponse;

    const details = (exceptionResponse as { message?: unknown }).message;
    if (typeof details === 'string') return details;
    if (Array.isArray(details)) {
      return details.filter((detail): detail is string => typeof detail === 'string').join('; ');
    }

    return exception.message;
  }
}
