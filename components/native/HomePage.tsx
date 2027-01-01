import { Faq, HeroTool } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { renderCopy, renderCopyInline } from "@/lib/render-copy";
import { PairGeneratorTool } from "@/components/native/PairGeneratorTool";
import PairExampleLoader from "@/components/native/PairExampleLoader";
import { ExampleFromUrl } from "@/components/native/ExampleFromUrl";
import KeepApartExample from "@/components/native/KeepApartExample";
import type { NativeRouteProps } from "@/components/native/registry";

type Step = { title: string; body: string };
type TableRow = { cells: string[] };
type TableData = { caption?: string; columns?: string[]; rows?: TableRow[] };
type Section = { id: string; title: string; body: string; steps?: Step[]; table?: TableData };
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
    </>
  );
}

export default function HomePage({ content, config }: NativeRouteProps) {
  const sections = (content.sections ?? []) as Section[];
  const faq = (content.faq ?? []) as FaqItem[];
  const closing = sections.find((section) => section.id === "closing-pairs");
  return (
    <>
      <SiteHeader config={config} />
      <main id="main">
        <HeroTool id="tool" title={content.h1} intro={content.heroText}>
          <PairGeneratorTool language={config.language ?? "en"} />
        </HeroTool>
        <ExampleFromUrl />
        <div className="container">
          <p className="related-pages-note">
            Need several rounds without pairing anybody twice? Use the <a href="/partner-rotation/">Partner Rotation Generator</a>. Curious how the pairs are drawn? See <a href="/random-pairing-algorithm/">how the random pairing algorithm works</a>, with a reproducible example.
          </p>
        </div>
        <PairExampleLoader />
        {sections
          .filter((section) => section.id !== "closing-pairs")
          .map((section) => (
            <section key={section.id} id={section.id} className="home-section">
              <div className="container">
                <h2>{section.title}</h2>
                <SectionBody section={section} />
              </div>
            </section>
          )).slice(0, 1)}
        <KeepApartExample />
        {sections
          .filter(
            (section) =>
              section.id !== "closing-pairs" &&
              ![
                "keep-apart-lines",
                "keep-apart-example",
                "keep-apart-check",
              ].includes(section.id),
          )
          .map((section) => (
            <section key={section.id} id={section.id} className="home-section">
              <div className="container">
                <h2>{section.title}</h2>
                <SectionBody section={section} />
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
          <section id="closing-pairs" className="closing-band">
            <div className="container closing-band__inner">
              <div>
                <h2>{closing.title}</h2>
                <p>{closing.body}</p>
              </div>
              <a className="closing-band__link" href="#tool">Generate pairs</a>
            </div>
          </section>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
