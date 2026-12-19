import { useEffect, useState } from 'react';

type HealthState = 'checking' | 'ok' | 'unavailable';

export function App() {
  const [health, setHealth] = useState<HealthState>('checking');

  useEffect(() => {
    let cancelled = false;

    async function checkHealth() {
      try {
        const response = await fetch('/api/health');
        if (!response.ok) {
          throw new Error('Health request failed');
        }

        const body: unknown = await response.json();
        const isHealthy =
          typeof body === 'object' && body !== null && 'status' in body && body.status === 'ok';

        if (!cancelled) {
          setHealth(isHealthy ? 'ok' : 'unavailable');
        }
      } catch {
        if (!cancelled) {
          setHealth('unavailable');
        }
      }
    }

    void checkHealth();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="shell">
      <h1>Sweety</h1>
      <p>Application shell is running.</p>
      <p role="status">
        {health === 'checking' && 'Checking API process health.'}
        {health === 'ok' && 'API process is running.'}
        {health === 'unavailable' && 'API process is unavailable.'}
      </p>
    </main>
  );
}
