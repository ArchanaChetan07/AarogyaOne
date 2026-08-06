import type { ReactNode } from 'react';
import type { AppId } from './apps';
import { AppNav } from './AppNav';

export function Shell({
  title,
  subtitle,
  children,
  actions,
  wide,
  appId,
  className,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  actions?: ReactNode;
  wide?: boolean;
  /** Highlights this app in the shared cross-app nav */
  appId?: AppId;
  /** Extra shell classes (e.g. ao-large-type for senior accessibility) */
  className?: string;
}) {
  return (
    <div
      className={`ao-shell${wide ? ' wide' : ''}${className ? ` ${className}` : ''}`}
    >
      <AppNav current={appId} />
      <header className="ao-header">
        <div>
          <div className="ao-brand">
            Aarogya<span>One</span>
          </div>
          <div className="ao-muted">{subtitle ?? title}</div>
        </div>
        <div className="ao-row">{actions}</div>
      </header>
      <h1 style={{ fontFamily: 'Fraunces, Georgia, serif', marginTop: 0 }}>
        {title}
      </h1>
      {children}
    </div>
  );
}
