import { Router } from 'express';
import { sendError } from '../http/errors.js';
import type { ReadinessResult } from '../db/ready.js';

export type ReadinessChecker = () => Promise<ReadinessResult>;

export function createReadyRouter(checkReadiness?: ReadinessChecker): Router {
  const router = Router();

  router.get('/ready', async (_req, res) => {
    if (!checkReadiness) {
      res.status(503).json(sendError('SERVICE_UNAVAILABLE', 'The service is not ready.'));
      return;
    }

    try {
      const result = await checkReadiness();
      if (result.status === 'ready') {
        res.status(200).json({ status: 'ready' });
        return;
      }

      res.status(503).json(sendError('SERVICE_UNAVAILABLE', 'The service is not ready.'));
    } catch {
      res.status(503).json(sendError('SERVICE_UNAVAILABLE', 'The service is not ready.'));
    }
  });

  return router;
}
