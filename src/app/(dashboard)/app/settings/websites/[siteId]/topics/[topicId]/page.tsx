"use client";

import { useParams } from "next/navigation";
import type { Id } from "@/convex/_generated/dataModel";
import { TopicForm } from "../_components/TopicForm";

/** Key topics → a topic: its name, what it covers, and joining another to it. */
export default function TopicPage() {
  const topicId = useParams<{ topicId: string }>().topicId as Id<"keyTopics">;
  return <TopicForm key={topicId} topicId={topicId} />;
}
