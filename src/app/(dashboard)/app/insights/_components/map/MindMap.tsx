"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/src/ui/components/screens/Button";
import { Meter } from "@/src/ui/components/screens/Meter";
import { CHART_COMPARATOR_GREY } from "@/src/ui/components/charts/chartPalette";
import { useElementWidth } from "@/src/hooks/useElementWidth";
import { HoverArea, useHoverReadout } from "../../../sites/_components/HoverReadout";
import { SiteMark } from "../../../sites/_components/SiteMark";
import { pct } from "../TopicCells";
import { groupHref, yourPagesHref } from "../topicHrefs";
import type { Topic, TopicsModel } from "../topicsModel";
import { TopicReadout, partsOf } from "./TopicMapParts";

/**
 * Way 1 of the topic map, the mind map (the Topics canvas's `MindMap`, signed off on 6 December 2026): you in the
 * middle, the groups round you and each group's topics out from it, and no third level (Anthony, 9 December 2026: "i
 * find this map very useful if we dropped the 3rd level"; topics have no subtopics since that day). A group
 * opens and closes; a topic has no page of its own since 9 December 2026. Drawn in real pixels at the measured width, so it never
 * stretches.
 */


const ROW = 30;
const CENTRE_W = 132;
const SUBJECT_W = 156;
const GAP = 28;
/** A closed group's room, so its box never touches the next. */
const CLOSED_H = 90;
/** How many of an open group's topics show before "more", in a group with none of the topics worth most. */
const FIRST_TOPICS = 10;
/**
 * The topics worth most, by searches a month, that the map shows to start: the rest sit behind each group's "more"
 * (Anthony, 9 December 2026, agreeing the Topics trims: 188 topics was too many to read).
 */
export const TOP_TOPICS = 15;

type Leaf = { topic: Topic } | { more: number };
type Placed = { key: string; name: string; topics: Topic[]; leaves: Leaf[]; open: boolean; top: number; rows: number };
type Side = { subjects: Placed[]; height: number };

/** Some topics' figures added up, for a group's box: what the box's bar and its hover show. */
function summed(id: string, name: string, topics: Topic[], hosts: readonly string[]): Topic {
  const searches = topics.reduce((sum, topic) => sum + topic.searches, 0);
  return {
    ...(topics[0] as Topic),
    id,
    name,
    searches,
    volume: topics.reduce((sum, topic) => sum + topic.volume, 0),
    sites: Object.fromEntries(hosts.map((host) => {
      const ranked = topics.reduce((sum, topic) => sum + (topic.sites[host]?.ranked ?? 0), 0);
      return [host, { ranked, top3: topics.reduce((sum, topic) => sum + (topic.sites[host]?.top3 ?? 0), 0), traffic: topics.reduce((sum, topic) => sum + (topic.sites[host]?.traffic ?? 0), 0), best: null, share: searches > 0 ? ranked / searches : null, page: null, pages: 0 }];
    })),
  };
}

/** The topics worth most among those kept, by searches a month: the ones the map shows to start. */
function topOf(model: TopicsModel, keep: (topic: Topic) => boolean): Set<string> {
  return new Set(model.topics.filter(keep).sort((a, b) => b.volume - a.volume).slice(0, TOP_TOPICS).map((topic) => topic.id));
}

function layoutMind(model: TopicsModel, open: Set<string>, whole: Set<string>, keep: (topic: Topic) => boolean, top: Set<string>): [Side, Side] {
  const subjects = model.groups
    .map((group) => ({ key: group.id, name: group.name, topics: group.topics.filter(keep).sort((a, b) => b.volume - a.volume) }))
    .filter((subject) => subject.topics.length > 0)
    .map((subject) => ({ ...subject, volume: subject.topics.reduce((sum, topic) => sum + topic.volume, 0) }))
    .sort((a, b) => b.volume - a.volume);
  const sides: [Side, Side] = [{ subjects: [], height: 0 }, { subjects: [], height: 0 }];
  for (const subject of subjects) {
    const isOpen = open.has(subject.key);
    // A group shows its topics among those worth most, or its first ten when it has none of them; the rest wait behind "more".
    const best = subject.topics.filter((topic) => top.has(topic.id));
    const first = best.length ? best : subject.topics.slice(0, FIRST_TOPICS);
    const cut = !whole.has(subject.key) && subject.topics.length > first.length + 1;
    const leaves: Leaf[] = !isOpen ? [] : cut
      ? [...first.map((topic) => ({ topic })), { more: subject.topics.length - first.length }]
      : subject.topics.map((topic) => ({ topic }));
    const rows = Math.max(CLOSED_H / ROW, leaves.length);
    // The side with less on it takes the next group, so the map stays even.
    const side = sides[0].height <= sides[1].height ? sides[0] : sides[1];
    side.subjects.push({ key: subject.key, name: subject.name, topics: subject.topics, leaves, open: isOpen, top: side.height, rows });
    side.height += rows * ROW + (isOpen ? 14 : 0);
  }
  return sides;
}

/** The middle of a leaf's row, the leaves centred on their group. */
const leafTop = (subject: Pick<Placed, "top" | "rows" | "leaves">, row: number) =>
  subject.top + row * ROW + ROW / 2 + ((subject.rows - subject.leaves.length) * ROW) / 2;

/** A curve from one point to another, leaving and arriving level. */
const curve = (x1: number, y1: number, x2: number, y2: number) => {
  const mid = (x1 + x2) / 2;
  return `M${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2},${y2}`;
};

const toggled = (now: Set<string>, key: string) => {
  const next = new Set(now);
  if (next.has(key)) next.delete(key); else next.add(key);
  return next;
};

export function MindMap({ model, siteId, keep }: { model: TopicsModel; siteId: string; keep: (topic: Topic) => boolean }) {
  const t = useTranslations("insights.topics.map");
  const [watch, width] = useElementWidth();
  const top = topOf(model, keep);
  // The groups holding the topics worth most start open, so those topics are what the map shows first.
  const topKey = [...top].join(",");
  const startOpen = useMemo(() => new Set(model.groups.filter((group) => group.topics.some((topic) => topKey.split(",").includes(topic.id))).map((group) => group.id)), [model, topKey]);
  const [chosenOpen, setOpen] = useState<Set<string> | null>(null);
  const open = chosenOpen ?? startOpen;
  const [whole, setWhole] = useState<Set<string>>(() => new Set());
  const { hover, bind } = useHoverReadout<string>();
  const sides = layoutMind(model, open, whole, keep, top);
  const shapes = new Map<string, { topic: Topic; pages: boolean }>();
  for (const side of sides) {
    for (const subject of side.subjects) {
      shapes.set(`group:${subject.key}`, { topic: summed(`group:${subject.key}`, subject.name, subject.topics, model.sites), pages: false });
      for (const leaf of subject.leaves) {
        if ("topic" in leaf) shapes.set(leaf.topic.id, { topic: leaf.topic, pages: true });
      }
    }
  }
  const height = Math.max(sides[0].height, sides[1].height, 240);
  const middle = width / 2;
  const leafW = Math.max(160, (width - CENTRE_W - 2 * SUBJECT_W - 4 * GAP) / 2);
  const centreY = height / 2;
  const host = model.host;
  const readout = (key: string) => {
    const shape = shapes.get(key);
    return shape ? <TopicReadout model={model} topic={shape.topic} pages={shape.pages} /> : null;
  };
  return (
    <div ref={watch} className="w-full" data-map="mind">
      {width > 0 ? (
        <HoverArea hover={hover} readout={readout}>
          <div className="relative" style={{ height }}>
            <svg aria-hidden className="absolute inset-0" width={width} height={height}>
              {sides.flatMap((side, at) => {
                const left = at === 0;
                const subjectX = left ? middle - CENTRE_W / 2 - GAP - SUBJECT_W : middle + CENTRE_W / 2 + GAP;
                return side.subjects.flatMap((subject) => {
                  const y = subject.top + (subject.rows * ROW) / 2;
                  const fromCentre = curve(left ? middle - CENTRE_W / 2 : middle + CENTRE_W / 2, centreY, left ? subjectX + SUBJECT_W : subjectX, y);
                  const leaves = subject.leaves.map((leaf, row) => {
                    const leafY = leafTop(subject, row);
                    const fromX = left ? subjectX : subjectX + SUBJECT_W;
                    const toX = left ? subjectX - GAP : subjectX + SUBJECT_W + GAP;
                    return <path key={`${subject.key}-${row}`} d={curve(fromX, y, toX, leafY)} fill="none" stroke={CHART_COMPARATOR_GREY} strokeWidth={1.25} strokeDasharray={"more" in leaf ? "3 3" : undefined} />;
                  });
                  return [<path key={subject.key} d={fromCentre} fill="none" stroke={CHART_COMPARATOR_GREY} strokeWidth={1.5} />, ...leaves];
                });
              })}
            </svg>

            {/* You, in the middle. */}
            {/* You, in the middle: your pages open from it (Anthony, 6 December 2026: "always the detail"). */}
            <Link href={yourPagesHref(siteId)} className="absolute flex items-center gap-2 rounded-[8px] bg-hover px-3 py-2 hover:bg-foreground/10" style={{ left: middle - CENTRE_W / 2, top: centreY - 20, width: CENTRE_W }}>
              <SiteMark host={host} owned small />
              <span className="truncate text-[13px] font-medium text-foreground">{host}</span>
            </Link>

            {sides.map((side, at) => {
              const left = at === 0;
              const subjectX = left ? middle - CENTRE_W / 2 - GAP - SUBJECT_W : middle + CENTRE_W / 2 + GAP;
              return side.subjects.map((subject) => {
                const y = subject.top + (subject.rows * ROW) / 2;
                // The group's keywords split between the websites ranking for them, and the share of them you rank for.
                const box = shapes.get(`group:${subject.key}`)?.topic as Topic;
                const yours = box.sites[host]?.share ?? null;
                const Chevron = subject.open === left ? ChevronRight : ChevronLeft;
                const toggleWords = subject.open ? t("hideTopics", { name: subject.name }) : t("showTopics", { name: subject.name });
                const toggle = (
                  <Button variant="icon" onClick={(event) => { event.stopPropagation(); setOpen(toggled(open, subject.key)); }} aria-expanded={subject.open} aria-label={toggleWords} title={toggleWords} className="flex h-5 w-5 shrink-0 items-center justify-center p-0">
                    <Chevron className="h-3.5 w-3.5" />
                  </Button>
                );
                return (
                  <div key={subject.key}>
                    {/* The box opens and closes its topics, as signed off; its name opens the group's own page. */}
                    <div
                      onClick={() => setOpen(toggled(open, subject.key))}
                      className="absolute flex cursor-pointer flex-col gap-1.5 rounded-[8px] bg-hover px-3 py-2 text-left hover:bg-foreground/10"
                      style={{ left: subjectX, top: y - 26, width: SUBJECT_W }}
                    >
                      <span className="flex items-center gap-1.5">
                        {left ? toggle : null}
                        <Link href={groupHref(siteId, subject.key)} onClick={(event) => event.stopPropagation()} className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground hover:underline">{subject.name}</Link>
                        {left ? null : toggle}
                      </span>
                      <span className="flex items-center gap-2" {...bind(`group:${subject.key}`)}>
                        <Meter size="md" parts={partsOf(model, box)} lit={null} bind={() => bind(`group:${subject.key}`)} className="flex-1" />
                        <span className="font-mono text-[11px] text-secondary">{pct(yours)}</span>
                      </span>
                      <span className="text-[11px] text-muted">{t("topicCount", { count: subject.topics.length })}</span>
                    </div>
                    {subject.leaves.map((leaf, row) => {
                      const leafY = leafTop(subject, row);
                      const x = left ? subjectX - GAP - leafW : subjectX + SUBJECT_W + GAP;
                      if ("more" in leaf) {
                        return (
                          <Button
                            key="more"
                            variant="ghost"
                            onClick={() => setWhole((now) => new Set([...now, subject.key]))}
                            className={`absolute flex items-center rounded-[6px] px-1.5 py-0 text-[13px] font-normal text-info hover:bg-hover hover:text-info ${left ? "justify-end" : ""}`}
                            style={{ left: x, top: leafY - 11, width: leafW, height: 22 }}
                          >
                            {t("moreTopics", { count: leaf.more })}
                          </Button>
                        );
                      }
                      const topic = leaf.topic;
                      const you = topic.sites[host];
                      return (
                        <div key={topic.id}>
                          {/* A topic has no page of its own since 9 December 2026: its group's name above opens the group. */}
                          <div
                            {...bind(topic.id)}
                            className={`absolute flex items-center gap-2.5 rounded-[6px] px-1.5 ${left ? "text-right" : ""}`}
                            style={{ left: x, top: leafY - 11, width: leafW, height: 22, flexDirection: left ? "row-reverse" : "row" }}
                          >
                            <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">{topic.name}</span>
                            <Meter parts={partsOf(model, topic)} lit={null} bind={() => bind(topic.id)} className="w-12 shrink-0" />
                            <span className={`w-9 shrink-0 font-mono text-[12px] ${you?.ranked ? "text-foreground" : "text-muted"}`}>{you?.ranked ? pct(you.share) : "–"}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              });
            })}
          </div>
        </HoverArea>
      ) : null}
    </div>
  );
}
