"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { ConversionColumns } from "@/convex/googleAnalyticsConversionsMap";
import { NOT_SORTED_KIND } from "@/convex/utils/pageKinds";
import { NO_PAGE_KIND, OTHER_KIND } from "@/convex/utils/sees/analyticsChannel";
import { useSystemSettings } from "@/src/context/SystemSettingsContext";
import { ConversionsMap, type ConversionsCount, type ConversionsMapRow } from "@/src/ui/components/screens/ConversionsMap";
import { COMPARES, COUNTS, Choice, useMapWordsAgainst, type Compare } from "../../../analytics/_components/ConversionsMapWords";
import { wordsOf } from "../../../analytics/_components/eventWords";
import { countryName } from "../../../search-console/_components/countries";
import { readerLanguage } from "../../../search-console/_components/searchConsoleFormat";
import { Part } from "./ReportParts";
import { NotConnected, useNotConnectedWords, useReport } from "./ReportWords";

/** The Conversions map's ways of splitting, as Google Analytics' Columns menu offers them. */
const COLUMNS = ["kind", "channel", "device", "country"] as const satisfies readonly ConversionColumns[];

/**
 * Conversions (8 December 2026, Anthony: "add conversions to the seo report - under performance and above pages up and
 * down", with Google Analytics' Conversions map as the spec): the same card, with its Count, Columns and Compare menus,
 * drawn from what the report saved. The 30 days are the report's, and Compare sets them beside the 30 before. A square
 * opens nothing, as nothing on a report leaves the report. A report written before then saved no map and has no part.
 */
export function Conversions() {
  const t = useTranslations("insights.reports.conversions");
  const map = useTranslations("googleAnalytics.conversionsMap");
  const events = useTranslations("googleAnalytics.events");
  const devices = useTranslations("googleAnalytics.filters.devices");
  const flow = useTranslations("googleAnalytics.conversionFlow");
  const kinds = useTranslations("googleAnalytics.channelPage.kinds");
  const { platformName } = useSystemSettings();
  const { body, spans, host } = useReport();
  const off = useNotConnectedWords();
  const [count, setCount] = useState<ConversionsCount>("visits");
  const [columns, setColumns] = useState<ConversionColumns>("kind");
  const [compare, setCompare] = useState<Compare>("none");
  const words = useMapWordsAgainst(count, spans.before);
  const saved = body.conversionsMap;
  if (saved === undefined) return null;
  const grid = saved ? saved[columns] : null;
  const language = readerLanguage();
  // Each column named as Conversions names it: a Classification by the name saved, a device in words, a country by name.
  const columnName = (key: string, name: string | null) => {
    if (columns === "kind") return key === NOT_SORTED_KIND ? flow("unclassified") : key === NO_PAGE_KIND ? kinds("noPage") : key === OTHER_KIND ? kinds("other") : name ?? key;
    if (columns === "device") return devices.has(key) ? devices(key) : key;
    if (columns === "country") {
      const code = key === "" ? saved?.main ?? "" : key;
      return countryName(code, language) ?? code.toUpperCase();
    }
    return key;
  };
  const named = (grid?.columns ?? []).map((column) => ({ ...column, name: columnName(column.key, column.name) }));
  const rows: ConversionsMapRow[] = (grid?.rows ?? []).map((row) => ({
    ...row,
    name: row.name ?? (events.has(row.eventName) ? events(row.eventName) : wordsOf(row.eventName)),
  }));
  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      <Choice label={map("count")} value={count} choices={COUNTS} word={(choice) => map(`counts.${choice}`)} onChange={setCount} />
      <Choice label={map("columns")} value={columns} choices={COLUMNS} word={(choice) => map(`columnsOf.${choice}`)} onChange={setColumns} />
      <Choice label={map("compare")} value={compare} choices={COMPARES} word={(choice) => (choice === "before" ? spans.before : map("compares.none"))} onChange={setCompare} />
    </div>
  );
  const csv = () => [
    ["event", ...named.map((column) => column.name)].join(","),
    ...rows.map((row) => [row.eventName, ...row.cells.map((cell) => (count === "events" ? cell.times : cell.visits))].join(",")),
  ].join("\n");
  return (
    <Part id="conversions" title={t("title")} line={t("line")}>
      {saved ? (
        <ConversionsMap
          title={map("title")}
          hint={t("hint", { span: spans.span })}
          controls={controls}
          columns={named}
          rows={rows}
          count={count}
          compare={compare === "before" && (grid?.hasBefore ?? false)}
          words={words}
          newWord={map("new")}
          pickWord={map("conversion")}
          exportName={`${host}-seo-report-conversions`}
          csv={csv}
          caption={[host, spans.span, platformName].join(" · ")}
          emptyText={map("nothing")}
        />
      ) : <NotConnected words={off.analytics} />}
    </Part>
  );
}
