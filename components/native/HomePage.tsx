import { HeroTool } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { renderCopy, renderCopyInline } from "@/lib/render-copy";
import { PairGeneratorTool } from "@/components/native/PairGeneratorTool";
import type { NativeRouteProps } from "@/components/native/registry";

type Step = { title: string; body: string };
type Section = { id: string; title: string; body: string; steps?: Step[]; table?: unknown };

function Steps({ steps }: { steps: Step[] }) {
  return (
    <ol className="step-list">
      {steps.map((s, i) => (
        <li key={s.title}>
          <strong className="step-list__title">{s.title}</strong>
          <p>{renderCopyInline(s.body, `st-${i}`)}</p>
        </li>
      ))}
    </ol>
  );
}

function SectionBody({ section }: { section: Section }) {
  if (section.steps) return <Steps steps={section.steps} />;
  return <div className="prose">{renderCopy(section.body, `s-${section.id}`)}</div>;
}

export default function HomePage({ content, config }: NativeRouteProps) {
  const sections = (content.sections ?? []) as Section[];
  return (
    <>
      <SiteHeader config={config} />
      <main id="main">
        <HeroTool
          id="tool"
          title={content.h1}
          intro={content.heroText}
        >
          <PairGeneratorTool language={config.language ?? "en"} />
        </HeroTool>
        {sections.map((section) =>
          section.id === "closing-pairs" ? (
            <section key={section.id} className="closing-band" id={section.id}>
              <div className="container closing-band__inner">
                <h2>{section.title}</h2>
                <div className="prose">{renderCopy(section.body, `sec-${section.id}`)}</div>
                <a className="closing-band__link" href="#tool">Make this week&rsquo;s pairs</a>

              </div>
            </section>
          ) : (
            <section key={section.id} id={section.id} className="home-section">
              <div className="container">
                <h2>{section.title}</h2>
                <SectionBody section={section} />
              </div>
            </section>
          ),
        )}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
