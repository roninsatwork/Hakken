"use client";

import { TopicKeysView } from "../../../../_components/detail/TopicKeysView";

/** The keywords a tracked website ranks for in a topic and you don't. */
export default function TopicMissingPage() {
  return <TopicKeysView only="missing" />;
}
