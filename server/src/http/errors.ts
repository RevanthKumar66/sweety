import type { ErrorRequestHandler, RequestHandler } from 'express';

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    fields?: Record<string, string>;
  };
}

export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields?: Record<string, string>;
  readonly retryAfterSeconds?: number;

  constructor(
    status: number,
    code: string,
    message: string,
    options?: { fields?: Record<string, string>; retryAfterSeconds?: number },
  ) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.fields = options?.fields;
    this.retryAfterSeconds = options?.retryAfterSeconds;
  }
}

export function sendError(
  code: string,
  message: string,
  fields?: Record<string, string>,
): ApiErrorBody {
  return {
    error: fields ? { code, message, fields } : { code, message },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readStatus(error: unknown): number | undefined {
  if (!isRecord(error)) {
    return undefined;
  }

  if (typeof error.status === 'number') {
    return error.status;
  }

  if (typeof error.statusCode === 'number') {
    return error.statusCode;
  }

  return undefined;
}

function isJsonParseError(error: unknown): boolean {
  if (!isRecord(error)) {
    return false;
  }

  if (error.type === 'entity.parse.failed') {
    return true;
  }

  return error instanceof SyntaxError && readStatus(error) === 400;
}

function isPayloadTooLarge(error: unknown): boolean {
  return isRecord(error) && error.type === 'entity.too.large';
}

export function isDatabaseUnavailable(error: unknown): boolean {
  if (!isRecord(error)) {
    return false;
  }

  const code = typeof error.code === 'string' ? error.code : undefined;
  if (
    code === 'ECONNREFUSED' ||
    code === 'ECONNRESET' ||
    code === 'ETIMEDOUT' ||
    code === 'ENOTFOUND' ||
    code === '57P01' ||
    code === '57P02' ||
    code === '57P03' ||
    code === '53300'
  ) {
    return true;
  }

  return (
    error instanceof Error && /connect|timeout|ECONNREFUSED|not queryable/i.test(error.message)
  );
}

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json(sendError('NOT_FOUND', 'The requested resource was not found.'));
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof HttpError) {
    if (error.retryAfterSeconds !== undefined) {
      res.setHeader('Retry-After', String(error.retryAfterSeconds));
    }
    res.status(error.status).json(sendError(error.code, error.message, error.fields));
    return;
  }

  if (isJsonParseError(error)) {
    res.status(400).json(sendError('VALIDATION_ERROR', 'Request body must be valid JSON.'));
    return;
  }

  if (isPayloadTooLarge(error)) {
    res.status(413).json(sendError('VALIDATION_ERROR', 'Request body is too large.'));
    return;
  }

  if (isDatabaseUnavailable(error)) {
    res
      .status(503)
      .json(sendError('SERVICE_UNAVAILABLE', 'The service is temporarily unavailable.'));
    return;
  }

  console.error('Unexpected server error');
  res.status(500).json(sendError('INTERNAL_ERROR', 'An unexpected error occurred.'));
};
