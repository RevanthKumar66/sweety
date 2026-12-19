import type { Server } from 'node:http';

export function closeServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
  });
}

export function registerShutdown(
  server: Server,
  timeoutMs = 10_000,
  onShutdown?: () => Promise<void>,
): void {
  let shuttingDown = false;

  const shutdown = (signal: NodeJS.Signals) => {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;
    console.info(`Received ${signal}. Shutting down.`);

    const timeout = setTimeout(() => {
      console.error('Shutdown timed out.');
      process.exit(1);
    }, timeoutMs);
    timeout.unref();

    void closeServer(server)
      .then(async () => {
        if (onShutdown) {
          await onShutdown();
        }
        clearTimeout(timeout);
        process.exit(0);
      })
      .catch(() => {
        clearTimeout(timeout);
        console.error('Server shutdown failed.');
        process.exit(1);
      });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
