import { Cards, Faq, HeroTool } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { renderCopy, renderCopyInline } from "@/lib/render-copy";
import { PairGeneratorTool } from "@/components/native/PairGeneratorTool";
import type { NativeRouteProps } from "@/components/native/registry";

type Item = { title: string; body: string };
type Section = { id: string; title: string; body: string; items?: Item[] };
type FaqItem = { question: string; answer: string };
type Cta = { label: string; href: string };

// The worked example in this page's copy: six people, five rounds, 15 unique pairs.
const ROTATION_PRESET_ROSTER = "Ava\nBen\nCleo\nDev\nEli\nFran";
const ROTATION_PRESET_ROUNDS = 5;

export default function PartnerRotationPage({ content, route, config }: NativeRouteProps) {
  const sections = (content.sections ?? []) as Section[];
  const faq = (content.faq ?? []) as FaqItem[];
  const ctas = ((content as { ctas?: Cta[] }).ctas ?? []) as Cta[];
  const closing = sections.find((s) => s.id === "generate-your-rotation");
  const bodySections = sections.filter((s) => s.id !== "generate-your-rotation");

  return (
    <>
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main" className="partner-rotation-page">
        <HeroTool id="tool" title={content.h1} intro={content.heroText}>
          <PairGeneratorTool
            language={config.language ?? "en"}
            initialRoster={ROTATION_PRESET_ROSTER}
            initialRounds={ROTATION_PRESET_ROUNDS}
          />
        </HeroTool>

        {bodySections.map((section) => (
          <section key={section.id} id={section.id} className="home-section">
            <div className="container">
              <h2>{section.title}</h2>
              {section.body ? <div className="prose">{renderCopy(section.body, `s-${section.id}`)}</div> : null}
              {section.items?.length ? (
                <div className="pr-gallery">
                  <Cards className="pr-cards">
                    {section.items.map((item, i) => (
                      <article className="pr-card" key={item.title}>
                        <h3>{item.title}</h3>
                        <p className="pr-card__body">{renderCopyInline(item.body, `s-${section.id}-i-${i}`)}</p>
                      </article>
                    ))}
                  </Cards>
                </div>
              ) : null}
            </div>
          </section>
        ))}

        {faq.length > 0 ? (
          <section id="faq" className="home-section home-faq">
            <div className="container">
              <h2>Questions, answered</h2>
              <Faq
                items={faq.map((entry, i) => ({
                  question: entry.question,
                  answer: renderCopyInline(entry.answer, `faq-${i}`),
                  key: `faq-${i}`,
                }))}
              />
            </div>
          </section>
        ) : null}

        {closing ? (
          <section id={closing.id} className="closing-band">
            <div className="container closing-band__inner">
              <div>
                <h2>{closing.title}</h2>
                <div className="prose">{renderCopy(closing.body, `s-${closing.id}`)}</div>
                <div className="pr-cta-row">
                  {ctas.map((cta) => (
                    <a key={cta.href} className="btn btn--primary" href={cta.href}>
                      {cta.label}
                    </a>
                  ))}
                </div>
                <p className="related-pages-note">
                  Related: <a href="/">Random Pair Generator</a> · <a href="/random-pairing-algorithm/">Algorithm explained</a> · <a href="/contact/">Contact</a>
                </p>
              </div>
            </div>
          </section>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
