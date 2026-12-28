"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { SiteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";
import { SiteEvents } from "@/components/SiteEvents";

type Props = { config: SiteConfig; currentPath?: string };

function normalize(path: string) {
  return path !== "/" && path.endsWith("/") ? path.slice(0, -1) : path;
}

export function SiteHeader({ config, currentPath }: Props) {
  const strings = uiStringsFor(config.language ?? "en");
  const routePath = usePathname();
  const here = normalize(routePath ?? currentPath ?? "/");
  const nav = config.nav ?? [];
  return (
    <header className="site-header">
      <SiteEvents />
      <a className="skip-link" href="#main">{strings.skipToContent}</a>
      <div className="container site-header__inner">
        <Link href="/" className="site-brand" aria-label={config.brandName}>
          {config.brandLogo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={config.brandLogo} alt="" width={28} height={28} />
          ) : null}
          <span className="site-brand__name">{config.brandName}</span>
        </Link>
        <nav className="site-nav" aria-label="Site">
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="site-nav__link"
              aria-current={normalize(item.href) === here ? "page" : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter({ config }: Props) {
  return (
    <footer className="site-footer">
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
                    <Link href={link.href} className="site-footer__link">
                      {link.label}
                    </Link>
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
