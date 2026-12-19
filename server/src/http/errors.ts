import type { ErrorRequestHandler, RequestHandler } from 'express';

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
  };
}

export function sendError(code: string, message: string): ApiErrorBody {
  return {
    error: {
      code,
      message,
    },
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

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json(sendError('NOT_FOUND', 'The requested resource was not found.'));
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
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

  console.error('Unexpected server error');
  res.status(500).json(sendError('INTERNAL_ERROR', 'An unexpected error occurred.'));
};
