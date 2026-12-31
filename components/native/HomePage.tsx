import { Cards, Faq, HeroTool } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { renderCopy, renderCopyInline } from "@/lib/render-copy";
import { uiStringsFor } from "@/lib/ui-strings";
import { PairGeneratorTool } from "@/components/native/PairGeneratorTool";
import PairExampleLoader from "@/components/native/PairExampleLoader";
import type { NativeRouteProps } from "@/components/native/registry";

type Step = { title: string; body: string };
type TableRow = { cells: string[] };
type TableData = { caption?: string; columns?: string[]; rows?: TableRow[] };
type Item = { title: string; body: string };
type Section = { id: string; title: string; body: string; steps?: Step[]; table?: TableData; items?: Item[] };

const CLOSING_ID = /closing|generate-your-rotation/i;
type FaqItem = { question: string; answer: string };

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

function CapacityTable({ table }: { table: TableData }) {
  if (!table?.columns?.length) return null;
  return (
    <div className="ss-scroll home-table-wrap">
      <table className="home-table">
        {table.caption ? <caption>{table.caption}</caption> : null}
        <thead>
          <tr>
            {table.columns.map((col, i) => (
              <th key={i} scope="col">
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(table.rows ?? []).map((row, r) => (
            <tr key={r}>
              {row.cells.map((cell, c) =>
                c === 0 ? (
                  <th key={c} scope="row">
                    {cell}
                  </th>
                ) : (
                  <td key={c}>{cell}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SectionBody({ section }: { section: Section }) {
  return (
    <>
      {section.body ? <div className="prose">{renderCopy(section.body, `s-${section.id}`)}</div> : null}
      {section.table ? <CapacityTable table={section.table} /> : null}
      {section.steps ? <Steps steps={section.steps} /> : null}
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
    </>
  );
}

export default function HomePage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language ?? "en");
  const sections = (content.sections ?? []) as Section[];
  const faq = (content.faq ?? []) as FaqItem[];
  return (
    <>
      <SiteHeader config={config} />
      <main id="main">
        <HeroTool id="tool" title={content.h1} intro={content.heroText}>
          <PairGeneratorTool language={config.language ?? "en"} />
        </HeroTool>
        <PairExampleLoader />
        <div className="container">
          <p className="related-pages-note">
            {t.relatedRotationPrefix} <a href="/partner-rotation/">{t.relatedRotationLink}</a>.
          </p>
        </div>
        {sections.map((section) =>
          CLOSING_ID.test(section.id) ? (
            <section key={section.id} id={section.id} className="closing-band">
              <div className="container closing-band__inner">
                <div>
                  <h2>{section.title}</h2>
                  <div className="prose">{renderCopy(section.body, `s-${section.id}`)}</div>
                </div>
                <a className="closing-band__link" href="#tool">{t.generate}</a>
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
        {faq.length > 0 ? (
          <section id="faq" className="home-section home-faq">
            <div className="container">
              <h2>{t.faqHeading}</h2>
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
      </main>
      <SiteFooter config={config} />
    </>
  );
}
