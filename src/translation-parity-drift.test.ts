import fs from 'fs';
import path from 'path';
import { describe, expect, test } from 'vitest';
import { repoRoot } from './test/driftUtils';

/**
 * An Italian value identical to its English one is untranslated until it says
 * otherwise.
 *
 * Key parity is already checked — every key present in one catalogue is present
 * in the other. That is a weaker property than it sounds, because copying the
 * English string into the Italian file satisfies it perfectly. On 2026-08-26
 * 120 sentence-shaped values were byte-identical across the two catalogues,
 * almost all of them plain English under `admin.*` and `ai.*`: a whole
 * Italian-speaking administrator's experience of the rules screen, the
 * knowledge screen, the activity log and the cost dashboard was English, and
 * nothing anywhere reported it.
 *
 * 94 were translated the same day. What remains is listed below with a reason
 * each, because a value being identical is sometimes correct and there is no
 * way to tell the two apart by looking.
 *
 * Only sentence-shaped values are read — eight characters or more, containing a
 * space. A single word matching across languages is ordinary ("Email", "OK",
 * "Widget") and reading those would bury the signal in noise.
 */
describe('the Italian catalogue is translated, not copied', () => {
  /**
   * Values that are the same in both languages on purpose. Untranslated prose
   * must not grow; a new product name needs an explicit reason here.
   *
   * Four kinds, and each is a reason a translator would give:
   *   - a product or brand name, which does not translate;
   *   - a font or currency name, which is written the same way;
   *   - a code sample, which would stop working if translated;
   *   - a pattern made only of placeholders and punctuation, with no word in it
   *     to translate.
   */
  const IDENTICAL_ON_PURPOSE: ReadonlyMap<string, string> = new Map([
  ['ui.change.up', 'Only an arrow and a figure under a box\'s number, "▲ 12%", the same in both languages (docs/design-system/components/Figure)'],
  ['ui.change.down', 'Only an arrow and a figure under a box\'s number, "▼ 12%", the same in both languages (docs/design-system/components/Figure)'],
  ['googleAnalytics.filters.devices.smart tv', 'Italian says it the same way (Smart TV), as it does Desktop and Tablet beside it: a device on a page\'s own screen'],
  ['googleAnalytics.conversionExplorer.compared', 'Only a line\'s name and its dates, joined as both languages join them: "Organic Search, October"'],
  ['sites.googleUpdates.figure', 'Only a figure\'s name and its dates, joined as both languages join them: "clicks, 10 to 24 November"'],
  ['usage.kinds.brandRadar', 'Product name (Brand radar): a kind of work in Usage, priced on its own since 26 November 2026'],
  ['ui.hakkenSees.measures.pageRank', 'SEO term Italian tools keep in English (page rank): the Backlinks pages, visibility-seo-terms-2026-11-30.md rule 4'],
  ['sites.local.profile.figures.localPack', 'SEO term Italian tools keep in English (Local pack): Local, visibility-seo-terms-2026-11-30.md and local-redo-plan-2026-12-01.md'],
  ['sites.local.profile.measures.inPack', 'SEO term Italian tools keep in English (Local pack): Local, visibility-seo-terms-2026-11-30.md and local-redo-plan-2026-12-01.md'],
  ['sites.local.profile.columns.pack', 'SEO term Italian tools keep in English (Local pack): Local, visibility-seo-terms-2026-11-30.md and local-redo-plan-2026-12-01.md'],
  ['sites.local.offices.columns.mapBox', 'SEO term Italian tools keep in English (Local pack): Local, visibility-seo-terms-2026-11-30.md and local-redo-plan-2026-12-01.md'],
  ['sites.local.offices.columns.inTop3', 'SEO term Italian tools keep in English (Local pack): Local, visibility-seo-terms-2026-11-30.md and local-redo-plan-2026-12-01.md'],
  ['sites.local.maps.measures.inPack', 'SEO term Italian tools keep in English (Local pack): Local, visibility-seo-terms-2026-11-30.md and local-redo-plan-2026-12-01.md'],
  ['sites.local.maps.packFilter', 'SEO term Italian tools keep in English (Local pack): Local, visibility-seo-terms-2026-11-30.md and local-redo-plan-2026-12-01.md'],
  ['sites.local.maps.columns.pack', 'SEO term Italian tools keep in English (Local pack): Local, visibility-seo-terms-2026-11-30.md and local-redo-plan-2026-12-01.md'],
  ['sites.local.market.columns.pack', 'SEO term Italian tools keep in English (Local pack): Local, visibility-seo-terms-2026-11-30.md and local-redo-plan-2026-12-01.md'],
  ['sites.businessRecord.figures.localPack', 'SEO term Italian tools keep in English (Local pack): Local, visibility-seo-terms-2026-11-30.md and local-redo-plan-2026-12-01.md'],
  ['sites.businessRecord.yearMeasures.inPack', 'SEO term Italian tools keep in English (Local pack): Local, visibility-seo-terms-2026-11-30.md and local-redo-plan-2026-12-01.md'],
  ['sites.domainRecord.figures.rank', 'SEO term Italian tools keep in English (Domain rank): the Backlinks pages, visibility-seo-terms-2026-11-30.md rule 4'],
  ['sites.rivalRecord.figures.rank', 'SEO term Italian tools keep in English (Domain rank): a competitor\'s own page, competitor-comparison-plan-2026-12-01.md'],
  ['sites.sideBySide.measures.domainRank', 'SEO term Italian tools keep in English (Domain rank): Competitor comparison\'s chart, competitor-comparison-plan-2026-12-01.md'],
  ['sites.domainRecord.place.rank', 'SEO term Italian tools keep in English (Domain rank): the Backlinks pages, visibility-seo-terms-2026-11-30.md rule 4'],
  ['sites.backlinksDomains.columns.rank', 'SEO term Italian tools keep in English (Domain rank): the Backlinks pages, visibility-seo-terms-2026-11-30.md rule 4'],
  ['sites.backlinksDomains.measures.domainRank', 'SEO term Italian tools keep in English (Domain rank): the Backlinks pages, visibility-seo-terms-2026-11-30.md rule 4'],
  ['insights.reports.leaderboards.domainRank', 'SEO term Italian tools keep in English (Domain rank): the SEO Report\'s leaderboards, insights-seo-report-plan-2026-12-07.md'],
  ['insights.reports.leaderboards.domainRankWords', 'SEO term Italian tools keep in English (Domain rank): the SEO Report\'s leaderboards, insights-seo-report-plan-2026-12-07.md'],
  ['sites.backlinksBroken.columns.anchor', 'SEO term Italian tools keep in English (Anchor text): the Backlinks pages, visibility-seo-terms-2026-11-30.md rule 4'],
  ['sites.backlinkRecord.facts.anchor', 'SEO term Italian tools keep in English (Anchor text): the Backlinks pages, visibility-seo-terms-2026-11-30.md rule 4'],
  ['sites.backlinkRecord.facts.pageRank', 'SEO term Italian tools keep in English (Page rank): the Backlinks pages, visibility-seo-terms-2026-11-30.md rule 4'],
  ['generativeSearch.menu.groups.brandRadar', 'Product name (Brand radar): a group in Generative Search\'s menu (brand-radar-generative-search-plan-2026-11-26.md)'],
  ['generativeSearch.brandRadar.overview.title', 'Product name (Brand radar): the Overview\'s title'],
  ['generativeSearch.brandRadar.question.back', 'Product name (Brand radar): the way back from a question\'s page'],
  ['generativeSearch.brandRadar.gaps.columns.box', 'Google\'s own name (AI Overview): a column on AI Overview gaps'],
  ['insights.topics.topic.parts.ai', 'Google\'s own name (AI Overviews): a part of topical authority on a topic\'s page'],
  ['insights.topics.topic.ai.series', 'Google\'s own name (AI Overviews): the AI Overviews chart\'s bars on a topic\'s page'],
  ['insights.reports.leaderboards.aiOverviewWords', 'Google\'s own name (AI Overview): a leaderboard on the SEO Report'],
  ['insights.reports.performance.searchConsole', 'Product name (Search Console): a line on the SEO Report\'s Performance chart'],
  ['insights.reports.performance.analytics', 'Product name (Google Analytics): a line on the SEO Report\'s Performance chart'],
  ['insights.pages.chart.line', 'placeholders and a separator only: no words to translate (a line on Insights → Pages\' chart)'],
  ['generativeSearch.brandRadar.question.figures.kindCount', 'Placeholders only: a count and a kind of website, each in the reader\'s language'],
  ['dashboard.sections.searchConsole', 'Product name (Search Console): a section heading on the client Dashboard'],
  ['dashboard.sections.googleAnalytics', 'Product name (Google Analytics): a section heading on the client Dashboard'],
  ['dashboard.sections.clarity', 'Product name (Microsoft Clarity): a section heading on the client Dashboard'],
  ['usage.sections.searchConsole', 'Product name (Search Console): a section in Usage\'s menu (usage-for-clients-plan-2026-11-23.md)'],
  ['usage.sections.bingWebmaster', 'Product name (Bing Webmaster): a section in Usage\'s menu (usage-for-clients-plan-2026-11-23.md)'],
  ['usage.sections.googleAnalytics', 'Product name (Google Analytics): a section in Usage\'s menu (usage-for-clients-plan-2026-11-23.md)'],
  ['usage.sections.clarity', 'Product name (Microsoft Clarity): a section in Usage\'s menu (usage-for-clients-plan-2026-11-23.md)'],
  ['dashboard.sections.bing', 'Product name (Bing Webmaster): a section heading on the client Dashboard'],
  ['googleAnalytics.campaigns.cameFrom.googleAds', 'The name of a company\'s product: Campaigns\' Came from'],
  ['googleAnalytics.campaigns.cameFrom.microsoftAds', 'The name of a company\'s product: Campaigns\' Came from'],
    ['admin.siteView.schedulesPage.sources.names.SEARCH_CONSOLE', 'Product name (Search Console): a row of a website\'s Schedules'],
    ['admin.siteView.schedulesPage.sources.names.GOOGLE_ANALYTICS', 'Product name (Google Analytics): a row of a website\'s Schedules'],
    ['admin.siteView.schedulesPage.sources.names.BING', 'Product name (Bing Webmaster): a row of a website\'s Schedules'],
    ['yourWebsites.site.collection.names.SEARCH_CONSOLE', 'Product name (Search Console): a row of a website\'s Collection in Settings'],
    ['yourWebsites.site.collection.names.GOOGLE_ANALYTICS', 'Product name (Google Analytics): a row of a website\'s Collection in Settings'],
    ['yourWebsites.site.collection.names.BING', 'Product name (Bing Webmaster): a row of a website\'s Collection in Settings'],
    ['yourWebsites.site.collection.names.CLARITY', 'Product name (Microsoft Clarity): a row of a website\'s Collection in Settings'],
    ['admin.decisions.detail.source.GOOGLE_DECISIONS', 'A product name, written the same in Italian: who answered a Decision, on Admin → Decisions (16 December 2026)'],
    ['ai.assistant.taskProposal.report.chart.ofKind', 'two placeholders: "{kind}: {title}", both worded in each language (a chart of groups on an offer, ask-hakken-every-chart-plan)'],
    ['hakkenTasks.hear.once', 'three placeholders: "{channels}, {date} {time}", the words come from each language (a chart sent once, on the Hakken tasks page)'],
    ['ai.assistant.lookedUp.googleAnalytics', 'Product name (Google Analytics), a website and its days: Ask Hakken\'s "Looked up" line'],
    ['admin.workflows.schedules.scheduleShort.utc', 'a time and "UTC", the same in both languages'],
    ['googleAnalytics.pageVisitors.heading', 'two placeholders and a comma: "{name}, {period}", the words come from each language'],
    ['googleAnalytics.services.boxes.heading', 'two placeholders and a comma: "{across}, {up}", the words come from each language (Services\' boxes)'],
    ['admin.classificationTypes.namePlaceholder', 'an example type name: names are written once, in English (classification-types-plan CT7)'],
    ['sites.businessRecord.views.chatgpt', 'Product name (ChatGPT) and a count'],
    ['googleAnalytics.seesAsk.kind', 'two placeholders: "{name} {period}", the words come from each language (the figures a page hands the Insights team)'],
    // Google's own badge for its reviewers, kept in English as Google Italia shows it, and a name beside its share.
    ['sites.reviews.record.localGuide', 'Product name (Google\'s Local Guide badge)'],
    ['sites.reviews.rivals.figures.responsesOne', 'Only a name and a percentage'],
    ['sidebar.postureStudio', 'product name'],
    ['clarity.common.percentOn', 'an arrow, a share and the comparison\'s own words, filled in: nothing of its own to translate (Clarity\'s change lines)'],
    ['clarity.common.secondsOn', 'an arrow, seconds and the comparison\'s own words, filled in: nothing of its own to translate (Clarity\'s change lines)'],
    ['clarity.common.plainOn', 'an arrow, a number and the comparison\'s own words, filled in: nothing of its own to translate (Clarity\'s change lines)'],
    ['clarity.recordings.kindCount', 'a kind of recording, already translated, and its count in brackets'],
    ['googleAnalytics.seen.links.googleAnalytics', 'Product name (Google Analytics): a tracking health step\'s link to it'],
    ['googleAnalytics.channelsPage.squares.hover.head', 'two names joined by a comma, nothing of its own to translate: the top line of a square\'s hover on Channels'],
    ['googleAnalytics.menu.landingPages', '"Funnel" is the word Italian marketing uses too (Anthony, 2026-10-14: Landing pages renamed Funnel)'],
    ['googleAnalytics.landing.title', '"Funnel" is the word Italian marketing uses too (Anthony, 2026-10-14: Landing pages renamed Funnel)'],
    ['googleAnalytics.seen.links.landingPages', '"Funnel" is the word Italian marketing uses too (Anthony, 2026-10-14: Landing pages renamed Funnel)'],
    ['googleAnalytics.chart.flow.figuresConverted', 'two figures and the conversion dot, no words: the same in both languages, inside a box of Landing pages\' flow'],
    ['googleAnalytics.conversionFlow.figuresConverted', 'two figures and the conversion dot, no words: the same in both languages, inside a box of Conversions\' flow'],
    ['googleAnalytics.visitors.map.conversions', '"conv." is the short form in both languages, under a square of Visitors\' grid'],
    ['admin.newsFollows.add.namePlaceholder', "an example person's name, the same in every language"],
    ['sidebar.roninsRun', 'product name'],
    ['sidebar.roninsRun3D', 'the separate 3D game product name'],
    ['sidebar.searchConsole', "Google's product name"],
    ['searchConsole.list.title', "Google's product name"],
    ['searchConsole.list.columns.status', "Google's product name"],
    ['searchConsole.kinds.googleNews', "Google's product name"],
    ['admin.agents.details.settings.sections.role.groups.searchConsole', "Google's product name"],
    ['sidebar.googleAnalytics', "Google's product name"],
    ['sidebar.bingWebmaster', "Microsoft's product name"],
    ['admin.agents.details.settings.sections.role.groups.bingWebmaster', "Microsoft's product name"],
    ['bingWebmaster.menu.label', "Microsoft's product name"],
    ['bingWebmaster.list.title', "Microsoft's product name"],
    ['bingWebmaster.site.back', "Microsoft's product name"],
    ['bingWebmaster.figures.googlePlain', "Google's product name and a figure"],
    ['insights.why.sources.analytics', "Google's product name"],
    ['insights.why.sources.searchConsole', "Google's product name"],
    ['insights.why.sources.clarity', "Microsoft's product name"],
    ['insights.summary.periodFigure', 'placeholders and a comma, the same in every language'],
    ['insights.why.numbered', 'placeholders and a full stop, the same in every language'],
    ['insights.enquiries.figures.against', 'placeholders and «in», the same in Italian'],
    ['insights.cannibalisation.figures.span', 'two dates and a dash, the same in every language'],
    ['insights.findings.overview.biggest', 'placeholders and a colon, the same in every language'],
    ['insights.enquiries.figures.perEnquiryDetail', 'placeholders and «in», the same in Italian'],
    ['googleAnalytics.list.title', "Google's product name"],
    ['admin.agents.details.settings.sections.role.groups.googleAnalytics', "Google's product name"],
    ['admin.limits.topics.searchConsole.title', "Google's product name"],
    ['admin.seoCollection.now.searchConsole', "Google's product name and a website's address"],
    ['admin.seoCollection.now.doing.sending', 'a website and what is asked of it, no words of its own'],
    ['arcade.title', 'product name'],
    ['arcade.firstPerson.title', 'the separate 3D game product name'],
    ['admin.companies.modules.postureStudio.name', 'product name'],
    ['admin.overview.providers.names.google', 'a provider brand name'],
    ['dashboard.hosting.items.0.title', 'a provider brand name'],
    ['admin.workflows.designer.drawer.standardTab', '"Standard" is written the same way in Italian'],
    ['admin.settings.appearance.fonts.inter', 'a typeface name'],
    ['admin.settings.appearance.fonts.jetbrains', 'a typeface name'],
    ['admin.collectionRuns.figures.nextRunHint', 'placeholders and a separator only: no words to translate'],
    ['admin.collectionRuns.detail.money.legend', 'placeholders and a separator only: no words to translate'],
    ['sites.pageRecord.crawl.seconds', 'a number and the unit symbol for seconds, written the same in both languages'],
    ['sites.pageRecord.crawl.kilobytes', 'a number and the unit symbol for kilobytes, written the same in both languages'],
    ['sites.problemRecord.kilobytes', 'a number and the unit symbol for kilobytes, written the same in both languages'],
    ['sites.auditPage.kilobytes', 'a number and the unit symbol for kilobytes, written the same in both languages'],
    ['sites.pageRecord.about.strength', 'Page rank, the SEO term Italian tools keep in English (visibility-seo-terms-2026-11-30.md, rule 4)'],
    ['insights.words.sources.searchConsole', "Google's product name, the same in both languages"],
    ['insights.words.sources.analytics', "Google's product name, the same in both languages"],
    ['insights.pdf.page', 'placeholders and a separator only: no words to translate'],
    ['insights.pdf.author', "the product's name"],
    ['insights.track.changes.analytics', "Google's product name, the same in both languages"],
    ['insights.funnel.sources.searchConsole', "Google's product name, the same in both languages"],
    ['insights.funnel.sources.analytics', "Google's product name, the same in both languages"],
    ['sidebar.clarity', "Microsoft's product name, the same in both languages"],
    ['insights.sources.names.clarity', "Microsoft's product name, the same in both languages"],
    ['insights.sources.fixLink.clarity', "Microsoft's product name, the same in both languages"],
    ['clarity.list.title', "Microsoft's product name, the same in both languages"],
    ['clarity.site.back', "Microsoft's product name, the same in both languages"],
    ['clarity.menu.label', "Microsoft's product name, the same in both languages"],
    ['insights.measurement.fixAt.analytics', "Google's product name, the same in both languages"],
    ['insights.measurement.fixAt.searchConsole', "Google's product name, the same in both languages"],
    ['insights.sources.names.searchConsole', "Google's product name, the same in both languages"],
    ['insights.sources.names.analytics', "Google's product name, the same in both languages"],
    ['insights.sources.fixLink.searchConsole', "Google's product name, the same in both languages"],
    ['insights.sources.fixLink.analytics', "Google's product name, the same in both languages"],
    ['insights.reports.report', '"Report" is the word Italian uses too'],
    ['admin.settings.appearance.sizes.standard', '"Standard" plus a CSS unit'],
    ['admin.settings.appearance.sizes.micro', '"Micro" is written the same way in Italian'],
    ['admin.settings.economics.currencies.eur', 'the euro is written the same way in both'],
    ['admin.agents.details.evals.form.toolsPlaceholder', 'a code sample; translating it would make the example wrong'],
    ['user.preferences.language.en', 'a language named in its own language, which is the point of the list'],
    ['user.preferences.language.it', 'the other half of the same list'],
    ['sites.reviews.yours.localGuide', "Google's name for its reviewers' programme"],
    ['aiEngines.aiMode', "Google's product name"],
    ['sites.aiApps.gaps.where', "Google's name and a place, no words of its own"],
    ['admin.overview.metrics.computeSub', 'placeholders and two abbreviations that are used untranslated in both'],
    ['ai.costs.metrics.tokenSub', 'the same pattern as the line above'],
    ['keywordResearch.placeIn.au', 'Australia takes "in" and the same name in Italian'],
    ['keywordResearch.placeIn.ca', 'Canada takes "in" and the same name in Italian'],
    ['keywordResearch.placeInOther', 'a placeholder after "in", the same preposition in Italian'],
    ['keywordResearch.ideas.kindWithCount', 'two placeholders and a separator only: no words to translate'],
    ['admin.companyDetails.models.strandedOption', 'two placeholders and a dash — no word to translate'],
    ['admin.agents.details.observability.dashboard.research.exception', 'the same pattern'],
    ['salesData.customers.marketWorkingOn', 'two placeholders and a separator'],
    ['admin.aiTools.edit.idTag', '"ID" is used untranslated in Italian technical copy'],
    ['ai.rules.form.idTag', 'the same'],
    ['admin.agents.details.rules.form.edit.idLabel', 'the same'],
    ['ai.chatLogs.company.widgetSource', '"Widget" is used untranslated in Italian'],
    ['ai.costs.chart.titleUsd', 'a placeholder and a currency code'],
    ['searchConsole.indexing.reasons.soft404.words', "Google's own name for the reason, which its Italian Search Console uses too"],
    ['searchConsole.indexing.reasons.soft404.short', 'the same name, short'],
  ]);

  const readCatalogue = (name: string) =>
    JSON.parse(fs.readFileSync(path.join(repoRoot, 'messages', `${name}.json`), 'utf8')) as unknown;

  const identical: string[] = [];
  let sentenceValues = 0;

  const walk = (english: unknown, italian: unknown, trail: string) => {
    if (typeof english === 'string' && typeof italian === 'string') {
      const trimmed = english.trim();
      if (trimmed.length < 8 || !trimmed.includes(' ') || !/[A-Za-z]/.test(trimmed)) return;
      sentenceValues += 1;
      if (english === italian && !IDENTICAL_ON_PURPOSE.has(trail)) identical.push(`${trail} — "${english}"`);
      return;
    }

    if (english && italian && typeof english === 'object' && typeof italian === 'object') {
      for (const [key, value] of Object.entries(english as Record<string, unknown>)) {
        const other = (italian as Record<string, unknown>)[key];
        if (other !== undefined) walk(value, other, trail ? `${trail}.${key}` : key);
      }
    }
  };

  walk(readCatalogue('en'), readCatalogue('it'), '');

  test('the scan reads a real population of sentences', () => {
    // Without this, a walk that stopped descending would leave the rule below
    // asserting nothing — which is exactly how 120 English sentences sat in the
    // Italian catalogue with a green key-parity check beside them.
    expect(sentenceValues, 'no sentence-shaped values were compared at all').toBeGreaterThan(1000);
  });

  test('no Italian value is a copy of the English one', () => {
    expect(
      identical,
      `These read identically in both catalogues, which almost always means the English was copied across rather than translated. Translate them, or — if the value really is the same in both languages, as a product name or a code sample is — add it to IDENTICAL_ON_PURPOSE with the reason:\n${identical.join('\n')}`
    ).toEqual([]);
  });

  test('every listed exception is still identical (drop the entry otherwise)', () => {
    const translated: string[] = [];
    const check = (english: unknown, italian: unknown, trail: string) => {
      if (typeof english === 'string' && typeof italian === 'string') {
        if (IDENTICAL_ON_PURPOSE.has(trail) && english !== italian) translated.push(trail);
        return;
      }
      if (english && italian && typeof english === 'object' && typeof italian === 'object') {
        for (const [key, value] of Object.entries(english as Record<string, unknown>)) {
          const other = (italian as Record<string, unknown>)[key];
          if (other !== undefined) check(value, other, trail ? `${trail}.${key}` : key);
        }
      }
    };
    check(readCatalogue('en'), readCatalogue('it'), '');

    expect(
      translated,
      `These are listed as identical on purpose but now differ. Remove their entries so the list keeps shrinking:\n${translated.join('\n')}`
    ).toEqual([]);
  });
});

/**
 * A straight apostrophe before a brace starts a quoted run in the message
 * format, so `'{search}'` prints "{search}", never the search: Insights'
 * Opportunities said "Your best opportunity is {search}" on 2026-10-11. Quote
 * a value with curly quotes (‘{search}’); a sample that means to show braces
 * as written is listed here with its reason.
 */
const QUOTED_ON_PURPOSE = new Set([
  'admin.workflows.designer.drawer.logic.comparisonPlaceholder', // shows the {{nodes…}} syntax as written
  'admin.aiTools.edit.outputPlaceholder', // shows a JSON sample as written
]);

const catalogue = (name: string): unknown => JSON.parse(fs.readFileSync(path.join(repoRoot, 'messages', `${name}.json`), 'utf8'));

describe('no value is hidden behind an apostrophe', () => {
  test.each(['en', 'it'])('%s', (locale) => {
    const hidden: string[] = [];
    const walk = (node: unknown, trail: string) => {
      if (typeof node === 'string') {
        if (/'\{/.test(node) && !QUOTED_ON_PURPOSE.has(trail)) hidden.push(`${trail} — ${node}`);
        return;
      }
      if (node && typeof node === 'object') for (const [key, value] of Object.entries(node)) walk(value, trail ? `${trail}.${key}` : key);
    };
    walk(catalogue(locale), '');
    expect(hidden, `These print a placeholder's name, not its value: put the value in curly quotes (‘{value}’):\n${hidden.join('\n')}`).toEqual([]);
  });
});
