import { Faq, HeroTool } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { renderCopy, renderCopyInline } from "@/lib/render-copy";
import { PairGeneratorTool } from "@/components/native/PairGeneratorTool";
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

function PairRowsMotif() {
  const rows = [
    ["1", "Bea", "Sol"],
    ["2", "Micah", "June"],
    ["3", "Omar", "Tess"],
  ];
  return (
    <figure className="pair-motif">
      <svg viewBox="0 0 320 132" role="img" aria-label="Three numbered pairs drawn from the six-name practice roster: 1 Bea and Sol, 2 Micah and June, 3 Omar and Tess">
        {rows.map(([n, a, b], i) => {
          const y = 26 + i * 40;
          return (
            <g key={n}>
              <text x="0" y={y + 4} className="pair-motif__num">
                {n}
              </text>
              <rect x="22" y={y - 15} width="86" height="28" rx="6" className="pair-motif__chip" />
              <text x="65" y={y + 4} textAnchor="middle" className="pair-motif__name">
                {a}
              </text>
              <rect x="112" y={y - 2} width="34" height="4" rx="2" className="pair-motif__link" />
              <rect x="150" y={y - 15} width="86" height="28" rx="6" className="pair-motif__chip" />
              <text x="193" y={y + 4} textAnchor="middle" className="pair-motif__name">
                {b}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption>One round from the six-name practice roster: three numbered pairs, one line each.</figcaption>
    </figure>
  );
}

function SectionBody({ section }: { section: Section }) {
  return (
    <>
      {section.body ? <div className="prose">{renderCopy(section.body, `s-${section.id}`)}</div> : null}
      {section.table ? <CapacityTable table={section.table} /> : null}
      {section.steps ? <Steps steps={section.steps} /> : null}
      {section.id === "classroom-workshops" ? <PairRowsMotif /> : null}
    </>
  );
}

export default function HomePage({ content, config }: NativeRouteProps) {
  const sections = (content.sections ?? []) as Section[];
  const faq = (content.faq ?? []) as FaqItem[];
  return (
    <>
      <SiteHeader config={config} />
      <main id="main">
        <HeroTool id="tool" title={content.h1} intro={content.heroText}>
          <PairGeneratorTool language={config.language ?? "en"} />
        </HeroTool>
        {sections.map((section) =>
          section.id === "closing-pairs" ? (
            <section key={section.id} className="closing-band" id={section.id}>
              <div className="container closing-band__inner">
                <h2>{section.title}</h2>
                <div className="prose">{renderCopy(section.body, `sec-${section.id}`)}</div>
                <a className="closing-band__link" href="#tool">
                  Make this week&rsquo;s pairs
                </a>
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
      </main>
      <SiteFooter config={config} />
    </>
  );
}
