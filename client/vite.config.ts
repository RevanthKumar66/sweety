import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export const DEVELOPMENT_API_PORT = '3010';
export const ISOLATED_API_PORT = '3011';

export function resolveProxyPort(env: NodeJS.ProcessEnv = process.env): string {
  const mode = env.SWEETY_RUNTIME_MODE?.trim();
  if (mode === 'isolated') {
    const browserTestPort = env.SWEETY_E2E_API_PORT?.trim();
    if (browserTestPort && env.SWEETY_TEST_EXECUTION === '1') {
      if (!/^[0-9]+$/.test(browserTestPort)) {
        throw new Error('SWEETY_E2E_API_PORT must be an integer.');
      }
      return browserTestPort;
    }
    return ISOLATED_API_PORT;
  }
  if (mode !== undefined && mode !== '' && mode !== 'development') {
    throw new Error('SWEETY_RUNTIME_MODE must be development or isolated.');
  }
  return DEVELOPMENT_API_PORT;
}

export default defineConfig(() => {
  const isolated = process.env.SWEETY_RUNTIME_MODE?.trim() === 'isolated';
  const apiPort = resolveProxyPort();
  const frontendPort = isolated ? 5174 : 5173;

  console.info(
    `Sweety Vite runtime: mode=${isolated ? 'isolated-verification' : 'development'} frontend=http://localhost:${frontendPort} proxy=http://127.0.0.1:${apiPort}`,
  );

  return {
    plugins: [react()],
    server: {
      port: frontendPort,
      strictPort: true,
      proxy: {
        '/api': {
          target: `http://127.0.0.1:${apiPort}`,
        },
      },
    },
  };
});
