"use client";

import { TopicScreen } from "../../../../_components/topic/TopicScreen";
import { TopicLinksBoard } from "../../../../_components/topic/TopicLinksBoard";

/** The links between your pages in a topic: the canvas's board "links", signed off on 6 December 2026. */
export default function TopicLinksPage() {
  return <TopicScreen board="links">{(ready) => <TopicLinksBoard ready={ready} />}</TopicScreen>;
}
