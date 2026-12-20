import { useEffect } from 'react';
import { AuthProvider } from './features/auth/AuthContext';
import { useAuth } from './features/auth/authContextValue';
import { LoginPage, RegisterPage } from './features/auth/AuthPages';
import { AuthBackground } from './features/auth/AuthBackground';
import { ChangePassword } from './features/auth/ChangePassword';
import { OverviewPage } from './features/overview/OverviewPage';
import { ReadingForm } from './features/readings/ReadingForm';
import { ReadingsPage } from './features/readings/ReadingsPage';
import { ReportsPage } from './features/reports/ReportsPage';
import { AppShell } from './app/AppShell';
import { DataRevisionProvider } from './app/DataRevision';
import { FeedbackProvider } from './app/Feedback';
import { BrandMark } from './components/icons';
import { ErrorState } from './components/states';
import { navigate, safeReturnPath, useLocation } from './lib/navigation';
import { useMediaQuery } from './lib/useMediaQuery';

function Initialization() {
  return (
    <main className="initialization" aria-busy="true">
      <AuthBackground />
      <div className="brand brand-auth">
        <BrandMark size={36} />
        <span className="wordmark">Sweety</span>
      </div>
      <p role="status">Checking your session…</p>
      <div className="initialization-line" aria-hidden="true" />
    </main>
  );
}

function SessionUnavailable({ onRetry }: { onRetry: () => void }) {
  return (
    <main className="initialization">
      <AuthBackground />
      <div className="brand brand-auth">
        <BrandMark size={36} />
        <span className="wordmark">Sweety</span>
      </div>
      <ErrorState
        title="Couldn’t check your session"
        message="The service is temporarily unavailable."
        onRetry={onRetry}
      />
    </main>
  );
}

function NotFound() {
  return (
    <main className="page">
      <h1>Page not found</h1>
      <p>This page is not available.</p>
      <button type="button" className="button button-primary" onClick={() => navigate('/')}>
        Go to Overview
      </button>
    </main>
  );
}

function backgroundFor(returnPath: string) {
  const url = new URL(returnPath, window.location.origin);
  if (url.pathname === '/readings') {
    return <ReadingsPage key={returnPath} searchOverride={url.search} />;
  }
  if (url.pathname === '/reports') {
    return <ReportsPage key={returnPath} searchOverride={url.search} />;
  }
  return <OverviewPage />;
}

function ProtectedRoutes() {
  const location = useLocation();
  const desktop = useMediaQuery('(min-width: 48rem)');
  const path = location.pathname;
  const params = new URLSearchParams(location.search);

  useEffect(() => {
    const titles: Record<string, string> = {
      '/': 'Overview · Sweety',
      '/readings': 'Readings · Sweety',
      '/readings/new': 'Add reading · Sweety',
      '/reports': 'Reports · Sweety',
      '/account/password': 'Change password · Sweety',
    };
    if (/^\/readings\/[^/]+\/edit$/.test(path)) {
      document.title = 'Edit reading · Sweety';
    } else {
      document.title = titles[path] ?? 'Sweety';
    }
  }, [path]);

  if (path === '/login' || path === '/register') {
    return <RedirectTo path="/" />;
  }

  const editMatch = /^\/readings\/([^/]+)\/edit$/.exec(path);
  const isForm = path === '/readings/new' || editMatch !== null;

  if (path === '/account/password') {
    const returnPath = safeReturnPath(params.get('return'), '/');
    return (
      <AppShell>
        <ChangePassword search={location.search} />
        {desktop ? (
          <div inert aria-hidden="true">
            {backgroundFor(returnPath)}
          </div>
        ) : null}
      </AppShell>
    );
  }

  if (isForm) {
    const form =
      path === '/readings/new' ? (
        <ReadingForm key={`create-${location.search}`} mode="create" />
      ) : (
        <ReadingForm
          key={`edit-${editMatch?.[1] ?? ''}`}
          mode="edit"
          readingId={decodeURIComponent(editMatch?.[1] ?? '')}
        />
      );

    const returnPath = safeReturnPath(
      params.get('return'),
      path === '/readings/new' ? '/' : '/readings',
    );
    return (
      <AppShell>
        {form}
        {desktop ? (
          <div inert aria-hidden="true">
            {backgroundFor(returnPath)}
          </div>
        ) : null}
      </AppShell>
    );
  }

  let page = <NotFound />;
  if (path === '/') page = <OverviewPage />;
  else if (path === '/readings' || path === '/readings/') page = <ReadingsPage />;
  else if (path === '/reports') page = <ReportsPage />;

  return <AppShell>{page}</AppShell>;
}

function RedirectTo({ path }: { path: string }) {
  useEffect(() => {
    navigate(path, { replace: true });
  }, [path]);
  return null;
}

function AnonymousRoutes() {
  const location = useLocation();
  const { notice } = useAuth();

  useEffect(() => {
    document.title =
      location.pathname === '/register' ? 'Create account · Sweety' : 'Sign in · Sweety';
  }, [location.pathname]);

  if (location.pathname === '/register') {
    return <RegisterPage />;
  }

  if (location.pathname !== '/login') {
    const next = `${location.pathname}${location.search}`;
    const target = next === '/' ? '/login' : `/login?next=${encodeURIComponent(next)}`;
    return <RedirectTo path={notice && next === '/' ? '/login' : target} />;
  }

  return <LoginPage />;
}

function Routes() {
  const { status, restore } = useAuth();

  if (status === 'checking') {
    return <Initialization />;
  }
  if (status === 'unavailable') {
    return <SessionUnavailable onRetry={() => void restore()} />;
  }
  if (status === 'unauthenticated') {
    return <AnonymousRoutes />;
  }
  return (
    <DataRevisionProvider>
      <FeedbackProvider>
        <ProtectedRoutes />
      </FeedbackProvider>
    </DataRevisionProvider>
  );
}

export function App() {
  return (
    <AuthProvider>
      <Routes />
    </AuthProvider>
  );
}
