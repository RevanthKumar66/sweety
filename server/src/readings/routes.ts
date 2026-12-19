import { Router, type NextFunction, type Request, type Response } from 'express';
import type { AuthRuntime } from '../auth/routes.js';
import { assertSessionCsrf } from '../auth/csrf.js';
import { createAuthMiddleware, requireAuth } from '../auth/middleware.js';
import { AUTH_MESSAGES } from '../auth/messages.js';
import { kolkataCalendarDate } from '../calendar.js';
import { withRepeatableRead } from '../db/pool.js';
import { HttpError, isDatabaseUnavailable } from '../http/errors.js';
import { disablePublicCache } from '../http/security-headers.js';
import { READING_MESSAGES, duplicateSlotMessage } from './messages.js';
import {
  countOwnedReadings,
  countOwnedReadingsOnDate,
  deleteOwnedReading,
  findOwnedReading,
  insertReading,
  listOwnedReadings,
  updateOwnedReading,
} from './queries.js';
import {
  isValidationFailure,
  parseReadingBody,
  parseReadingId,
  parseReadingListQuery,
} from './validation.js';

const UNIQUE_SLOT_CONSTRAINT = 'glucose_readings_user_date_slot_unique';

function asyncHandler(handler: (req: Request, res: Response, next: NextFunction) => Promise<void>) {
  return (req: Request, res: Response, next: NextFunction) => {
    void handler(req, res, next).catch(next);
  };
}

function pgConstraint(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'constraint' in error) {
    const constraint = (error as { constraint?: unknown }).constraint;
    return typeof constraint === 'string' ? constraint : undefined;
  }
  return undefined;
}

function pgErrorCode(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === 'string' ? code : undefined;
  }
  return undefined;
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

function notFound(): HttpError {
  return new HttpError(404, 'NOT_FOUND', READING_MESSAGES.notFound);
}

export function createReadingsRouter(runtime?: AuthRuntime): Router {
  const router = Router();

  router.use((_req, res, next) => {
    disablePublicCache(res);
    next();
  });

  if (!runtime) {
    const unavailable = (_req: Request, _res: Response, next: NextFunction) => {
      next(new HttpError(503, 'SERVICE_UNAVAILABLE', AUTH_MESSAGES.unavailable));
    };
    router.get('/readings', unavailable);
    router.post('/readings', unavailable);
    router.get('/readings/:id', unavailable);
    router.put('/readings/:id', unavailable);
    router.delete('/readings/:id', unavailable);
    return router;
  }

  const activeRuntime = runtime;
  const requireSession = createAuthMiddleware(activeRuntime);

  function readPathId(value: string | string[] | undefined): string | undefined {
    return parseReadingId(typeof value === 'string' ? value : undefined);
  }

  async function classifyCreateConflict(
    userId: string,
    readingDate: string,
    timeSlot: Parameters<typeof duplicateSlotMessage>[0],
  ) {
    const count = await countOwnedReadingsOnDate(activeRuntime.pool, userId, readingDate);
    if (count >= 4) {
      throw new HttpError(409, 'DAILY_LIMIT', READING_MESSAGES.dailyLimit);
    }
    throw new HttpError(409, 'DUPLICATE_SLOT', duplicateSlotMessage(timeSlot));
  }

  async function classifyUpdateConflict(
    userId: string,
    readingId: string,
    destinationDate: string,
    destinationSlot: Parameters<typeof duplicateSlotMessage>[0],
  ) {
    const current = await findOwnedReading(activeRuntime.pool, userId, readingId);
    if (!current) {
      throw notFound();
    }

    const destinationCount = await countOwnedReadingsOnDate(
      activeRuntime.pool,
      userId,
      destinationDate,
    );
    if (current.readingDate !== destinationDate && destinationCount >= 4) {
      throw new HttpError(409, 'DAILY_LIMIT', READING_MESSAGES.dailyLimit);
    }
    throw new HttpError(409, 'DUPLICATE_SLOT', duplicateSlotMessage(destinationSlot));
  }

  router.get(
    '/readings',
    requireSession,
    asyncHandler(async (req, res) => {
      try {
        const session = requireAuth(req);
        const parsed = parseReadingListQuery(req.query as Record<string, unknown>);
        if (isValidationFailure(parsed)) {
          throw validationError(parsed);
        }

        const offset = (parsed.page - 1) * parsed.pageSize;
        const result = await withRepeatableRead(activeRuntime.pool, async (client) => {
          const totalItems = await countOwnedReadings(client, {
            userId: session.user.id,
            from: parsed.from,
            to: parsed.to,
            timeSlot: parsed.timeSlot,
          });
          const items =
            totalItems === 0 || offset >= totalItems
              ? []
              : await listOwnedReadings(client, {
                  userId: session.user.id,
                  from: parsed.from,
                  to: parsed.to,
                  timeSlot: parsed.timeSlot,
                  limit: parsed.pageSize,
                  offset,
                });
          return { items, totalItems };
        });

        const totalPages =
          result.totalItems === 0 ? 0 : Math.ceil(result.totalItems / parsed.pageSize);
        res.status(200).json({
          items: result.items,
          page: parsed.page,
          pageSize: parsed.pageSize,
          totalItems: result.totalItems,
          totalPages,
        });
      } catch (error) {
        mapInfrastructure(error);
      }
    }),
  );

  router.post(
    '/readings',
    requireSession,
    asyncHandler(async (req, res) => {
      try {
        const session = requireAuth(req);
        assertSessionCsrf(req, activeRuntime.config, session);
        const parsed = parseReadingBody(req.body, kolkataCalendarDate(activeRuntime.now()));
        if (isValidationFailure(parsed)) {
          throw validationError(parsed);
        }

        try {
          const reading = await insertReading(
            activeRuntime.pool,
            session.user.id,
            parsed.readingDate,
            parsed.timeSlot,
            parsed.glucoseMgDl,
          );
          res.status(201).json(reading);
        } catch (error) {
          if (pgErrorCode(error) === '23505' && pgConstraint(error) === UNIQUE_SLOT_CONSTRAINT) {
            await classifyCreateConflict(session.user.id, parsed.readingDate, parsed.timeSlot);
          }
          throw error;
        }
      } catch (error) {
        mapInfrastructure(error);
      }
    }),
  );

  router.get(
    '/readings/:id',
    requireSession,
    asyncHandler(async (req, res) => {
      try {
        const session = requireAuth(req);
        const readingId = readPathId(req.params.id);
        if (!readingId) {
          throw notFound();
        }

        const reading = await findOwnedReading(activeRuntime.pool, session.user.id, readingId);
        if (!reading) {
          throw notFound();
        }
        res.status(200).json(reading);
      } catch (error) {
        mapInfrastructure(error);
      }
    }),
  );

  router.put(
    '/readings/:id',
    requireSession,
    asyncHandler(async (req, res) => {
      try {
        const session = requireAuth(req);
        assertSessionCsrf(req, activeRuntime.config, session);
        const readingId = readPathId(req.params.id);
        if (!readingId) {
          throw notFound();
        }

        const parsed = parseReadingBody(req.body, kolkataCalendarDate(activeRuntime.now()));
        if (isValidationFailure(parsed)) {
          throw validationError(parsed);
        }

        try {
          const reading = await updateOwnedReading(
            activeRuntime.pool,
            session.user.id,
            readingId,
            parsed.readingDate,
            parsed.timeSlot,
            parsed.glucoseMgDl,
          );
          if (!reading) {
            throw notFound();
          }
          res.status(200).json(reading);
        } catch (error) {
          if (pgErrorCode(error) === '23505' && pgConstraint(error) === UNIQUE_SLOT_CONSTRAINT) {
            await classifyUpdateConflict(
              session.user.id,
              readingId,
              parsed.readingDate,
              parsed.timeSlot,
            );
          }
          throw error;
        }
      } catch (error) {
        mapInfrastructure(error);
      }
    }),
  );

  router.delete(
    '/readings/:id',
    requireSession,
    asyncHandler(async (req, res) => {
      try {
        const session = requireAuth(req);
        assertSessionCsrf(req, activeRuntime.config, session);
        const readingId = readPathId(req.params.id);
        if (!readingId) {
          throw notFound();
        }

        const deleted = await deleteOwnedReading(activeRuntime.pool, session.user.id, readingId);
        if (!deleted) {
          throw notFound();
        }
        res.status(204).send();
      } catch (error) {
        mapInfrastructure(error);
      }
    }),
  );

  return router;
}
