"use client";

import { Circle, Document, Font, Line, Page, Polygon, StyleSheet, Svg, Text, View, pdf } from "@react-pdf/renderer";
import { PRINT_PALETTE as C } from "@/src/ui/components/charts/chartPalette";
import type { StructureFacts } from "@/convex/utils/structureReview";
import type { ChartWords, Say, Spec } from "./ReviewCharts";
import { coverLines, reviewParts, type ShownReview } from "./reviewOrder";

/**
 * The site structure review as a PDF (site-structure-review-plan-2026-11-26.md phase 5): drawn in the browser when
 * Download PDF is pressed, never stored or emailed, as the board reports are (`insights/_components/ReportPdf.tsx`).
 * The whole review with everything open: a cover, what to change first, every section with its words, charts and
 * tables, every page reviewed with what we found and what to do, the plan step by step, the rules and what the figures
 * cover. Each chart is printed from the same spec as the screen's, in the printed colours, with no hover words.
 */

// Words are never hyphenated, but one longer than a line (a page's link: More Handles' blog has links of 110 letters)
// may break where it must: left whole, it can't fit the page and the layout runs past what the PDF maker can write.
Font.registerHyphenationCallback((word) => (word.length > 40 ? word.match(/.{1,30}/g) ?? [word] : [word]));

/** The page's width inside its edges: A4, 48 points each side. */
const WIDTH = 595 - 96;

const s = StyleSheet.create({
  page: { backgroundColor: C.paper, color: C.ink, paddingTop: 64, paddingBottom: 56, paddingHorizontal: 48, fontFamily: "Helvetica", fontSize: 10.5, lineHeight: 1.5 },
  cover: { backgroundColor: C.cover, color: C.coverInk, padding: 56, fontFamily: "Helvetica", justifyContent: "space-between" },
  strip: { position: "absolute", top: 28, left: 48, right: 48, flexDirection: "row", justifyContent: "space-between", fontSize: 8, color: C.muted, borderBottomWidth: 0.5, borderBottomColor: C.rule, paddingBottom: 6 },
  // A set height: the page number is worked out as each page is drawn, and without one the More Handles review's
  // 50-odd pages laid a block out at -2e21, which the PDF maker refused (26 November 2026).
  footer: { position: "absolute", left: 48, right: 48, bottom: 26, height: 12, flexDirection: "row", justifyContent: "space-between", fontSize: 7.5, color: C.muted },
  part: { fontSize: 16, fontFamily: "Helvetica-Bold", marginBottom: 6, lineHeight: 1.25 },
  closed: { fontSize: 11, fontFamily: "Helvetica-Bold", marginBottom: 8 },
  heading: { fontSize: 11, fontFamily: "Helvetica-Bold", marginTop: 14, marginBottom: 6 },
  body: { fontSize: 10.5, marginBottom: 8 },
  quiet: { fontSize: 8.5, color: C.secondary },
  chart: { marginTop: 10, marginBottom: 12 },
  chartTitle: { fontSize: 10, fontFamily: "Helvetica-Bold", marginBottom: 2 },
  row: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: C.rule, paddingVertical: 4 },
  headRow: { flexDirection: "row", borderBottomWidth: 0.75, borderBottomColor: C.ink, paddingBottom: 3 },
  cell: { flex: 2, fontSize: 9, paddingRight: 6 },
  numberCell: { flex: 1, fontSize: 9, fontFamily: "Courier", textAlign: "right" },
  headCell: { flex: 2, fontSize: 8, color: C.secondary, paddingRight: 6 },
  headNumber: { flex: 1, fontSize: 8, color: C.secondary, textAlign: "right" },
  figures: { flexDirection: "row", gap: 12, marginTop: 6, marginBottom: 14 },
  figure: { flex: 1, borderTopWidth: 1.5, borderTopColor: C.ink, paddingTop: 6 },
  figureValue: { fontSize: 16, fontFamily: "Courier-Bold", lineHeight: 1.2, marginVertical: 3 },
  entry: { borderTopWidth: 0.5, borderTopColor: C.rule, paddingTop: 8, marginTop: 8 },
  numbered: { flexDirection: "row", gap: 8, marginBottom: 4 },
  number: { width: 14, fontSize: 9.5, fontFamily: "Courier-Bold", color: C.you },
});

/** The built-in fonts hold no arrow, and a few dashes and quotes print oddly: plain stand-ins. */
const plain = (text: string) => text.replace(/→/g, "to").replace(/−/g, "-");

/** The printed colours, a group each in turn, as the screen's squares are. */
const PRINT_COLOURS = [C.you, "#3B82F6", "#14B8A6", "#8B5CF6", "#F59E0B", C.muted];

function Squares({ spec }: { spec: Extract<Spec, { kind: "grid" }> }) {
  const counts = spec.groups.map((group) => group.count);
  const cells = counts.flatMap((count, at) => Array.from({ length: count }, () => PRINT_COLOURS[at % PRINT_COLOURS.length]));
  return (
    <View style={{ flexDirection: "row", gap: 16 }}>
      <View style={{ width: 150, flexDirection: "row", flexWrap: "wrap", gap: 1.5 }}>
        {cells.map((colour, at) => <View key={at} style={{ width: 13.5, height: 13.5, backgroundColor: colour }} />)}
      </View>
      <View style={{ flex: 1 }}>
        {spec.groups.map((group, at) => (
          <View key={group.key} style={[s.row, { alignItems: "center" }]}>
            <View style={{ width: 8, height: 8, marginRight: 6, backgroundColor: PRINT_COLOURS[at % PRINT_COLOURS.length] }} />
            <Text style={s.cell}>{group.name}</Text>
            <Text style={s.numberCell}>{group.count}</Text>
            <Text style={s.numberCell}>{group.was}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * Boxes laid out so each one's area is its value, the biggest first (the squarified treemap). Its own sizes only: a
 * box past the room left was laid out at -2e21 and the PDF maker refused the whole review (More Handles, 26 November 2026).
 */
function squarify(values: readonly number[], width: number, height: number) {
  const total = values.reduce((sum, value) => sum + value, 0) || 1;
  const order = values.map((value, at) => ({ at, area: (value / total) * width * height })).sort((a, b) => b.area - a.area);
  const out: Array<{ at: number; x: number; y: number; w: number; h: number }> = [];
  let x = 0, y = 0, w = width, h = height;
  let at = 0;
  while (at < order.length) {
    const side = Math.min(w, h);
    // The room left is too small for a box to be seen: what's left is left out, rather than laid out past the edge.
    if (side < 1) break;
    const row: typeof order = [];
    let worst = Infinity;
    while (at < order.length) {
      const next = [...row, order[at]];
      const sum = next.reduce((total2, item) => total2 + item.area, 0);
      const ratio = Math.max(...next.map((item) => Math.max((side * side * item.area) / (sum * sum), (sum * sum) / (side * side * item.area))));
      if (row.length > 0 && ratio > worst) break;
      row.push(order[at]);
      worst = ratio;
      at += 1;
    }
    const sum = row.reduce((total2, item) => total2 + item.area, 0);
    const thick = Math.min(sum / side, Math.max(w, h));
    let along = 0;
    for (const item of row) {
      const length = item.area / thick;
      if (w >= h) out.push({ at: item.at, x, y: y + along, w: thick, h: length });
      else out.push({ at: item.at, x: x + along, y, w: length, h: thick });
      along += length;
    }
    if (w >= h) { x += thick; w -= thick; } else { y += thick; h -= thick; }
  }
  return out;
}

/** A box's move in clicks, with a small drawn arrow: the built-in fonts hold none. */
function Move({ change }: { change: number }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
      <Svg width={6} height={6}><Polygon points={change > 0 ? "3,0 6,6 0,6" : "0,0 6,0 3,6"} fill="white" /></Svg>
      <Text style={{ fontSize: 6.5, color: "white" }}>{String(Math.abs(change))}</Text>
    </View>
  );
}

function Boxes({ items, height }: { items: Array<{ key: string; name: string; value: number; colour: string; caption: string; change?: number }>; height: number }) {
  const laid = squarify(items.map((item) => Math.max(item.value, 0.0001)), WIDTH, height);
  return (
    <View style={{ position: "relative", width: WIDTH, height }}>
      {laid.map((box) => {
        const item = items[box.at];
        return (
          <View key={item.key} style={{ position: "absolute", left: box.x, top: box.y, width: box.w, height: box.h, backgroundColor: item.colour, borderWidth: 1, borderColor: C.paper, padding: 3, overflow: "hidden" }}>
            {box.w > 60 && box.h > 22 ? <Text style={{ fontSize: 7, color: "white" }}>{item.name}</Text> : null}
            {box.w > 60 && box.h > 34 ? <Text style={{ fontSize: 6.5, color: "white" }}>{item.caption}</Text> : null}
            {item.change !== undefined && item.change !== 0 && box.w > 30 && box.h > 46 ? <Move change={item.change} /> : null}
          </View>
        );
      })}
    </View>
  );
}

function Bars({ rows, colour }: { rows: Array<{ key: string; label: string; share: number; line: string }>; colour: string }) {
  return (
    <View>
      {rows.map((row) => (
        <View key={row.key} style={{ marginBottom: 5 }} wrap={false}>
          <Text style={{ fontSize: 8.5 }}>{row.label}</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <View style={{ width: Math.max(1, row.share * (WIDTH - 150)), height: 7, backgroundColor: colour }} />
            <Text style={s.quiet}>{plain(row.line)}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

function Mirror({ spec }: { spec: Extract<Spec, { kind: "mirror" }> }) {
  const top = Math.max(1, ...spec.bars.map((bar) => bar.top));
  const bottom = Math.max(1, ...spec.bars.map((bar) => bar.bottom));
  const half = 60;
  const width = (WIDTH - 2 * (spec.bars.length - 1)) / spec.bars.length;
  return (
    <View>
      <View style={{ flexDirection: "row", gap: 2, height: half, alignItems: "flex-end" }}>
        {spec.bars.map((bar) => <View key={bar.key} style={{ width, height: Math.max(0.5, (bar.top / top) * half), backgroundColor: C.you }} />)}
      </View>
      <View style={{ flexDirection: "row", gap: 2, borderTopWidth: 0.75, borderTopColor: C.ink }}>
        {spec.bars.map((bar) => <Text key={bar.key} style={{ width, fontSize: 6.5, textAlign: "center", color: C.secondary }}>{bar.label}</Text>)}
      </View>
      <View style={{ flexDirection: "row", gap: 2, height: half, alignItems: "flex-start" }}>
        {spec.bars.map((bar) => <View key={bar.key} style={{ width, height: Math.max(0.5, (bar.bottom / bottom) * half), backgroundColor: C.rival }} />)}
      </View>
      <View style={{ flexDirection: "row", gap: 14, marginTop: 4 }}>
        <Text style={s.quiet}>{spec.topLabel}</Text>
        <Text style={s.quiet}>{spec.bottomLabel}</Text>
      </View>
    </View>
  );
}

function Moves({ spec }: { spec: Extract<Spec, { kind: "moves" }> }) {
  const most = Math.max(1, ...spec.rows.map((row) => Math.abs(row.change)));
  const half = (WIDTH - 170) / 2;
  return (
    <View>
      {spec.rows.map((row) => (
        <View key={row.key} style={{ flexDirection: "row", alignItems: "center", marginBottom: 4 }} wrap={false}>
          <Text style={{ width: 150, fontSize: 8, paddingRight: 6 }}>{row.label}</Text>
          <View style={{ width: half, flexDirection: "row", justifyContent: "flex-end" }}>
            {row.change < 0 ? <View style={{ width: (Math.abs(row.change) / most) * half, height: 7, backgroundColor: C.rival }} /> : null}
          </View>
          <View style={{ width: 0.75, height: 10, backgroundColor: C.ink }} />
          <View style={{ width: half }}>
            {row.change > 0 ? <View style={{ width: (row.change / most) * half, height: 7, backgroundColor: C.you }} /> : null}
          </View>
          <Text style={[s.quiet, { width: 20, textAlign: "right" }]}>{plain(row.detail)}</Text>
        </View>
      ))}
    </View>
  );
}

function Dots({ spec }: { spec: Extract<Spec, { kind: "dots" }> }) {
  const points = spec.groups.flatMap((group) => group.points).filter((point) => point.x > 0 && point.y > 0);
  const top = (values: number[]) => Math.pow(10, Math.ceil(Math.log10(Math.max(10, ...values))));
  const xMost = top(points.map((point) => point.x)), yMost = top(points.map((point) => point.y));
  const height = 200, left = 26, bottom = 14;
  const x = (value: number) => left + (Math.log10(value) / Math.log10(xMost)) * (WIDTH - left - 6);
  const y = (value: number) => height - bottom - (Math.log10(value) / Math.log10(yMost)) * (height - bottom - 6);
  const colours = [C.you, "#3B82F6"];
  return (
    <View>
      <Svg width={WIDTH} height={height}>
        <Line x1={left} y1={height - bottom} x2={WIDTH} y2={height - bottom} stroke={C.rule} strokeWidth={0.75} />
        <Line x1={left} y1={0} x2={left} y2={height - bottom} stroke={C.rule} strokeWidth={0.75} />
        {spec.groups.flatMap((group, at) => group.points.filter((point) => point.x > 0 && point.y > 0).map((point, i) => (
          <Circle key={`${group.key}-${i}`} cx={x(point.x)} cy={y(point.y)} r={2.6} fill={colours[at % colours.length]} />
        )))}
      </Svg>
      <View style={{ flexDirection: "row", gap: 14 }}>
        {spec.groups.map((group, at) => (
          <View key={group.key} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <View style={{ width: 7, height: 7, backgroundColor: colours[at % colours.length] }} />
            <Text style={s.quiet}>{group.name}</Text>
          </View>
        ))}
        <Text style={s.quiet}>{`${spec.x} · ${spec.y}`}</Text>
      </View>
    </View>
  );
}

function Against({ spec }: { spec: Extract<Spec, { kind: "against" }> }) {
  const most = Math.max(1, ...spec.rows.flatMap((row) => [row.now, row.usual ?? 0])) * 1.15;
  const track = WIDTH - 170;
  return (
    <View>
      {spec.rows.map((row) => (
        <View key={row.key} style={{ flexDirection: "row", alignItems: "center", marginBottom: 5 }} wrap={false}>
          <Text style={{ width: 150, fontSize: 8, paddingRight: 6 }}>{row.label}</Text>
          <View style={{ width: track, height: 9, position: "relative" }}>
            <View style={{ width: Math.max(0.5, (row.now / most) * track), height: 9, backgroundColor: C.you }} />
            {row.usual !== null ? <View style={{ position: "absolute", left: (row.usual / most) * track, top: -2, width: 1.25, height: 13, backgroundColor: C.ink }} /> : null}
          </View>
          <Text style={[s.quiet, { width: 20, textAlign: "right" }]}>{row.nowWord}</Text>
        </View>
      ))}
    </View>
  );
}

/** A chart printed from its spec, its title and hint above it, without the hover words. */
function PrintChart({ spec }: { spec: Spec }) {
  const hint = spec.hint.split(/(?<=\.)\s+/).filter((sentence) => !/^(Hover|Passa)\b/.test(sentence)).join(" ");
  return (
    <View style={s.chart} wrap={false}>
      <Text style={s.chartTitle}>{spec.title}</Text>
      <Text style={[s.quiet, { marginBottom: 6 }]}>{hint}</Text>
      {spec.kind === "grid" ? <Squares spec={spec} />
        : spec.kind === "tree" ? <Boxes height={170} items={spec.items.map((item, at) => ({ key: item.id, name: item.name, value: item.value, colour: PRINT_COLOURS[at % PRINT_COLOURS.length], caption: item.caption }))} />
          : spec.kind === "bars" ? <Bars colour="#3B82F6" rows={spec.rows.map((row) => ({ key: row.key, label: row.label, share: row.shares[0] ?? 0, line: row.line }))} />
            : spec.kind === "mirror" ? <Mirror spec={spec} />
              : spec.kind === "map" ? (
                <View>
                  <Boxes height={190} items={spec.boxes.map((box) => ({ key: box.id, name: box.name, value: box.size, colour: box.before !== null && box.now < box.before ? C.rival : C.you, caption: box.figure, change: box.before === null ? undefined : box.now - box.before }))} />
                  <View style={{ flexDirection: "row", gap: 14, marginTop: 5 }}>
                    {([[C.you, spec.more], [C.rival, spec.fewer]] as const).map(([colour, word]) => (
                      <View key={word} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}><View style={{ width: 7, height: 7, backgroundColor: colour }} /><Text style={s.quiet}>{word}</Text></View>
                    ))}
                  </View>
                </View>
              )
                : spec.kind === "moves" ? <Moves spec={spec} />
                  : spec.kind === "dots" ? <Dots spec={spec} />
                    : <Against spec={spec} />}
    </View>
  );
}

/** A small table: its headings, then a row each. */
function Table({ heads, rows, numbers }: { heads: string[]; rows: string[][]; numbers: boolean[] }) {
  return (
    <View style={{ marginTop: 6, marginBottom: 10 }}>
      <View style={s.headRow} wrap={false}>{heads.map((word, at) => <Text key={word} style={numbers[at] ? s.headNumber : s.headCell}>{word}</Text>)}</View>
      {rows.map((row, i) => (
        <View key={i} style={s.row} wrap={false}>{row.map((cell, at) => <Text key={at} style={numbers[at] ? s.numberCell : s.cell}>{cell}</Text>)}</View>
      ))}
    </View>
  );
}

type Draw = { review: ShownReview; t: ChartWords; tc: ChartWords; say: Say; client: string };

function ReviewDocument({ review, t, tc, say, client }: Draw) {
  const facts: StructureFacts = review.facts;
  const parts = reviewParts(facts, review.sections, t, tc, say);
  const pageWords = new Map(review.pages.map((page) => [page.path, page]));
  const names = new Map(facts.pages.map((page) => [page.path, page.name]));
  const byPath = new Map(facts.pages.map((page) => [page.path, page]));
  const sale = facts.saleWord;
  const ga = facts.analytics ? { from: say.day(facts.analytics.from), to: say.day(facts.analytics.to) } : null;
  const made = review.review.madeAt ? say.day(new Date(review.review.madeAt).toISOString().slice(0, 10)) : "";
  const plan = review.plan;
  const titles = new Map(parts.map((part) => [part.id, part.title]));
  return (
    <Document title={`${t("title")}, ${review.review.host}`}>
      <Page size="A4" style={s.cover}>
        <Text style={{ fontSize: 9, color: C.coverMuted, letterSpacing: 1, textTransform: "uppercase" }}>{client}</Text>
        <View>
          <Text style={{ fontSize: 30, fontFamily: "Helvetica-Bold", color: C.coverAccent, lineHeight: 1.2 }}>{t("title")}</Text>
          <Text style={{ fontSize: 13, color: C.coverInk, marginTop: 10 }}>{review.review.host}</Text>
          <Text style={{ fontSize: 10, color: C.coverMuted, marginTop: 18, lineHeight: 1.5 }}>{t("description")}</Text>
        </View>
        <Text style={{ fontSize: 9, color: C.coverMuted }}>{made ? t("pdf.made", { day: made }) : ""}</Text>
      </Page>
      <Page size="A4" style={s.page} wrap>
        <View style={s.strip} fixed>
          <Text>{`${client} · ${t("title")}`}</Text>
          <Text>{review.review.host}</Text>
        </View>
        <View style={s.footer} fixed>
          <Text>{facts.analytics ? t("pdf.footer") : t("pdf.footerConsole")}</Text>
          <Text render={({ pageNumber, totalPages }) => t("pdf.page", { page: pageNumber, of: totalPages })} />
        </View>

        {plan ? (
          <View>
            <Text style={s.part}>{t("first")}</Text>
            {plan.first.says.map((line) => <Text key={line} style={s.body}>{line}</Text>)}
            {plan.first.steps.map((step, at) => (
              <View key={step.step} style={s.numbered}><Text style={s.number}>{at + 1}</Text><Text style={{ flex: 1 }}>{`${step.words} ${t("seeStep", { step: step.step })}`}</Text></View>
            ))}
          </View>
        ) : null}
        <View style={s.figures}>
          {[
            [t("figures.clicks"), say.n(facts.totals.clicks)],
            [t("figures.impressions"), say.n(facts.totals.impressions)],
            [t("figures.shared"), say.n(facts.totals.shared)],
            ...(ga ? [[t("figures.sold", { sale }), say.n(facts.totals.sales)]] : []),
          ].map(([label, value]) => (
            <View key={label} style={s.figure}><Text style={s.quiet}>{label}</Text><Text style={s.figureValue}>{value}</Text></View>
          ))}
        </View>
        <Text style={s.body}>{t("aboutSays", { host: review.review.host, from: say.day(facts.span.from), to: say.day(facts.span.to) })}</Text>

        {parts.map((part) => {
          const section = facts.sections.find((entry) => entry.id === part.id);
          return (
            <View key={part.id} break>
              <Text style={s.part}>{part.title}</Text>
              {part.words ? <Text style={s.closed}>{part.words.closed}</Text> : null}
              {(part.words?.paragraphs ?? []).map((line) => <Text key={line} style={s.body}>{line}</Text>)}
              {section?.id === facts.homeSection ? <Text style={s.quiet}>{t("parts.homeLeftOut")}</Text> : null}
              {part.charts.map((spec) => <PrintChart key={spec.title} spec={spec} />)}
              {part.id === "stands" && facts.topKeywords.length > 0 ? (
                <Table heads={[t("keywords.keyword"), t("keywords.searches"), t("keywords.position")]} numbers={[false, true, true]}
                  rows={facts.topKeywords.map((row) => [row.keyword, row.searches === null ? "–" : say.n(row.searches), say.position(row.position)])} />
              ) : null}
              {part.id === "sharing" ? (
                <Table heads={[t("pairsTable.kind"), t("pairsTable.example"), t("pairsTable.keywords")]} numbers={[false, false, true]}
                  rows={facts.pairs.map((row) => [tc(`pairs.names.${row.kind}`), row.keyword, say.n(row.keywords)])} />
              ) : null}
              {part.id === "gaps" ? (
                <Table heads={[t("keywords.keyword"), t("gapsTable.adds"), t("keywords.searches"), t("keywords.position")]} numbers={[false, false, true, true]}
                  rows={facts.gaps.map((row) => [row.keyword, row.head, say.n(row.searches), say.position(row.position)])} />
              ) : null}
              {part.id === "blog" && facts.blog && facts.blog.sameGround.length > 0 ? (
                <Table heads={[t("groundTable.posts"), t("groundTable.keywords"), t("groundTable.shown")]} numbers={[false, true, true]}
                  rows={facts.blog.sameGround.map((row) => [row.paths.map((path) => names.get(path) ?? path).join(", "), say.n(row.keywords), say.n(row.impressions)])} />
              ) : null}
              {part.id === "sells" && ga ? (
                <Table heads={[t("sellsTable.page"), t("sellsTable.visits"), t("sellsTable.sold", { sale }), t("sellsTable.worth")]} numbers={[false, true, true, true]}
                  rows={facts.sells.pages.flatMap((path) => byPath.get(path) ?? []).map((row) => [row.name, say.n(row.visits), say.n(row.sales), say.money(row.worth)])} />
              ) : null}
              {section ? (
                <>
                  {section.keywords.length > 0 ? (
                    <Table heads={[t("keywords.keyword"), t("keywords.searches"), t("keywords.position"), t("keywords.pages")]} numbers={[false, true, true, false]}
                      rows={section.keywords.map((row) => [row.keyword, row.searches === null ? "–" : say.n(row.searches), say.position(row.position), row.pages.map((path) => names.get(path) ?? path).join(", ")])} />
                  ) : null}
                  {section.reviewed.length > 0 ? <Text style={s.heading}>{t("pages.title", { name: part.title })}</Text> : null}
                  {section.reviewed.flatMap((path) => byPath.get(path) ?? []).map((page, at) => {
                    const words = pageWords.get(page.path);
                    return (
                      <View key={page.path} style={s.entry} wrap={false}>
                        <Text style={{ fontSize: 10.5, fontFamily: "Helvetica-Bold" }}>{`${at + 1}  ${page.name}`}</Text>
                        <Text style={s.quiet}>{`${review.review.host}${page.path}`}</Text>
                        <Text style={[s.quiet, { marginTop: 2 }]}>
                          {[
                            `${t("pages.clicks")} ${say.n(page.clicks)}`, `${t("pages.position")} ${say.position(page.position)}`,
                            ...(ga ? [`${t("pages.sold", { sale })} ${say.n(page.sales)}`, `${t("pages.worth")} ${say.money(page.worth)}`] : []),
                            words ? t(`pages.labels.${words.label}`) : t("pages.labels.NONE"),
                          ].join("  ·  ")}
                        </Text>
                        {words ? (
                          <>
                            <Text style={[s.body, { marginTop: 4, marginBottom: 3 }]}>{words.found}</Text>
                            {words.do.map((line, i) => <View key={line} style={s.numbered}><Text style={s.number}>{i + 1}</Text><Text style={{ flex: 1, fontSize: 10 }}>{line}</Text></View>)}
                          </>
                        ) : null}
                      </View>
                    );
                  })}
                </>
              ) : null}
            </View>
          );
        })}

        {plan ? (
          <View break>
            <Text style={s.part}>{t("parts.plan")}</Text>
            {plan.steps.map((step) => (
              <View key={step.at} style={s.entry} wrap={false}>
                <Text style={{ fontSize: 10.5, fontFamily: "Helvetica-Bold" }}>{`${step.at}  ${step.title}`}</Text>
                <Text style={s.quiet}>{[t(`plan.whens.${step.when}`), step.sections.map((id) => titles.get(id) ?? id).join(", "), step.searches !== null ? t("pages.searchesAMonth", { searches: say.n(step.searches) }) : ""].filter(Boolean).join("  ·  ")}</Text>
                <Text style={[s.body, { marginTop: 4 }]}>{step.issue}</Text>
                {step.pages.length > 0 ? <Text style={s.quiet}>{`${t("plan.pages")}: ${step.pages.map((path) => names.get(path) ?? path).join(", ")}`}</Text> : null}
                {step.tasks.map((task, i) => <View key={task} style={s.numbered}><Text style={s.number}>{i + 1}</Text><Text style={{ flex: 1, fontSize: 10 }}>{task}</Text></View>)}
              </View>
            ))}
            <Text style={[s.part, { marginTop: 18 }]}>{t("parts.tidy")}</Text>
            <Text style={s.body}>{t("tidySays")}</Text>
            {plan.tidy.map((rule, i) => <View key={rule} style={s.numbered}><Text style={s.number}>{i + 1}</Text><Text style={{ flex: 1, fontSize: 10 }}>{rule}</Text></View>)}
          </View>
        ) : null}
        <View break>
          <Text style={s.part}>{t("parts.cover")}</Text>
          {coverLines(facts, t, say).map((line) => <Text key={line} style={s.body}>{line}</Text>)}
        </View>
      </Page>
    </Document>
  );
}

/** Draw the review and save it as a PDF named after the website. */
export async function downloadReviewPdf(draw: Draw): Promise<void> {
  const blob = await pdf(<ReviewDocument {...draw} />).toBlob();
  const url = URL.createObjectURL(blob);
  const link = window.document.createElement("a");
  link.href = url;
  link.download = `${draw.review.review.host.replace(/^www\./, "")}-site-structure-review.pdf`;
  window.document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export { ReviewDocument };
