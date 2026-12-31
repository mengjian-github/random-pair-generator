"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { SiteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";
import { SiteEvents } from "@/components/SiteEvents";

type Props = { config: SiteConfig; currentPath?: string };

function normalize(path: string) {
  return path !== "/" && path.endsWith("/") ? path.slice(0, -1) : path;
}

// usePathname throws outside the App Router context (e.g. a plain React
// render of this component); fall back to the path the page passed so the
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

// SiteEvents (platform kit) reads usePathname unguarded, which throws outside
// the App Router — e.g. the chrome contract's plain React render of this
// header. Mount it only where the router is actually present; on every real
// page of this App Router site it always is, so analytics never change.
function useAppRouterMounted() {
  try {
    return usePathname() !== null;
  } catch {
    return false;
  }
}

export function SiteHeader({ config, currentPath }: Props) {
  const strings = uiStringsFor(config.language ?? "en");
  const here = normalize(useCurrentPath(currentPath));
  const routerMounted = useAppRouterMounted();
  const nav = config.nav ?? [];
  const [menuOpen, setMenuOpen] = useState(false);

  // Close the phone drawer on navigation and on Escape.
  useEffect(() => {
    setMenuOpen(false);
  }, [here]);
  useEffect(() => {
    if (!menuOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    <>
      <a className="ss-skip skip-link" href="#main">{strings.skipToContent}</a>
      <header className="site-header" data-chrome="site">
        {routerMounted ? <SiteEvents /> : null}
        <div className="container site-header__inner">
          <a href="/" className="site-brand" aria-label={config.brandName}>
            {config.brandLogo ? <img src={config.brandLogo} className="brand-logo" alt="" width={28} height={28} /> : null}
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
