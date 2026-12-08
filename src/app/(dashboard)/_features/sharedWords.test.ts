import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import en from "@/messages/en.json";
import it_ from "@/messages/it.json";

/**
 * The shared parts in this folder read their words from whichever screen uses them: Admin's Page classification and
 * website profile, and Settings → Your websites (docs/plans/active/clients-mix-build-plan-2026-12-05.md). Their sections
 * are built at run time (`useTranslations(\`${words}.edit\`)`), so `npm run check:messages` can't look their keys up and
 * skips them. This holds every key each part asks for to be there under every screen's words, in English and Italian,
 * so a key added to one screen's words and not the other's fails here rather than on that screen.
 */

const HERE = path.join(process.cwd(), "src/app/(dashboard)/_features");
const LANGUAGES = { en, it: it_ } as Record<string, Record<string, unknown>>;

const at = (messages: Record<string, unknown>, dotted: string): unknown =>
  dotted.split(".").reduce<unknown>((node, key) => (node && typeof node === "object" ? (node as Record<string, unknown>)[key] : undefined), messages);

/** The literal keys a file asks a translator of that name for: `t("save")`, `t("columns.page")`. */
function keysOf(file: string, name: string): string[] {
  const text = readFileSync(path.join(HERE, file), "utf8");
  return [...new Set([...text.matchAll(new RegExp(`\\b${name}\\(\\s*"([^"]+)"`, "g"))].map((match) => match[1]))];
}

/** Each shared part: its file, the translator, the section under a screen's words it reads, and the screens' words. */
const PARTS = [
  { file: "classification/ClassificationEditor.tsx", name: "t", under: "edit", roots: ["admin.siteView.classification", "yourWebsites.classification"] },
  { file: "classification/ClassificationEditor.tsx", name: "tClassification", under: "", roots: ["admin.siteView.classification", "yourWebsites.classification"] },
  { file: "classification/RemoveClassificationDialog.tsx", name: "t", under: "remove", roots: ["admin.siteView.classification", "yourWebsites.classification"] },
  { file: "website-settings/BrandNamesCard.tsx", name: "t", under: "", roots: ["admin.siteView.profile.brands", "yourWebsites.site.names"] },
  { file: "website-settings/BusinessCard.tsx", name: "t", under: "", roots: ["admin.siteView.profile.business", "yourWebsites.site.business"] },
];

/** Words a part picks by a value (`t(\`kinds.${kind}\`)`): every screen's words have the same choices. */
const CHOSEN = [
  { roots: ["admin.siteView.classification", "yourWebsites.classification"], sections: ["kinds", "kindsInline", "certainty", "edit.placeholders", "edit.problems"] },
];

describe("the shared parts' words are there for every screen that uses them", () => {
  for (const part of PARTS) {
    const keys = keysOf(part.file, part.name);
    it(`${part.file} (${part.name}) asks for words it has`, () => expect(keys.length).toBeGreaterThan(0));
    for (const [language, messages] of Object.entries(LANGUAGES)) {
      for (const root of part.roots) {
        it(`${part.file} finds every word under ${root} in ${language}`, () => {
          const missing = keys.filter((key) => typeof at(messages, [root, part.under, key].filter(Boolean).join(".")) !== "string");
          expect(missing).toEqual([]);
        });
      }
    }
  }

  for (const { roots, sections } of CHOSEN) {
    for (const section of sections) {
      it(`${section} offers the same choices under ${roots.join(" and ")}, in every language`, () => {
        const choices = (language: Record<string, unknown>, root: string) => Object.keys((at(language, `${root}.${section}`) ?? {}) as object).sort();
        const first = choices(en, roots[0]);
        expect(first.length).toBeGreaterThan(0);
        for (const messages of Object.values(LANGUAGES)) for (const root of roots) expect(choices(messages, root), `${root}.${section}`).toEqual(first);
      });
    }
  }
});
