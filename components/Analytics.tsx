"use client";

// The site's analytics loader: renders nothing and, on a production build
// only, appends the tags lib/site-config.json carries in analyticsTags to
// <head>. Shipsite keeps analyticsTags current; the vendor bootstraps are
// ordinary code here, never script text, and every URL in this file is one of
// the vendor origins below.
import { useEffect } from "react";
import siteConfig from "../lib/site-config.json";

type AnalyticsTags = {
  ga4?: string;
  gtm?: string;
  clarity?: string;
  cloudflare?: string;
  plausible?: { src?: string; domain?: string };
};

const GA4_SRC = "https://www.googletagmanager.com/gtag/js";
const GTM_SRC = "https://www.googletagmanager.com/gtm.js";
const CLARITY_SRC = "https://www.clarity.ms/tag/";
const CLOUDFLARE_BEACON = "https://static.cloudflareinsights.com/beacon.min.js";

function script(src: string, attrs: Record<string, string> = {}) {
  const el = document.createElement("script");
  el.src = src;
  el.async = true;
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  document.head.appendChild(el);
  return el;
}

function mounted(src: string) {
  return document.head.querySelector(`script[src="${CSS.escape(src)}"]`) !== null;
}

export default function Analytics() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    const tags = (siteConfig as { analyticsTags?: AnalyticsTags }).analyticsTags;
    if (!tags) return;

    if (tags.ga4 && !mounted(`${GA4_SRC}?id=${tags.ga4}`)) {
      // GA4: dataLayer bootstrap, then the gtag.js loader.
      const w = window as unknown as { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };
      w.dataLayer = w.dataLayer || [];
      w.gtag = function gtag() {
        w.dataLayer!.push(arguments);
      };
      w.gtag("js", new Date());
      w.gtag("config", tags.ga4);
      script(`${GA4_SRC}?id=${tags.ga4}`);
    }
    if (tags.gtm && !mounted(`${GTM_SRC}?id=${tags.gtm}`)) {
      // Google Tag Manager: the gtm.start event, then the loader.
      const w = window as unknown as { dataLayer?: Record<string, unknown>[] };
      w.dataLayer = w.dataLayer || [];
      w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      script(`${GTM_SRC}?id=${tags.gtm}`);
    }
    if (tags.clarity && !mounted(`${CLARITY_SRC}${tags.clarity}`)) {
      // Microsoft Clarity: the queued call stub, then the tag.
      const w = window as unknown as { clarity?: ((...args: unknown[]) => void) & { q?: unknown[] } };
      w.clarity =
        w.clarity ||
        function clarity() {
          w.clarity!.q = w.clarity!.q || [];
          w.clarity!.q.push(arguments);
        };
      script(`${CLARITY_SRC}${tags.clarity}`);
    }
    if (tags.cloudflare && !mounted(CLOUDFLARE_BEACON)) {
      // Cloudflare Web Analytics beacon.
      script(CLOUDFLARE_BEACON, { "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }) });
    }
    if (tags.plausible?.src) {
      try {
        if (new URL(tags.plausible.src).protocol === "https:" && !mounted(tags.plausible.src)) {
          script(tags.plausible.src, { "data-domain": tags.plausible.domain ?? "" });
        }
      } catch {
        // invalid URL: skip
      }
    }
  }, []);

  return null;
}
