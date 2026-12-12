import { v } from "convex/values";

import { internalQuery, type QueryCtx } from "./_generated/server";
import { getActiveCompanyId } from "./authz";
import type { Doc } from "./_generated/dataModel";
import { readerFields } from "./contentTranslation";
import { renderEmail, type EmailContent } from "./emailLayoutService";
import { readerItem } from "./news";
import { readerRow as helpfulReaderRow } from "./libraryArticles";
import type { OutboxMessageType } from "./outboxSchema";
import { resolvePlatformName } from "./settingsService";
import { emailWording } from "./utils/emailWording";
import { emailPictureValidator, type EmailPicture } from "./utils/emailPictures";
import { buildTaskAlertEmail } from "./taskAlertEmail";
import { buildTaskReportEmail } from "./taskReportEmail";
import { suppressionOf } from "./emailSuppressions";
import { isTurnedOff, readerPreferencesOf } from "./readerPreferences";
import { isChoosable, type Communication } from "./utils/communications";

/**
 * Each message type's template (docs/plans/active/knowledge-news-and-digest-
 * plan.md, "Templates by type"): what turns a row's payload into an email in
 * the reader's language, through the shared shell (`renderEmail`, which takes
 * content, never markup, and the email design system's look). The Sender
 * picks the template by the row's type; every later email type is one more
 * entry here. All of them are sent from one address (`outboxFromAddress`).
 */

/** `pictures`: what the Email Sender draws and attaches inline, by content id (`utils/emailPictures.ts`). */
export type OutboxEmail = { subject: string; html: string; text: string; headers: Record<string, string>; pictures: EmailPicture[] };

type Brand = { platformName: string; appUrl: string };
type Template = (ctx: QueryCtx, row: Doc<"outboxMessages">, brand: Brand) => Promise<
  | { subject: string; content: EmailContent; headers?: Record<string, string>; pictures?: EmailPicture[] }
  | { written: { subject: string; html: string; text: string } }
  | { skip: string }
>;

/**
 * Where a mail client's one-click unsubscribe goes (RFC 8058): the platform's
 * own HTTP route (`emailHttp.ts`), which takes a POST and nothing else.
 */
function oneClickUnsubscribeUrl(token: string, communication: Communication): string | null {
  const site = process.env.CONVEX_SITE_URL?.trim().replace(/\/+$/, "");
  return site ? `${site}/api/email/unsubscribe?token=${token}&kind=${communication}` : null;
}

/**
 * The way to stop one type of email, as every email a person can opt out of
 * carries it (Anthony, 2026-10-07): the page its link opens, and the
 * `List-Unsubscribe` headers Gmail and Yahoo require of bulk senders.
 */
function unsubscribeOf(brand: Brand, token: string, communication: Communication) {
  const url = `${brand.appUrl}/unsubscribe?token=${token}&kind=${communication}`;
  const oneClick = oneClickUnsubscribeUrl(token, communication);
  const headers: Record<string, string> = oneClick
    ? { "List-Unsubscribe": `<${oneClick}>, <${url}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }
    : { "List-Unsubscribe": `<${url}>` };
  return { url, headers };
}

/** Where links in an email lead: the app as its readers open it. */
export function appUrl(): string {
  return (process.env.SITE_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "");
}

function payloadOf(row: Doc<"outboxMessages">): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(row.payloadJson);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

/**
 * The week's issue: its opening in the reader's language, then each News item
 * it carries as a card, then the Helpful content added that week under its
 * own heading (insights-helpful-content-plan.md, IH19), and the way to stop — a link in the email and the
 * `List-Unsubscribe` headers Gmail and Yahoo require of bulk senders. Never
 * sent to a reader who turned it off, and never without a way to stop.
 */
const weeklyNewsDigest: Template = async (ctx, row, brand) => {
  if (!row.userId) return { skip: "The Weekly News Digest goes only to users." };
  const preferences = await readerPreferencesOf(ctx, row.userId);
  if (!preferences.unsubscribeToken) return { skip: "It has no way to unsubscribe yet, so it is not sent." };
  const { url: unsubscribeUrl, headers } = unsubscribeOf(brand, preferences.unsubscribeToken, "WEEKLY_NEWS_DIGEST");
  const issueId = typeof payloadOf(row).issueId === "string" ? ctx.db.normalizeId("weeklyDigestIssues", payloadOf(row).issueId as string) : null;
  const issue = issueId ? await ctx.db.get(issueId) : null;
  if (!issue) return { skip: "Its week's issue no longer exists." };
  const wording = emailWording(row.language);
  const words = wording.weeklyNewsDigest;
  const { intro } = await readerFields(ctx, "weeklyDigestIssues", issue._id, { intro: issue.introEn }, row.language);
  const items = [];
  for (const itemId of issue.itemIds) {
    const item = await ctx.db.get(itemId);
    if (item) items.push(await readerItem(ctx, item, row.language));
  }
  // Helpful content added that week (IH19): Hakken's summary in the reader's language and the original — never the article's words.
  const helpful = [];
  for (const articleId of issue.helpfulIds ?? []) {
    const article = await ctx.db.get(articleId);
    if (article?.shown) helpful.push(await helpfulReaderRow(ctx, article, row.language));
  }
  const newsUrl = `${brand.appUrl}/app/news`;
  const date = (at: number) => new Date(at).toLocaleDateString(wording.dateLocale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return {
    subject: words.subject({ platformName: brand.platformName }),
    // As drawn (board MailWeeklyNews): the week's count big, what it is, the week's opening, then each item.
    content: {
      kind: words.kind,
      ...(items.length > 0 ? { figure: String(items.length), verdict: words.worthKnowing({ count: items.length }) } : { verdict: words.verdict }),
      lede: intro.trim() || words.plainWords,
      cards: items.map((item) => ({
        title: item.title,
        // Its summary only: what a story means is written for a reader's own website when they press the eye on its page.
        body: item.summary,
        meta: `${item.sourceName} · ${date(item.publishedAt)}`,
        link: { label: words.readOriginal, url: item.url },
      })),
      sections: [{
        heading: words.helpfulHeading,
        cards: helpful.map((article) => ({
          title: article.title,
          body: article.summary,
          meta: article.publication,
          link: { label: words.readOriginal, url: article.url },
        })),
      }],
      // The week's News, and every item of it, beside the button (the email shows the first eight).
      actions: [
        { label: words.openNews, url: newsUrl, emphasis: "primary" },
        { label: words.seeAll({ count: items.length, platformName: brand.platformName }), url: newsUrl, emphasis: "secondary" },
      ],
      footer: {
        lines: [words.whyYouGetIt({ platformName: brand.platformName })],
        links: [{ label: words.unsubscribe, url: unsubscribeUrl }],
      },
    },
    headers,
  };
};

/**
 * To a super admin: collecting stopped for something only a person can fix
 * (docs/plans/active/finish-off-plan.md, item 13) — the reason in the
 * Collector's own words, and the way to the pipeline.
 */
const collectionNeedsYou: Template = async (_ctx, row, brand) => {
  const reason = typeof payloadOf(row).reason === "string" ? (payloadOf(row).reason as string) : "";
  if (!reason) return { skip: "It says nothing of why collecting stopped." };
  const words = emailWording(row.language).collectionNeedsYou;
  const pipelineUrl = `${brand.appUrl}/admin/websites/collection`;
  return {
    subject: words.subject({ platformName: brand.platformName }),
    content: {
      kind: words.kind,
      verdict: words.verdict({ platformName: brand.platformName }),
      lede: words.lede,
      paragraphs: [reason],
      actions: [{ label: words.open, url: pipelineUrl, emphasis: "primary" }],
      footer: { lines: [words.whyYouGetIt({ platformName: brand.platformName })] },
    },
  };
};

/**
 * A Hakken task's alert, to the person who set it up: built in
 * `taskAlertEmail.ts`. Not sent if the task was deleted between the check
 * and the send.
 */
const taskAlert: Template = async (ctx, row, brand) => {
  const payload = payloadOf(row);
  const taskId = typeof payload.taskId === "string" ? ctx.db.normalizeId("hakkenTasks", payload.taskId) : null;
  const task = taskId ? await ctx.db.get(taskId) : null;
  if (!task || task.state === "DELETED") return { skip: "The task was deleted before its alert was sent." };
  const owner = await ctx.db.get(task.userId);
  if (!owner || getActiveCompanyId(owner) !== task.companyId || row.userId !== task.userId || row.email !== owner.email) {
    return { skip: "The task's owner no longer has access to this company." };
  }
  return buildTaskAlertEmail({ language: row.language, brand, task, payload });
};

/**
 * A Hakken report, to the person who set it up: built in `taskReportEmail.ts`
 * from the figures read when it was sent. Not sent if the task was deleted
 * between the send and now.
 */
const taskReport: Template = async (ctx, row, brand) => {
  const payload = payloadOf(row);
  const taskId = typeof payload.taskId === "string" ? ctx.db.normalizeId("hakkenTasks", payload.taskId) : null;
  const task = taskId ? await ctx.db.get(taskId) : null;
  if (!task || task.state === "DELETED") return { skip: "The task was deleted before its report was sent." };
  const owner = await ctx.db.get(task.userId);
  if (!owner || getActiveCompanyId(owner) !== task.companyId || row.userId !== task.userId || row.email !== owner.email) {
    return { skip: "The task's owner no longer has access to this company." };
  }
  return buildTaskReportEmail({ language: row.language, brand, payload });
};

/**
 * An email written when it was queued — a system health alert, an
 * automation's email, an agent's — sent as it was written
 * (outbox-and-preferences-plan.md, A3).
 */
function writtenEmail(row: Doc<"outboxMessages">): { written: { subject: string; html: string; text: string } } | { skip: string } {
  const written = payloadOf(row).written as { subject?: unknown; html?: unknown; text?: unknown } | undefined;
  if (!written || typeof written.subject !== "string" || typeof written.html !== "string" || typeof written.text !== "string") {
    return { skip: "It holds no email to send." };
  }
  return { written: { subject: written.subject, html: written.html, text: written.text } };
}

const written: Template = async (_ctx, row) => writtenEmail(row);

const TEMPLATES: Record<OutboxMessageType, Template> = {
  WEEKLY_NEWS_DIGEST: weeklyNewsDigest,
  COLLECTION_NEEDS_YOU: collectionNeedsYou,
  TASK_ALERT: taskAlert,
  TASK_REPORT: taskReport,
  SYSTEM_HEALTH: written,
  AUTOMATION_EMAIL: written,
  AGENT_EMAIL: written,
};

/**
 * A row as its reader will get it, or why it should not be sent: the reader
 * is no longer a user, turned this type of email off on their profile, or
 * what it is about is gone. Shown as a preview on Admin → Content → Outbox too.
 */
export async function renderOutboxRow(ctx: QueryCtx, row: Doc<"outboxMessages">): Promise<{ email: OutboxEmail } | { skip: string }> {
  const user = row.userId ? await ctx.db.get(row.userId) : null;
  if (row.userId && !user) return { skip: "The reader is no longer a user." };
  const preferences = row.userId ? await readerPreferencesOf(ctx, row.userId) : null;
  if (preferences && isTurnedOff(preferences, row.communication)) return { skip: "Turned off on their profile." };
  const suppressed = await suppressionOf(ctx, row.email);
  if (suppressed) {
    return { skip: suppressed === "BOUNCED" ? "This address bounced, so nothing more is sent to it." : "This reader marked an email as spam, so nothing more is sent to them." };
  }
  const settings = await ctx.db.query("systemSettings").first();
  const brand = { platformName: resolvePlatformName(settings?.platformName), appUrl: appUrl() };
  const made = await TEMPLATES[row.messageType](ctx, row, brand);
  if ("skip" in made) return made;
  if ("written" in made) return { email: { ...made.written, headers: {}, pictures: [] } };
  // Every email a person can opt out of carries its own way to stop (the digest writes its own).
  let content = made.content;
  let headers = made.headers ?? {};
  if (preferences && isChoosable(row.communication) && row.communication !== "WEEKLY_NEWS_DIGEST") {
    if (!preferences.taskUnsubscribeToken) return { skip: "It has no way to unsubscribe yet, so it is not sent." };
    const stop = unsubscribeOf(brand, preferences.taskUnsubscribeToken, row.communication);
    content = { ...content, footer: { ...(content.footer ?? {}), links: [...(content.footer?.links ?? []), { label: emailWording(row.language).stopTheseEmails, url: stop.url }] } };
    headers = { ...headers, ...stop.headers };
  }
  const { html, text } = renderEmail(content, { platformName: brand.platformName });
  return { email: { subject: made.subject, html, text, headers, pictures: made.pictures ?? [] } };
}

export const renderOutboxMessage = internalQuery({
  args: { messageId: v.id("outboxMessages") },
  returns: v.union(
    v.object({
      email: v.object({ subject: v.string(), html: v.string(), text: v.string(), headers: v.record(v.string(), v.string()), pictures: v.array(emailPictureValidator) }),
    }),
    v.object({ skip: v.string() }),
  ),
  handler: async (ctx, args) => {
    const row = await ctx.db.get(args.messageId);
    if (!row) return { skip: "The email is no longer in the outbox." };
    return await renderOutboxRow(ctx, row);
  },
});
