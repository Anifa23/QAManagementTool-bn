import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { ZodValidationException } from 'nestjs-zod';
import { ZodError } from 'zod';

export interface ErrorResponseBody {
  statusCode: number;
  error: string;
  /** Plain words a person can act on (NFR-UX-1). */
  message: string;
  /** Per-field problems, on validation errors only. */
  details?: { path: string; message: string }[];
  path: string;
  timestamp: string;
}

function isPayloadTooLarge(exception: unknown): boolean {
  return (
    exception instanceof Error &&
    (exception as Error & { type?: string }).type === 'entity.too.large'
  );
}

/**
 * One error shape for every failure. Unexpected errors are logged in full and
 * answered with a generic message, so internals never reach the client.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let error = 'Internal Server Error';
    let message = 'Something went wrong on our side. Please try again.';
    let details: ErrorResponseBody['details'];

    if (exception instanceof ZodValidationException) {
      statusCode = exception.getStatus();
      error = 'Bad Request';
      message = 'Some of the details sent are missing or not valid.';
      const zodError = exception.getZodError();
      if (zodError instanceof ZodError) {
        details = zodError.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        }));
      }
    } else if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
        error = exception.name;
      } else {
        const parsed = body as { message?: string | string[]; error?: string };
        message = Array.isArray(parsed.message)
          ? parsed.message.join('. ')
          : (parsed.message ?? exception.message);
        error = parsed.error ?? exception.name;
      }
    } else if (isPayloadTooLarge(exception)) {
      // Thrown by the body parser, so it isn't one of Nest's exceptions.
      statusCode = HttpStatus.PAYLOAD_TOO_LARGE;
      error = 'Payload Too Large';
      message =
        "That's too large to send. Shorten it, or split it into smaller parts.";
    } else {
      this.logger.error(
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    const payload: ErrorResponseBody = {
      statusCode,
      error,
      message,
      ...(details ? { details } : {}),
      path: request.originalUrl,
      timestamp: new Date().toISOString(),
    };
    response.status(statusCode).json(payload);
  }
}
