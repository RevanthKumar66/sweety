import { Router, type NextFunction, type Request, type Response } from 'express';
import type { AuthRuntime } from '../auth/routes.js';
import { createAuthMiddleware, requireAuth } from '../auth/middleware.js';
import { AUTH_MESSAGES } from '../auth/messages.js';
import { kolkataCalendarDate, monthToDateRange, previousMonthRange } from '../calendar.js';
import { HttpError, isDatabaseUnavailable } from '../http/errors.js';
import { disablePublicCache } from '../http/security-headers.js';
import { REPORT_MESSAGES } from './messages.js';
import { loadDailyReport, loadRangeReport } from './queries.js';
import { isValidationFailure, parseReportDateQuery } from './validation.js';

function asyncHandler(handler: (req: Request, res: Response, next: NextFunction) => Promise<void>) {
  return (req: Request, res: Response, next: NextFunction) => {
    void handler(req, res, next).catch(next);
  };
}

function mapInfrastructure(error: unknown): never {
  if (error instanceof HttpError) {
    throw error;
  }
  if (isDatabaseUnavailable(error)) {
    throw new HttpError(503, 'SERVICE_UNAVAILABLE', AUTH_MESSAGES.unavailable);
  }
  throw error;
}

function validationError(failure: { message: string; fields: Record<string, string> }): HttpError {
  return new HttpError(400, 'VALIDATION_ERROR', failure.message, { fields: failure.fields });
}

export function createReportsRouter(runtime?: AuthRuntime): Router {
  const router = Router();

  router.use((_req, res, next) => {
    disablePublicCache(res);
    next();
  });

  if (!runtime) {
    const unavailable = (_req: Request, _res: Response, next: NextFunction) => {
      next(new HttpError(503, 'SERVICE_UNAVAILABLE', AUTH_MESSAGES.unavailable));
    };
    router.get('/reports/daily', unavailable);
    router.get('/reports/month-to-date', unavailable);
    router.get('/reports/monthly', unavailable);
    return router;
  }

  const activeRuntime = runtime;
  const requireSession = createAuthMiddleware(activeRuntime);

  function readReportDate(req: Request): string {
    const parsed = parseReportDateQuery(
      req.query as Record<string, unknown>,
      kolkataCalendarDate(activeRuntime.now()),
    );
    if (isValidationFailure(parsed)) {
      throw validationError(parsed);
    }
    return parsed.date;
  }

  router.get(
    '/reports/daily',
    requireSession,
    asyncHandler(async (req, res) => {
      try {
        const session = requireAuth(req);
        const date = readReportDate(req);
        const report = await loadDailyReport(activeRuntime.pool, session.user.id, date);
        res.status(200).json(report);
      } catch (error) {
        mapInfrastructure(error);
      }
    }),
  );

  router.get(
    '/reports/month-to-date',
    requireSession,
    asyncHandler(async (req, res) => {
      try {
        const session = requireAuth(req);
        const date = readReportDate(req);
        const range = monthToDateRange(date);
        const report = await loadRangeReport(
          activeRuntime.pool,
          session.user.id,
          range.from,
          range.to,
        );
        res.status(200).json(report);
      } catch (error) {
        mapInfrastructure(error);
      }
    }),
  );

  router.get(
    '/reports/monthly',
    requireSession,
    asyncHandler(async (req, res) => {
      try {
        const session = requireAuth(req);
        const date = readReportDate(req);
        const range = previousMonthRange(date);
        if (!range) {
          throw validationError({
            message: REPORT_MESSAGES.rangeUnsupported,
            fields: { date: REPORT_MESSAGES.rangeUnsupported },
          });
        }
        const report = await loadRangeReport(
          activeRuntime.pool,
          session.user.id,
          range.from,
          range.to,
        );
        res.status(200).json(report);
      } catch (error) {
        mapInfrastructure(error);
      }
    }),
  );

  return router;
}
