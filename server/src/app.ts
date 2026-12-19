import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import express, { type Express } from 'express';
import { createAuthRouter, type AuthRuntime } from './auth/routes.js';
import { errorHandler, notFoundHandler } from './http/errors.js';
import { requestLog } from './http/request-log.js';
import { securityHeaders } from './http/security-headers.js';
import { createReadingsRouter } from './readings/routes.js';
import { createReportsRouter } from './reports/routes.js';
import { healthRouter } from './routes/health.js';
import { createReadyRouter, type ReadinessChecker } from './routes/ready.js';

export interface CreateAppOptions {
  serveClient?: boolean;
  clientDistPath?: string;
  logRequests?: boolean;
  checkReadiness?: ReadinessChecker;
  auth?: AuthRuntime;
}

export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();
  const serveClient = options.serveClient ?? false;
  const clientDistPath = options.clientDistPath;

  app.disable('x-powered-by');
  app.set('trust proxy', false);
  app.use(securityHeaders);
  app.use(express.json({ limit: '32kb' }));

  if (options.logRequests) {
    app.use(requestLog);
  }

  app.use('/api', healthRouter);
  app.use('/api', createReadyRouter(options.checkReadiness));
  app.use('/api', createAuthRouter(options.auth));
  app.use('/api', createReadingsRouter(options.auth));
  app.use('/api', createReportsRouter(options.auth));

  app.use('/api', notFoundHandler);

  if (serveClient) {
    if (!clientDistPath || !existsSync(clientDistPath)) {
      throw new Error('Client build output is missing. Run the production build before starting.');
    }

    app.use(express.static(clientDistPath));
    app.get('/{*path}', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }

      res.sendFile(resolve(clientDistPath, 'index.html'));
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
