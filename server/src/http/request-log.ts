import type { RequestHandler } from 'express';

export function pathForLog(originalUrl: string): string {
  const queryIndex = originalUrl.indexOf('?');
  const path = queryIndex === -1 ? originalUrl : originalUrl.slice(0, queryIndex);
  return path === '' ? '/' : path;
}

export const requestLog: RequestHandler = (req, res, next) => {
  const started = Date.now();

  res.on('finish', () => {
    const durationMs = Date.now() - started;
    console.info(`${req.method} ${pathForLog(req.originalUrl)} ${res.statusCode} ${durationMs}ms`);
  });

  next();
};
