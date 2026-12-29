"use client";

// Production measurement only: renders nothing and appends the owner's
// analytics tags (lib/site-config.json analyticsTags) to document.head in a
// production build. Ingested once per page load; nothing is loaded in
// preview.
import { useEffect } from "react";
import siteConfig from "../lib/site-config.json";

type AnalyticsTags = {
  ga4?: string;
  clarity?: string;
  gtm?: string;
  cloudflare?: string;
  plausible?: { src?: string; domain?: string };
};

function appendScript(src: string, attrs?: Record<string, string>) {
  const script = document.createElement("script");
  script.src = src;
  script.async = true;
  for (const [name, value] of Object.entries(attrs ?? {})) script.setAttribute(name, value);
  document.head.appendChild(script);
}

export default function AnalyticsLoader() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    const tags = (siteConfig as { analyticsTags?: AnalyticsTags }).analyticsTags;
    if (!tags) return;

    if (tags.ga4) {
      const w = window as unknown as { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };
      w.dataLayer = w.dataLayer || [];
      w.gtag = function () {
        (w.dataLayer as unknown[]).push(arguments);
      };
      w.gtag("js", new Date());
      w.gtag("config", tags.ga4);
      appendScript(`https://www.googletagmanager.com/gtag/js?id=${tags.ga4}`);
    }

    if (tags.clarity) {
      const w = window as unknown as { clarity?: ((...args: unknown[]) => void) & { q?: unknown[] } };
      w.clarity =
        w.clarity ||
        function (...args: unknown[]) {
          (w.clarity!.q = w.clarity!.q || []).push(args);
        };
      appendScript(`https://www.clarity.ms/tag/${tags.clarity}`);
    }

    if (tags.gtm) {
      const w = window as unknown as { dataLayer?: Record<string, unknown>[] };
      w.dataLayer = w.dataLayer || [];
      w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      appendScript(`https://www.googletagmanager.com/gtm.js?id=${tags.gtm}`);
    }

    if (tags.cloudflare) {
      appendScript("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
      });
    }

    const plausible = tags.plausible;
    if (plausible?.src) {
      try {
        if (new URL(plausible.src).protocol !== "https:") return;
      } catch {
        return;
      }
      appendScript(plausible.src, plausible.domain ? { "data-domain": plausible.domain } : undefined);
    }
  }, []);

  return null;
}
