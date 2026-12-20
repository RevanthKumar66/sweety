import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export const DEVELOPMENT_API_PORT = '3010';
export const ISOLATED_API_PORT = '3011';

export function resolveProxyPort(env: NodeJS.ProcessEnv = process.env): string {
  const mode = env.SWEETY_RUNTIME_MODE?.trim();
  if (mode === 'isolated') {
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
