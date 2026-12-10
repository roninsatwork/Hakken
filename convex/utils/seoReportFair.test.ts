import { describe, expect, it } from "vitest";
import { seoReportFindings } from "./sees/own/insights";
import { auditSpeaks, fairHealth, fairNamedInAi, fairQuestions, hasPlaces } from "./seoReportFair";

const moved = (pages: number) => ({ up: pages, down: 0, biggestRise: null, weeks: [], lines: [] });
const health = (over: object = {}) => ({ score: { now: 50, before: 20 }, problems: 2, notIndexed: null, audits: [{ day: "2026-10-05", score: 20, pagesRead: 900 }, { day: "2026-11-15", score: 50, pagesRead: 900 }], beforeDay: "2026-10-05", beforePagesRead: 900, pagesRead: 900, ...over });
const checks = (before: number, now: number) => [before, now].map((asked, at) => ({ day: `2026-1${at}-15`, engines: Array.from({ length: asked }, (_, one) => ({ engine: `e${one}`, named: 1 })) }));
const ai = (before: number, now: number) => ({ questions: 10, named: { now: 5, before: 7 }, mostNamed: null, checks: checks(before, now) });

describe("the audit's score", () => {
  it("is shown when the audit read enough of the website, or kept no count", () => {
    expect(fairHealth({ siteHealth: health(), pagesMoved: moved(3000) })).toMatchObject({ speaks: true, score: { now: 50, before: 20 }, beforeThin: false });
    expect(auditSpeaks({ siteHealth: health({ pagesRead: undefined }), pagesMoved: moved(3000) })).toBe(true);
    // A small website's whole audit is a few pages.
    expect(auditSpeaks({ siteHealth: health({ pagesRead: 15 }), pagesMoved: moved(2) })).toBe(true);
    // Three pages or fewer is an audit that was turned away, as the Site audit page says, however small the website.
    expect([0, 1, 2, 3, 4].map((pagesRead) => auditSpeaks({ siteHealth: health({ pagesRead }), pagesMoved: moved(0) }))).toEqual([false, false, false, false, true]);
  });

  it("isn't shown from 2 pages of 3,000, and only audits that read enough get a bar", () => {
    const earlier = { day: "2026-10-05", score: 20, pagesRead: 900 };
    expect(fairHealth({ siteHealth: health({ pagesRead: 2, audits: [earlier, { day: "2026-11-15", score: 50, pagesRead: 2 }] }), pagesMoved: moved(3000) })).toMatchObject({ speaks: false, score: null, audits: [earlier] });
    // An older report kept no count for each audit, so none of its bars can be trusted.
    expect(fairHealth({ siteHealth: health({ pagesRead: 2, audits: [{ day: "2026-10-05", score: 0 }, { day: "2026-11-15", score: 50 }] }), pagesMoved: moved(3000) }).audits).toEqual([]);
  });

  it("isn't set against an audit that read too little", () => {
    const thin = health({ beforePagesRead: 1, audits: [{ day: "2026-10-05", score: 0, pagesRead: 1 }, { day: "2026-11-15", score: 50, pagesRead: 900 }] });
    expect(fairHealth({ siteHealth: thin, pagesMoved: moved(3000) })).toEqual({ speaks: true, beforeThin: true, score: { now: 50, before: null }, audits: [{ day: "2026-11-15", score: 50, pagesRead: 900 }] });
  });
});

describe("AI answers against the check before", () => {
  const box = (before: number, now: number, figure: { now: number; before: number | null }) => fairNamedInAi({ summary: { namedInAi: figure } as never, aiAnswers: ai(before, now) });

  it("compares as many answers, or a fall that came with more", () => {
    expect(box(5, 5, { now: 16, before: 14 })).toEqual({ figure: { now: 16, before: 14 }, thin: null });
    expect(box(4, 5, { now: 5, before: 7 })).toEqual({ figure: { now: 5, before: 7 }, thin: null });
    expect(box(4, 5, { now: 16, before: null })).toEqual({ figure: { now: 16, before: null }, thin: null });
  });

  it("doesn't compare a rise that came with more answers or a fall with fewer, and says which check was short", () => {
    expect(box(4, 5, { now: 16, before: 14 })).toEqual({ figure: { now: 16, before: null }, thin: "before" });
    expect(box(5, 4, { now: 14, before: 16 })).toEqual({ figure: { now: 14, before: null }, thin: "now" });
  });

  it("goes by the answers where they were counted, as the same assistants can answer fewer questions", () => {
    const counted = ai(5, 5);
    const checks = counted.checks.map((check, at) => ({ ...check, engines: check.engines.map((entry) => ({ ...entry, asked: at === 0 ? 6 : 10 })) }));
    expect(fairNamedInAi({ summary: { namedInAi: { now: 16, before: 14 } } as never, aiAnswers: { ...counted, checks } }).thin).toBe("before");
  });

  it("holds the questions' figure to its own answers, never to who answered on the newest day", () => {
    // One assistant answered on the newest day, and the figure still counts every assistant's newest answer.
    expect(fairQuestions({ aiAnswers: { ...ai(5, 1), answers: { now: 50, before: 50 } } })).toEqual({ figure: { now: 5, before: 7 }, thin: null });
    expect(fairQuestions({ aiAnswers: { ...ai(5, 5), named: { now: 7, before: 5 }, answers: { now: 50, before: 40 } } }).thin).toBe("before");
  });
});

it("gives places only when at least two websites were measured", () => {
  expect(hasPlaces([487, null, null])).toBe(false);
  expect(hasPlaces([487, 0, null])).toBe(true);
});

it("the eye says neither figure the page won't", () => {
  const said = (data: object) => JSON.stringify(seoReportFindings(data as never));
  const fair = { summary: { namedInAi: { now: 16, before: 12 } }, siteHealth: health(), pagesMoved: moved(3000), aiAnswers: ai(5, 5) };
  expect(said(fair)).toMatch(/onPageScore/);
  expect(said(fair)).toMatch(/aiMentions/);
  const unfair = { ...fair, siteHealth: health({ pagesRead: 2 }), aiAnswers: ai(4, 5) };
  expect(said(unfair)).not.toMatch(/onPageScore|aiMentions/);
});
