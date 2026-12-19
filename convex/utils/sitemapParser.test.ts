import { describe, expect, test } from "vitest";
import { SitemapParser, parseSitemap, type SitemapEntry } from "./sitemapParser";

/** A sitemap file read as it arrives (sitemap-and-freshness-plan-2026-12-18.md, step 4). */

const entry = (at: number) => `<url><loc>https://a.com/p${at}/</loc><lastmod>2026-09-0${(at % 9) + 1}</lastmod><!-- <url><loc>https://a.com/hidden${at}/</loc></url> --></url>`;
const file = (count: number) => `<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${Array.from({ length: count }, (_unused, at) => entry(at)).join("\n")}</urlset>`;

describe("a sitemap file read a piece at a time", () => {
  test("gives what it gives read whole, wherever it's cut", () => {
    const text = file(12);
    const whole = parseSitemap(text);
    expect(whole).toMatchObject({ kind: "urlset" });
    for (const size of [1, 7, 64, 500]) {
      const parser = new SitemapParser();
      for (let at = 0; at < text.length; at += size) parser.push(text.slice(at, at + size));
      expect(parser.finish()).toEqual(whole);
    }
  });

  test("hands each page on as it's read, and stops when there are enough", () => {
    const taken: SitemapEntry[] = [];
    const parser = new SitemapParser((one) => taken.push(one) < 3);
    const text = file(10);
    let pushed = 0;
    for (let at = 0; at < text.length; at += 100) {
      pushed += 1;
      if (!parser.push(text.slice(at, at + 100))) break;
    }
    expect(taken.map((one) => one.loc)).toEqual(["https://a.com/p0/", "https://a.com/p1/", "https://a.com/p2/"]);
    expect(pushed).toBeLessThan(text.length / 100);
    expect(parser.finish()).toEqual({ kind: "urlset", entries: [] });
  });

  test("a page of HTML, a broken text list and an empty file are none of them a sitemap", () => {
    expect(parseSitemap("<html><body>Just a moment...</body></html>")).toEqual({ kind: "other" });
    expect(parseSitemap("https://a.com/one/\nnot an address\n")).toEqual({ kind: "other" });
    expect(parseSitemap("")).toEqual({ kind: "other" });
    // A text list handed on only once the whole of it is known to be addresses.
    const taken: SitemapEntry[] = [];
    const parser = new SitemapParser((one) => { taken.push(one); return true; });
    parser.push("https://a.com/one/\nhttps://a.com/t");
    expect(taken).toEqual([]);
    parser.push("wo/");
    parser.finish();
    expect(taken.map((one) => one.loc)).toEqual(["https://a.com/one/", "https://a.com/two/"]);
  });
});
