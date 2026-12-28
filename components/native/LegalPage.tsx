import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { renderCopy } from "@/lib/render-copy";
import type { NativeRouteProps } from "@/components/native/registry";

type Section = { id: string; title: string; body: string };

// The three compliance pages share one reading-column composition: title and
// lede up top, sections in the approved order down a measure-limited column,
// then one return action to the tool. Each page renders its own component.
export function LegalPageBody({
  content,
  config,
}: Pick<NativeRouteProps, "content" | "config">) {
  const sections = (content.sections ?? []) as Section[];
  const cta = (content.ctas ?? [])[0];
  return (
    <>
      <SiteHeader config={config} />
      <main id="main">
        <section className="page-head" aria-labelledby="page-title">
          <div className="container">
            <h1 id="page-title">{content.h1}</h1>
            <div className="page-lede">{renderCopy(content.heroText, "hero")}</div>
          </div>
        </section>
        <article className="legal-article">
          <div className="container legal-article__inner">
            {sections.map((section, i) => (
              <section key={section.id} id={section.id} className="legal-section">
                <h2>{section.title}</h2>
                {renderCopy(String(section.body), `s-${section.id}`)}
              </section>
            ))}
          </div>
        </article>
        <section className="closing-band">
          <div className="container closing-band__inner">
            <a className="btn btn--primary" href={cta?.href ?? "/"}>{cta?.label ?? "Open the pair generator"}</a>
          </div>
        </section>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
