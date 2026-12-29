"use client";

// The owner's analytics tags (lib/site-config.json, key analyticsTags,
// public identifiers), appended once per page on the production build only.
// Renders nothing: the effect writes the vendor bootstraps as ordinary code
// and appends each vendor's script to <head>. Preview builds stay
// measurement-free.
import { useEffect } from "react";
import type { SiteConfig } from "../lib/site-config";

const isProduction = process.env.NEXT_PUBLIC_BUILD_ENV === "production";

export function Analytics({ config }: { config: SiteConfig }) {
  useEffect(() => {
    if (!isProduction) return;
    const tags = config.analyticsTags;
    if (!tags) return;

    const head = document.head;
    const addScript = (src: string, attrs: Record<string, string> = {}) => {
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      for (const [key, value] of Object.entries(attrs)) script.setAttribute(key, value);
      head.appendChild(script);
    };

    // GA4 — dataLayer/gtag bootstrap, then the loader for this property.
    if (typeof tags.ga4 === "string" && tags.ga4) {
      const w = window as unknown as { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };
      w.dataLayer = w.dataLayer || [];
      w.gtag = function gtag(...args: unknown[]) {
        w.dataLayer!.push(args);
      };
      w.gtag("js", new Date());
      w.gtag("config", tags.ga4);
      addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.ga4)}`);
    }

    // Microsoft Clarity — queue bootstrap, then the tag loader.
    if (typeof tags.clarity === "string" && tags.clarity) {
      const w = window as unknown as { clarity?: ((...args: unknown[]) => void) & { q?: unknown[] } };
      w.clarity =
        w.clarity ||
        function clarity(...args: unknown[]) {
          (w.clarity!.q = w.clarity!.q || []).push(args);
        };
      addScript(`https://www.clarity.ms/tag/${encodeURIComponent(tags.clarity)}`);
    }

    // Google Tag Manager — the container's own gtm.js start event.
    if (typeof tags.gtm === "string" && tags.gtm) {
      const w = window as unknown as { dataLayer?: unknown[] };
      w.dataLayer = w.dataLayer || [];
      w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      addScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tags.gtm)}`);
    }

    // Cloudflare Web Analytics — the beacon with its token attribute.
    if (typeof tags.cloudflare === "string" && tags.cloudflare) {
      addScript("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
      });
    }

    // Plausible — the src is read from the config, never written here.
    const plausible = tags.plausible;
    if (plausible && typeof plausible.src === "string" && plausible.src && typeof plausible.domain === "string" && plausible.domain) {
      try {
        if (new URL(plausible.src).protocol === "https:") {
          addScript(plausible.src, { "data-domain": plausible.domain });
        }
      } catch {
        // An unparseable src is skipped, not fatal.
      }
    }
  }, [config.analyticsTags]);

  return null;
}

export default Analytics;
