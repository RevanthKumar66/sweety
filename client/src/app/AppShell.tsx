import type { ReactNode } from 'react';
import { BrandMark, OverviewIcon, ReadingsIcon, ReportsIcon } from '../components/icons';
import { currentPath, navigate, safeReturnPath, useLocation } from '../lib/navigation';
import { ProfileMenu } from './ProfileMenu';

const destinations = [
  { href: '/', label: 'Overview', icon: OverviewIcon, match: (path: string) => path === '/' },
  {
    href: '/readings',
    label: 'Readings',
    icon: ReadingsIcon,
    match: (path: string) => path === '/readings' || path.startsWith('/readings/'),
  },
  {
    href: '/reports',
    label: 'Reports',
    icon: ReportsIcon,
    match: (path: string) => path === '/reports',
  },
];

function NavLink({
  href,
  label,
  active,
  icon: IconComponent,
}: {
  href: string;
  label: string;
  active: boolean;
  icon: typeof OverviewIcon;
}) {
  return (
    <a
      href={href}
      className={active ? 'nav-link is-active' : 'nav-link'}
      aria-current={active ? 'page' : undefined}
      onClick={(event) => {
        if (
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          event.button !== 0
        ) {
          return;
        }
        event.preventDefault();
        navigate(href);
      }}
    >
      <IconComponent size={20} />
      <span>{label}</span>
    </a>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const isReadingForm =
    location.pathname === '/readings/new' ||
    /^\/readings\/[^/]+\/edit$/.test(location.pathname) ||
    location.pathname === '/account/password';
  const navigationPath = isReadingForm
    ? new URL(
        safeReturnPath(
          new URLSearchParams(location.search).get('return'),
          location.pathname === '/readings/new' ? '/' : '/readings',
        ),
        window.location.origin,
      ).pathname
    : location.pathname;
  function openPasswordChange() {
    const origin = location.pathname === '/account/password' ? '/' : currentPath();
    navigate(`/account/password?return=${encodeURIComponent(origin)}`);
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <header className="app-header">
        <div className="header-inner">
          <a
            href="/"
            className="brand"
            aria-label="Sweety overview"
            onClick={(event) => {
              event.preventDefault();
              navigate('/');
            }}
          >
            <BrandMark size={22} />
            <span className="wordmark">Sweety</span>
          </a>
          <nav className="desktop-nav" aria-label="Primary">
            {destinations.map((item) => (
              <NavLink
                key={item.href}
                href={item.href}
                label={item.label}
                active={item.match(navigationPath)}
                icon={item.icon}
              />
            ))}
          </nav>
          <div className="header-account">
            <ProfileMenu onChangePassword={openPasswordChange} />
          </div>
        </div>
      </header>
      <div className="app-content" id="main-content" tabIndex={-1}>
        {children}
      </div>
      <nav className="mobile-nav" aria-label="Primary mobile">
        {destinations.map((item) => (
          <NavLink
            key={item.href}
            href={item.href}
            label={item.label}
            active={item.match(navigationPath)}
            icon={item.icon}
          />
        ))}
      </nav>
    </div>
  );
}
