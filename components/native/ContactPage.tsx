import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { renderCopy } from "@/lib/render-copy";
import ContactForm from "@/components/native/ContactForm";
import type { NativeRouteProps } from "@/components/native/registry";

type Section = { id: string; title: string; body: string };

export default function ContactPage({ content, config }: NativeRouteProps) {
  const sections = (content.sections ?? []) as Section[];
  return (
    <>
      <SiteHeader config={config} currentPath="/contact/" />
      <main id="main">
        <section className="page-head" aria-labelledby="page-title">
          <div className="container">
            <h1 id="page-title">{content.h1}</h1>
            <div className="page-lede">{renderCopy(content.heroText, "hero")}</div>
          </div>
        </section>
        <section className="contact-section" id="contact-form-section" aria-label={content.h1}>
          <div className="container contact-section__grid">
            <div className="contact-section__form">
              <ContactForm language={config.language ?? "en"} />
            </div>
            <div className="contact-section__aside">
              {sections.map((section) => (
                <div key={section.id} className="contact-section__note">
                  <h2>{section.title}</h2>
                  <div className="prose">{renderCopy(section.body, `s-${section.id}`)}</div>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section className="closing-band">
          <div className="container closing-band__inner">
            <a className="btn btn--primary" href="/">Make random pairs on the home page</a>
          </div>
        </section>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
