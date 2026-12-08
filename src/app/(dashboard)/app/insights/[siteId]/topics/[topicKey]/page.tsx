"use client";

import { TopicScreen } from "../../../_components/topic/TopicScreen";
import { TopicOwnBoard } from "../../../_components/topic/TopicOwnBoard";

/** A topic's own page in Topical Authority: the canvas's board "topic", signed off on 6 December 2026. */
export default function TopicPage() {
  return <TopicScreen board="topic">{(ready) => <TopicOwnBoard ready={ready} />}</TopicScreen>;
}
