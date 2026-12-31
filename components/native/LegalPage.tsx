import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { Faq } from "@/components/Layout";
import { renderCopy } from "@/lib/render-copy";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "@/components/native/registry";

type Item = { title: string; body: string };
type Section = { id: string; title: string; body: string; items?: Item[] };
type FaqItem = { question: string; answer: string };

// The three compliance pages share one reading-column composition: title and
// lede up top, sections in the approved order down a measure-limited column
// (each section's points under its body), questions answered, then one return
// action to the tool with the page's own cross-links beside it.
export function LegalPageBody({
  content,
  config,
}: Pick<NativeRouteProps, "content" | "config">) {
  const sections = (content.sections ?? []) as Section[];
  const faq = (content.faq ?? []) as FaqItem[];
  const ctas = (content.ctas ?? []) as { label: string; href: string }[];
  const t = uiStringsFor(config.language ?? "en");
  return (
    <>
      <SiteHeader config={config} />
      <main id="main">
        <section className="page-head" aria-labelledby="page-title">
          <h1 id="page-title">{content.h1}</h1>
          <div className="page-lede">{renderCopy(content.heroText, "hero")}</div>
        </section>
        <article className="legal-body">
          {sections.map((section) => (
            <section key={section.id} id={section.id} className="legal-section">
              <h2>{section.title}</h2>
              {renderCopy(String(section.body), `s-${section.id}`)}
              {(section.items ?? []).map((item, j) => (
                <div key={item.title} className="legal-item">
                  <h3>{item.title}</h3>
                  {renderCopy(String(item.body), `s-${section.id}-i${j}`)}
                </div>
              ))}
            </section>
          ))}
          {faq.length ? (
            <section id="questions" className="legal-section">
              <h2>{t.faqHeading}</h2>
              <Faq items={faq.map((f) => ({ question: f.question, answer: f.answer }))} />
            </section>
          ) : null}
        </article>
        <section className="closing-band">
          <div className="container closing-band__inner">
            <a className="btn btn--primary" href="/">{t.backToTool}</a>
            {ctas.map((cta) => (
              <a key={cta.href} className="closing-band__quiet" href={cta.href}>{cta.label}</a>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
