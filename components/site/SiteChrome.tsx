"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";

type Props = { config: SiteConfig; currentPath?: string };

function normalize(path: string) {
  return path !== "/" && path.endsWith("/") ? path.slice(0, -1) : path;
}

// aria-current comes from the router (usePathname), not from each page passing
// currentPath. usePathname throws outside the App Router context (e.g. a plain
// React render of this header); fall back to the path the page passed so the
// header still paints its brand and aria-current in any harness.
function useCurrentPath(fallback?: string) {
  let pathname: string | null = null;
  try {
    pathname = usePathname();
  } catch {
    pathname = null;
  }
  return pathname ?? fallback ?? "/";
}

export function SiteHeader({ config, currentPath }: Props) {
  const strings = uiStringsFor(config.language ?? "en");
  const here = normalize(useCurrentPath(currentPath));
  const [menuOpen, setMenuOpen] = useState(false);
  const close = () => setMenuOpen(false);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
  useEffect(() => {
    setMenuOpen(false);
  }, [here]);
  const nav = config.nav ?? [];
  return (
    <>
      <a className="ss-skip skip-link" href="#main">{strings.skipToContent}</a>
      <header className="site-header" data-chrome="site">
        <div className="container site-header__inner">
          <a href="/" className="site-brand" aria-label={config.brandName}>
            {config.brandLogo ? <img className="brand-logo" src={config.brandLogo} alt="" width={28} height={28} /> : null}
            <span className="site-brand__name">{config.brandName}</span>
          </a>
          <button
            type="button"
            className="site-menu-btn"
            aria-expanded={menuOpen}
            aria-controls="site-nav"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? strings.closeMenuLabel : strings.menuLabel}
          </button>
          <nav id="site-nav" className={`site-nav${menuOpen ? " is-open" : ""}`} aria-label={strings.navLabel}>
            {nav.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="site-nav__link"
                aria-current={normalize(item.href) === here ? "page" : undefined}
                onClick={() => setMenuOpen(false)}
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>
      </header>
    </>
  );
}

export function SiteFooter({ config }: Props) {
  return (
    <footer className="site-footer" data-chrome="site">
      <div className="container site-footer__inner">
        <div className="site-footer__brand">
          <span className="site-brand__name">{config.brandName}</span>
          {config.footerNote ? <p className="site-footer__note">{config.footerNote}</p> : null}
        </div>
        <div className="site-footer__groups">
          {(config.footerGroups ?? []).map((group) => (
            <div key={group.title} className="site-footer__group">
              <h2 className="site-footer__heading">{group.title}</h2>
              <ul className="site-footer__links">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <a href={link.href} className="site-footer__link">
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </footer>
  );
}

export default function SiteChrome({ config }: Props) {
  return (
    <>
      <SiteHeader config={config} />
      <SiteFooter config={config} />
    </>
  );
}
