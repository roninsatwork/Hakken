/**
 * What a Reading room story's page and a Helpful content article's hand their eye (`news/[itemId]/page.tsx`,
 * `helpful-content/[articleId]/page.tsx`), built in one place for the pages and their tests (advice-in-ask-hakken-2026-12-12.md,
 * question 5). The story as the page shows it: what it is, its title, where it's from and when, and a Google update's
 * rollout. Never its summary or its words: a press writes what the story means from the story itself, read on the server.
 */

type Row = Record<string, unknown>;

/** A News story as the page reads it (`news.getNewsItem`). */
export type StoryForEye = {
  kind: string;
  title: string;
  sourceName: string;
  publishedAt: number;
  update: { startedOn: string; finishedOn: string | null; expectedDays: number; comingIn: string | null } | null;
};

/** A Helpful content article as the page reads it (`libraryArticles.getForReader`). */
export type ArticleForEye = { title: string; publication: string; author: string | null; publishedOn: string | null; addedAt: number; words: number; topic: string | null };

const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);

export function storyEyeData(item: StoryForEye): Row {
  const update = item.update;
  return {
    story: {
      name: item.title,
      kind: item.kind,
      from: item.sourceName,
      published: dayOf(item.publishedAt),
      ...(update ? {
        rollout: update.comingIn !== null
          ? { announced: true, ...(update.comingIn ? { comingIn: update.comingIn } : {}) }
          : { started: update.startedOn, ...(update.finishedOn ? { finished: update.finishedOn } : {}), mayTakeDays: update.expectedDays },
      } : {}),
    },
  };
}

export function articleEyeData(article: ArticleForEye): Row {
  return {
    article: {
      name: article.title,
      publication: article.publication,
      ...(article.author ? { author: article.author } : {}),
      ...(article.publishedOn ? { published: article.publishedOn } : {}),
      added: dayOf(article.addedAt),
      words: article.words,
      ...(article.topic ? { topic: article.topic } : {}),
    },
  };
}
