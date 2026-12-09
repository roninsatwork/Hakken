"use client";

import { TopicScreen } from "../../../../_components/topic/TopicScreen";
import { TopicSubtopicsBoard } from "../../../../_components/topic/TopicSubtopicsBoard";

/** Who covers each subtopic of a topic, opened from Subtopics on page one on the topic's own page (9 December 2026). */
export default function TopicSubtopicsPage() {
  return <TopicScreen board="subtopics">{(ready) => <TopicSubtopicsBoard ready={ready} />}</TopicScreen>;
}
