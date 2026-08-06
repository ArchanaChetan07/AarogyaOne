import type { AppId } from './apps';
import { apiHealthUrl, appLinks } from './apps';

export function AppNav({ current }: { current?: AppId }) {
  const links = appLinks();
  return (
    <nav className="ao-appnav" aria-label="AarogyaOne apps">
      <div className="ao-appnav-inner">
        <span className="ao-appnav-label">Apps</span>
        {links.map((link) => (
          <a
            key={link.id}
            href={link.href}
            className={`ao-appnav-link${current === link.id ? ' active' : ''}`}
            title={`${link.label} — ${link.audience}`}
          >
            {link.short}
          </a>
        ))}
        <a
          className="ao-appnav-link api"
          href={apiHealthUrl()}
          target="_blank"
          rel="noreferrer"
          title="API health"
        >
          API
        </a>
      </div>
    </nav>
  );
}
