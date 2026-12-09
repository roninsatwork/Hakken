"use client";

import { useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type SVGProps } from "react";
import { useRouter } from "next/navigation";
import { CHART_COMPARATOR_GREY } from "@/src/ui/components/charts/chartPalette";
import { useElementWidth } from "@/src/hooks/useElementWidth";
import { HoverArea, useHoverReadout } from "../../../sites/_components/HoverReadout";
import { pct } from "../TopicCells";
import { groupHref } from "../topicHrefs";
import type { Topic, TopicsModel } from "../topicsModel";
import { TopicReadout, partsOf } from "./TopicMapParts";
import { TOP_TOPICS } from "./MindMap";

/**
 * Way 2 of the topic map, the bubble map (the Topics canvas's `MoleculeMap`, signed off on 6 December 2026): each topic a
 * ball sized by its searches or keywords, its ring split between the websites ranking for its keywords, lines joining
 * topics whose keywords rank with the same pages. Balls of a group pull together. A ball can be dragged, or clicked to
 * open its topic's group (a topic has no page of its own since 9 December 2026). Drawn in real pixels at the
 * measured width, so it never stretches.
 */

export type BubbleSize = "volume" | "searches";

type Ball = { id: string; x: number; y: number; vx: number; vy: number; r: number; subject: number; fixed?: boolean };
type Link = { a: number; b: number; shared: number; across?: boolean };

export const MAP_H = 720;
const LABELLED = 30;
/**
 * The topics drawn as balls: the most searched, or with the most keywords. The table lists every one. 15, as the mind
 * map starts with (Anthony, 9 December 2026: 188 topics was too many to read); it drew 60 before.
 */
export const DRAWN = TOP_TOPICS;

/** A repeatable random number, so the map is drawn the same each time it opens. */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function settle(balls: Ball[], links: Link[], centres: { x: number; y: number }[], width: number, ticks: number, heat = 1) {
  for (let tick = 0; tick < ticks; tick++) {
    const alpha = heat * (1 - tick / ticks) + 0.02;
    for (const ball of balls) {
      if (ball.fixed) continue;
      const centre = centres[ball.subject];
      if (!centre) continue;
      ball.vx += (centre.x - ball.x) * 0.03 * alpha;
      ball.vy += (centre.y - ball.y) * 0.03 * alpha;
    }
    for (const link of links) {
      const a = balls[link.a];
      const b = balls[link.b];
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distance = Math.hypot(dx, dy) || 1;
      const want = a.r + b.r + 28;
      // Topics of one group sharing pages pull together; across groups only a little, so each group stays together.
      const pull = ((distance - want) / distance) * (link.across ? 0.004 : 0.03) * alpha * Math.min(1, link.shared / 3);
      if (!a.fixed) { a.vx += dx * pull; a.vy += dy * pull; }
      if (!b.fixed) { b.vx -= dx * pull; b.vy -= dy * pull; }
    }
    for (let i = 0; i < balls.length; i++) {
      for (let j = i + 1; j < balls.length; j++) {
        const a = balls[i];
        const b = balls[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distance = Math.hypot(dx, dy) || 0.01;
        const room = a.r + b.r + 10;
        if (distance < room) {
          const push = ((room - distance) / distance) * 0.5;
          if (!a.fixed) { a.x -= dx * push * 0.5; a.y -= dy * push * 0.5; }
          if (!b.fixed) { b.x += dx * push * 0.5; b.y += dy * push * 0.5; }
        } else if (distance < 160) {
          const push = (60 / (distance * distance)) * alpha;
          if (!a.fixed) { a.vx -= dx * push; a.vy -= dy * push; }
          if (!b.fixed) { b.vx += dx * push; b.vy += dy * push; }
        }
      }
    }
    for (const ball of balls) {
      if (ball.fixed) { ball.vx = 0; ball.vy = 0; continue; }
      ball.vx *= 0.55;
      ball.vy *= 0.55;
      ball.x = Math.min(width - ball.r - 4, Math.max(ball.r + 4, ball.x + ball.vx));
      ball.y = Math.min(MAP_H - ball.r - 18, Math.max(ball.r + 4, ball.y + ball.vy));
    }
  }
}

/** An arc of a ring, from one share of the way round to another, starting at the top. */
function arc(cx: number, cy: number, r: number, from: number, to: number) {
  const start = from * Math.PI * 2 - Math.PI / 2;
  const end = to * Math.PI * 2 - Math.PI / 2;
  const large = to - from > 0.5 ? 1 : 0;
  return `M${cx + r * Math.cos(start)},${cy + r * Math.sin(start)} A${r},${r} 0 ${large} 1 ${cx + r * Math.cos(end)},${cy + r * Math.sin(end)}`;
}

/** Where the balls settle for a width, a size and the topics shown: worked out afresh only when one of them changes. */
function place(model: TopicsModel, shown: Topic[], size: BubbleSize, width: number) {
  const subjects = model.groups.map((group) => group.id);
  const names = model.groups.map((group) => group.name);
  const centres = subjects.map((_, at) => {
    const turn = (at / subjects.length) * Math.PI * 2 - Math.PI / 2;
    return { x: width / 2 + Math.cos(turn) * width * 0.36, y: MAP_H / 2 + Math.sin(turn) * MAP_H * 0.34 };
  });
  const most = Math.max(...shown.map((topic) => topic[size]), 1);
  const random = seeded(7);
  const balls: Ball[] = shown.map((topic) => {
    const subject = Math.max(0, subjects.indexOf(topic.groupKey));
    const centre = centres[subject] ?? { x: width / 2, y: MAP_H / 2 };
    return {
      id: topic.id,
      subject,
      r: 8 + 30 * Math.pow(topic[size] / most, 0.35),
      x: centre.x + (random() - 0.5) * 120,
      y: centre.y + (random() - 0.5) * 120,
      vx: 0,
      vy: 0,
    };
  });
  const at = new Map(shown.map((topic, index) => [topic.id, index]));
  const links: Link[] = model.links
    .map((link) => {
      const a = model.topics[link.a];
      const b = model.topics[link.b];
      return { a: at.get(a?.id ?? "") ?? -1, b: at.get(b?.id ?? "") ?? -1, shared: link.shared, across: a?.groupKey !== b?.groupKey };
    })
    .filter((link) => link.a >= 0 && link.b >= 0);
  settle(balls, links, centres, width, 420);
  return { balls, links, centres, subjects, names };
}

export function BubbleMap({ model, siteId, keep, size }: { model: TopicsModel; siteId: string; keep: (topic: Topic) => boolean; size: BubbleSize }) {
  const router = useRouter();
  const [watch, width] = useElementWidth();
  const { hover, bind } = useHoverReadout<string>();
  const [, redraw] = useState(0);
  // Whether a ball is being dragged, so the hover steps aside: the drag's own figures are kept in `drag`, read only by the handlers.
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ id: string; moved: boolean; dx: number; dy: number } | null>(null);
  const byId = useMemo(() => new Map(model.topics.map((topic) => [topic.id, topic])), [model]);
  const shown = model.topics.filter(keep).sort((a, b) => b[size] - a[size]).slice(0, DRAWN);
  const shownKey = shown.map((topic) => topic.id).join(",");
  const placed = useMemo(
    () => (width === 0 ? null : place(model, shownKey.split(",").map((id) => byId.get(id)).filter((topic): topic is Topic => !!topic), size, width)),
    [model, byId, shownKey, size, width],
  );
  // Names go on the biggest balls first, each only where it has room: clear of the names already placed and of the balls.
  const labelled = new Set<string>();
  if (placed) {
    const boxes: { x1: number; x2: number; y1: number; y2: number }[] = [];
    for (const ball of [...placed.balls].sort((a, b) => b.r - a.r)) {
      if (labelled.size >= LABELLED) break;
      const name = byId.get(ball.id)?.name ?? "";
      const half = Math.min(26, name.length) * 3.3;
      const box = { x1: ball.x - half, x2: ball.x + half, y1: ball.y + ball.r + 2, y2: ball.y + ball.r + 17 };
      const clash = boxes.some((other) => box.x1 < other.x2 && box.x2 > other.x1 && box.y1 < other.y2 && box.y2 > other.y1)
        || placed.balls.some((other) => other !== ball && other.x + other.r > box.x1 && other.x - other.r < box.x2 && other.y + other.r > box.y1 && other.y - other.r < box.y2);
      if (clash) continue;
      boxes.push(box);
      labelled.add(ball.id);
    }
  }

  // A topic opens its group's page: it has no page of its own since 9 December 2026.
  const open = (id: string) => {
    const topic = model.topics.find((each) => each.id === id);
    if (topic) router.push(groupHref(siteId, topic.groupKey));
  };
  const pointAt = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const onDown = (id: string) => (event: PointerEvent<SVGGElement>) => {
    if (!placed) return;
    const ball = placed.balls.find((entry) => entry.id === id);
    const svg = event.currentTarget.ownerSVGElement;
    if (!ball || !svg) return;
    const box = svg.getBoundingClientRect();
    drag.current = { id, moved: false, dx: event.clientX - box.left - ball.x, dy: event.clientY - box.top - ball.y };
    svg.setPointerCapture?.(event.pointerId);
  };
  const onMove = (event: PointerEvent<SVGSVGElement>) => {
    if (!drag.current || !placed) return;
    const ball = placed.balls.find((entry) => entry.id === drag.current?.id);
    if (!ball) return;
    const point = pointAt(event);
    ball.x = point.x - drag.current.dx;
    ball.y = point.y - drag.current.dy;
    ball.fixed = true;
    if (!drag.current.moved) setDragging(true);
    drag.current.moved = true;
    settle(placed.balls, placed.links, placed.centres, width, 4, 0.25);
    redraw((n) => n + 1);
  };
  const onUp = () => {
    if (!drag.current || !placed) return;
    const ball = placed.balls.find((entry) => entry.id === drag.current?.id);
    const { id, moved } = drag.current;
    drag.current = null;
    setDragging(false);
    if (ball) ball.fixed = false;
    // A click that didn't drag opens the topic.
    if (!moved) open(id);
  };
  const onKey = (id: string) => (event: KeyboardEvent<SVGGElement>) => {
    if (event.key === "Enter") open(id);
  };
  const toGroup = (key: string) => (event: MouseEvent<Element>) => {
    event.preventDefault();
    router.push(groupHref(siteId, key));
  };

  return (
    <div ref={watch} className="w-full" data-map="bubble">
      {placed ? (
        <HoverArea hover={dragging ? null : hover} readout={(id) => { const topic = byId.get(id); return topic ? <TopicReadout model={model} topic={topic} /> : null; }}>
          <svg width={width} height={MAP_H} className="block touch-none select-none" onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={onUp}>
            {/* Each group's name, over its balls, opening the group's own page as its row in Every group does. */}
            {placed.subjects.map((key, at) => {
              const own = placed.balls.filter((ball) => ball.subject === at);
              if (own.length === 0) return null;
              const x = own.reduce((sum, ball) => sum + ball.x, 0) / own.length;
              const top = Math.min(...own.map((ball) => ball.y - ball.r));
              return (
                <a key={key} href={groupHref(siteId, key)} onClick={toGroup(key)}>
                  <text x={x} y={Math.max(14, top - 12)} textAnchor="middle" className="fill-secondary font-sans text-[12px] font-medium uppercase tracking-[0.08em]">{placed.names[at]}</text>
                </a>
              );
            })}
            {placed.links.map((link) => {
              const a = placed.balls[link.a];
              const b = placed.balls[link.b];
              return <line key={`${link.a}-${link.b}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={CHART_COMPARATOR_GREY} strokeWidth={link.shared > 5 ? 1.75 : 1} />;
            })}
            {placed.balls.map((ball) => {
              const topic = byId.get(ball.id) as Topic;
              /** How thick the ring is: thick enough on a small ball to read its colours. */
              const ring = Math.max(4, ball.r * 0.38);
              const shares = partsOf(model, topic);
              let from = 0;
              const parts = shares.map(({ key: host, share }) => {
                const path = share > 0.002 ? <path key={host} d={arc(ball.x, ball.y, ball.r - ring / 2, from, Math.min(0.9999, from + share))} fill="none" stroke={model.colour[host]} strokeWidth={ring} /> : null;
                from += share;
                return path;
              });
              const you = topic.sites[model.host];
              const lit = hover?.key === ball.id;
              return (
                <g
                  key={ball.id}
                  role="link"
                  tabIndex={0}
                  aria-label={topic.name}
                  className="cursor-pointer"
                  onPointerDown={onDown(ball.id)}
                  onKeyDown={onKey(ball.id)}
                  {...(bind(ball.id) as unknown as SVGProps<SVGGElement>)}
                >
                  <circle cx={ball.x} cy={ball.y} r={ball.r} fill="var(--color-hover)" stroke={lit ? "var(--color-foreground)" : "none"} strokeWidth={1.5} />
                  {shares.every((part) => part.share === 0) ? <circle cx={ball.x} cy={ball.y} r={ball.r - 1} fill="none" stroke={CHART_COMPARATOR_GREY} strokeDasharray="3 3" /> : parts}
                  {ball.r > 15 ? <text x={ball.x} y={ball.y + 4} textAnchor="middle" className={`font-mono text-[11px] ${you?.ranked ? "fill-foreground" : "fill-muted"}`}>{you?.ranked ? pct(you.share) : "–"}</text> : null}
                  {labelled.has(ball.id) ? (
                    <text x={ball.x} y={ball.y + ball.r + 13} textAnchor="middle" className="pointer-events-none fill-foreground font-sans text-[12px]">
                      {topic.name.length > 26 ? `${topic.name.slice(0, 25)}…` : topic.name}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </svg>
        </HoverArea>
      ) : null}
    </div>
  );
}
