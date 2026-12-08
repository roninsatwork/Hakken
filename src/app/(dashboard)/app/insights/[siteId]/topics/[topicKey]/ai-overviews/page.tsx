"use client";

import { TopicScreen } from "../../../../_components/topic/TopicScreen";
import { TopicAiBoard } from "../../../../_components/topic/TopicAiBoard";

/** Google's AI Overviews on a topic's keywords: the canvas's board "ai", signed off on 6 December 2026. */
export default function TopicAiOverviewsPage() {
  return <TopicScreen board="ai">{(ready) => <TopicAiBoard ready={ready} />}</TopicScreen>;
}
