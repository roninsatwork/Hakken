"use client";

import { TopicScreen } from "../../../../_components/topic/TopicScreen";
import { TopicQuestionsBoard } from "../../../../_components/topic/TopicQuestionsBoard";

/** Google's questions on a topic: the canvas's board "questions", signed off on 6 December 2026. */
export default function TopicQuestionsPage() {
  return <TopicScreen board="questions">{(ready) => <TopicQuestionsBoard ready={ready} />}</TopicScreen>;
}
