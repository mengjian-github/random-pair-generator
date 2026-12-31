import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { renderCopy } from "@/lib/render-copy";
import { uiStringsFor } from "@/lib/ui-strings";
import ContactForm from "@/components/native/ContactForm";
import type { NativeRouteProps } from "@/components/native/registry";

type Item = { title: string; body: string };
type Section = { id: string; title: string; body: string; items?: Item[] };

// One reading column: what to write about and what to include, in the
// approved order, then the form itself, then one action back to the tool.
export default function ContactPage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language ?? "en");
  const sections = (content.sections ?? []) as Section[];
  return (
    <>
      <SiteHeader config={config} currentPath="/contact/" />
      <main id="main">
        <section className="page-head" aria-labelledby="page-title">
          <h1 id="page-title">{content.h1}</h1>
          <div className="page-lede">{renderCopy(content.heroText, "hero")}</div>
        </section>
        <section className="contact-section" id="contact-form-section" aria-label={content.h1}>
          <div className="contact-body">
            {sections.map((section) => (
              <section key={section.id} id={section.id} className="contact-note">
                <h2>{section.title}</h2>
                {renderCopy(String(section.body), `s-${section.id}`)}
                {(section.items ?? []).length ? (
                  <dl className="contact-note__items">
                    {(section.items ?? []).map((item, j) => (
                      <div key={item.title}>
                        <dt>{item.title}</dt>
                        <dd>{renderCopy(String(item.body), `s-${section.id}-i${j}`)}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
              </section>
            ))}
            <ContactForm language={config.language ?? "en"} />
          </div>
        </section>
        <section className="closing-band">
          <div className="container closing-band__inner">
            <a className="btn btn--primary" href="/">{t.contactClosingCta}</a>
          </div>
        </section>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
