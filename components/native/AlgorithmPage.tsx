import { Cards } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { renderCopy, renderCopyInline } from "@/lib/render-copy";
import { PairVerifyDemo } from "@/components/native/PairVerifyDemo";
import { ALGORITHM_EXAMPLE, ALGORITHM_EXAMPLE_RULED } from "@/lib/algorithm-example";
import type { NativeRouteProps } from "@/components/native/registry";

type Step = { title: string; body: string };
type Item = { title: string; body: string };
type TableRow = { cells: string[] };
type TableData = { caption?: string; columns?: string[]; rows?: TableRow[] };
type Section = { id: string; title: string; body: string; steps?: Step[]; items?: Item[]; table?: TableData };
type Cta = { label: string; href: string };

function Steps({ steps, id }: { steps: Step[]; id: string }) {
  return (
    <ol className="step-list">
      {steps.map((s, i) => (
        <li key={s.title}>
          <strong className="step-list__title">{s.title}</strong>
          <p>{renderCopyInline(s.body, `${id}-st-${i}`)}</p>
        </li>
      ))}
    </ol>
  );
}

function DataTable({ table }: { table: TableData }) {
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

function ExampleInputs({ label, example }: { label: string; example: typeof ALGORITHM_EXAMPLE }) {
  return (
    <div className="pr-card">
      <h3>{label}</h3>
      <pre className="pg-example__pre">{example.roster}</pre>
      <p className="pr-card__body">
        Rounds: {example.rounds} · Seed: {example.seed} · Exclusions: {example.exclusions || "none"} · Locked pairs:{" "}
        {example.lockedPairs || "none"}
      </p>
    </div>
  );
}

// The guide page: explains the algorithm, publishes one complete fixed-seed
// example computed with lib/pair-engine.ts, and hands the reader to the tool.
export default function AlgorithmPage({ content, route, config }: NativeRouteProps) {
  const sections = (content.sections ?? []) as Section[];
  const ctas = ((content as { ctas?: Cta[] }).ctas ?? []) as Cta[];
  const closing = sections.find((s) => s.id === "back-to-tool");
  const bodySections = sections.filter((s) => s.id !== "back-to-tool");
  const worked = sections.find((s) => s.id === "worked-example");
  // The verifier's expected pairs come from the published table itself, so
  // the page can never drift from what it asks the reader to check.
  const expected = [1, 2, 3].map((r) =>
    (worked?.table?.rows ?? [])
      .filter((row) => row.cells[3] === String(r))
      .map((row) => `${row.cells[1]} & ${row.cells[2]}`),
  );
  const loadCta = ctas[0];
  const closingCtas = ctas.slice(1);

  return (
    <>
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <header className="page-head">
          <h1>{content.h1}</h1>
          <p className="lede">{renderCopyInline(content.heroText, "lede")}</p>
        </header>

        {bodySections.map((section) => (
          <section key={section.id} id={section.id} className="home-section">
            <div className="container">
              <h2>{section.title}</h2>
              {section.body ? <div className="prose">{renderCopy(section.body, `s-${section.id}`)}</div> : null}
              {section.id === "worked-example" ? <ExampleInputs label="Complete inputs" example={ALGORITHM_EXAMPLE} /> : null}
              {section.id === "rules" ? <ExampleInputs label="Inputs for this variant" example={ALGORITHM_EXAMPLE_RULED} /> : null}
              {section.table ? <DataTable table={section.table} /> : null}
              {section.steps ? <Steps steps={section.steps} id={section.id} /> : null}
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
              {section.id === "reproduce" ? (
                <>
                  <div className="pr-cta-row">
                    <a className="btn btn--primary" href={loadCta?.href ?? "/#tool"}>
                      {loadCta?.label ?? "Open the tool"}
                    </a>
                  </div>
                  <PairVerifyDemo expected={expected} />
                </>
              ) : null}
            </div>
          </section>
        ))}

        {closing ? (
          <section id={closing.id} className="closing-band">
            <div className="container closing-band__inner">
              <div>
                <h2>{closing.title}</h2>
                <div className="prose">{renderCopy(closing.body, `s-${closing.id}`)}</div>
                <div className="pr-cta-row">
                  {closingCtas.map((cta) => (
                    <a key={cta.href} className="btn btn--primary" href={cta.href}>
                      {cta.label}
                    </a>
                  ))}
                </div>
                <p className="related-pages-note">
                  Related: <a href="/">Random Pair Generator</a> · <a href="/partner-rotation/">Partner Rotation Generator</a> ·{" "}
                  <a href="/contact/">Contact</a>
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