import fs from 'fs';
import path from 'path';
import { describe, expect, test } from 'vitest';
import {
  repoRoot,
  walkFiles,
  relativePath,
  repoTextExtensions,
  walkRepoFiles,
} from './test/driftUtils';

describe('Provider Classification Drift', () => {

  test('new Gemini-era language must be classified before it spreads', () => {
    const allowedGeminiReferenceFiles = new Set([
      'convex/aiModelService.ts',
      'convex/aiModelsActions.ts',
      'convex/aiModelsActions.test.ts',
      'convex/aiModels.test.ts',
      'convex/seedWorkflows.ts',
      'convex/vertexProviderService.ts',
      // Same layer as the adapter above: this is where naming the provider is
      // the point, because the behaviour under test is that provider's.
      'convex/vertexProviderService.test.ts',
      // Names the GEMINI_API_KEY variable that still sits in the Convex
      // deployment. The variable is the fact being documented; the doc cannot
      // describe it without spelling its name.
      'docs/developer/convex-environment-variables.md',
      'docs/plans/completed/code-quality-95-plan.md',
      'docs/developer/future-agent-maintenance-plan.md',
      'docs/index.md',
      'docs/plans/completed/agents-run-properly-plan.md',
      'docs/plans/completed/model-provider-agnostic-plan.md',
      'messages/en.json',
      'messages/it.json',
      // Hakken's product domain is AI visibility across assistants, so the
      // product vision and its market research name Gemini alongside ChatGPT
      // and Perplexity as tracked platforms. Naming them is the subject, not
      // stale platform language.
      'PRODUCT.md',
      // The home page names ChatGPT and Gemini as the assistants a buyer asks
      // (Anthony's words, 2026-10-29): the subject of the sentence, as above.
      'src/app/(public)/_components/home/HomeScreen.tsx',
      'docs/plans/active/home-page-plan.md',
      'docs/product/ai-visibility-landscape-sept-2026.md',
      'docs/product/app-vision-v2.md',
      'docs/product/data-sources-and-integrations-sept-2026.md',
      'docs/product/research-gaps-closed-sept-2026.md',
      'docs/product/research-note-dooley-search-stack-sept-2026.md',
      // Same reason: this plan lists the AI engines whose answers we track for
      // citations. Naming them is the subject.
      'docs/plans/active/brands-places-and-ai-citations-plan.md',
      // The one file whose subject is the list of engines we track citations
      // in. Naming them here is the point; naming them anywhere else is the
      // scattering this guard exists to catch.
      'convex/seoAiEngines.ts',
      // These current guides describe that same answer-engine catalog, rather than the runtime's model provider.
      'docs/developer/ai-questions-and-answers.md',
      'docs/end-user/ai-questions-and-answers.md',
      // The data audit sheets (16 December 2026) check each assistant's saved answers against what it said: which
      // assistants are tracked, and how each is asked, is what they test. Naming them is the subject, as above.
      'docs/developer/data-audit/generative-search.md',
      'docs/developer/data-audit/google-analytics.md',
      'docs/developer/data-audit/keyword-research.md',
      'docs/developer/data-audit/visibility.md',
      // The tests of that table and of the code that reads it. The behaviour
      // under test is engine-specific — which engines queue, which take a
      // location — so the engines are named, as the provider adapter's own
      // tests already name theirs.
      'convex/dataForSeoRegistry.test.ts',
      'convex/seoCollection.test.ts',
      'convex/seoCitations.test.ts',
      // And the one place a screen names the engines. The labels began in
      // admin's EngineChoice.tsx; the client's Sites screens need them too and
      // may not import admin internals, so they moved to a shared file and the
      // allowlist entry moved with them rather than growing a second screen.
      'src/ui/components/seo/engineLabel.ts',
      // The Sites plan lists the engines whose answers the client's AI pages
      // show. Naming them is the subject, as in the citations plan above.
      'docs/plans/active/user-sites-plan.md',
      // The fan-out plan counts which engines ran the searches it groups into
      // angles. Naming them is the subject, as in the two plans above.
      'docs/plans/active/fan-out-angles-plan.md',
      // A prompt's fan-out queries plan prices each assistant's answer, which
      // is why a company would untick one: naming them is the subject.
      'docs/plans/active/prompt-fan-out-queries-plan.md',
      // The finishing-off plan's table of what is bought, how often, names the
      // assistants each AI question is asked of: naming them is the subject.
      'docs/plans/active/finish-off-plan.md',
      // The keeping-less-history plan's table of what each screen answers names
      // the assistants a company's AI questions are asked of: naming them is the subject.
      'docs/plans/active/keep-less-history-plan.md',
      // The Visibility local and AI-apps plan reads the ChatGPT and Gemini apps
      // as people see them, and prices each: naming them is the subject.
      'docs/plans/active/discovery-local-reputation-ai-plan.md',
      // The Google Analytics plan lists the AI assistants whose visitors get a
      // channel of their own (gemini.google.com among them): naming them is the subject.
      'docs/plans/active/google-analytics-plan.md',
      // The Insights intelligence plan's AI search reads each assistant's
      // answers and visits month by month: naming them is the subject.
      'docs/plans/active/insights-intelligence-plan.md',
      // And the one list in the code of the assistants whose visitors Google
      // Analytics' channels show apart (that plan's §4.4): naming them is the subject.
      'convex/utils/aiAssistants.ts',
      'convex/utils/aiAssistants.test.ts',
      // Visibility's AI answers are asked of each assistant, and the eye's rules are tested on More Handles' own saved
      // answers, each filed under its engine (ask-hakken-every-chart-page-plan-2026-11-03.md, section 10): naming the
      // engines is the subject.
      'convex/utils/sees/visibilityPeriods.test.ts',
      'src/test/fixtures/moreHandlesVisibility.json',
      // Where a website's visits came from, as Google Analytics named it: people do arrive from Gemini.
      'src/test/fixtures/moreHandlesHomeSources.json',
      // Insights' AI search reads the same answers and the assistants' visits, each by its name; its rules are tested on
      // More Handles' saved figures (the same plan, section 9).
      'convex/utils/sees/insightsPageFindings.test.ts',
      'src/test/fixtures/moreHandlesInsightsPeriods.json',
      'src/test/fixtures/moreHandlesInsightsWeek.json',
      // The Insights Topics canvas's notes, copied as Anthony saw them (2026-12-06): one says which model grouped the
      // drawing's keywords. The copy is the record of the canvas, so its words aren't changed here.
      'docs/plans/assets/insights-topics/canvas.json',
      'src/provider-classification-drift.test.ts',
      // The guide to the models and their providers: how Google's own models are asked is its subject (2026-11-17).
      'docs/developer/ai-models-providers-and-costs.md',
      // Each records a press of the eye and the model that wrote it, as the plans above do (2026-11-17).
      'docs/plans/active/search-console-performance-way-3-plan-2026-11-17.md',
      'docs/plans/active/search-console-keyword-screen-way-2-plan-2026-11-17.md',
      // The standard SEO terms list names the AI platforms by name, Gemini among them, as SEO tools do (2026-11-30).
      'docs/plans/active/visibility-seo-terms-2026-11-30.md',
      // Buyer questions are asked of each assistant, and Named you shows each one's logo (generative-search-buyer-questions-
      // plan-2026-12-04.md): the logos, their source and the tests of who answered are about the assistants by name.
      'src/ui/components/screens/AssistantLogos.tsx',
      'docs/plans/assets/generative-search-buyer-questions/logos.json',
      'convex/generativeBuyer.test.ts',
      'convex/creditQuestionChecks.test.ts',
      'convex/utils/sees/generativeSearchPeriods.test.ts',
      'src/app/(dashboard)/app/generative-search/generativeBuyerLook.test.tsx',
      // The SEO Report's AI answers part counts each assistant's answers by its name (insights-seo-report-plan-2026-12-07.md),
      // and its screen and eye are tested on reports saved with them.
      'docs/plans/active/insights-seo-report-plan-2026-12-07.md',
      'src/test/fixtures/roninsSeoReport.json',
      'src/test/fixtures/seoReportStandIn.json',
      // The full Topical Map's plan names real searches about AI assistants that were left out or kept, and records
      // Anthony's choice of the model the specialist runs on (topical-maps-full-map-plan-2026-12-11.md).
      'docs/plans/active/topical-maps-full-map-plan-2026-12-11.md',
      // Insights → Pages → one page counts the AI answers citing it by assistant, and its eye is tested on Ronins'
      // saved answers, each filed under its engine (insights-pages-plan-2026-12-15.md).
      'convex/utils/sees/insightsPageFindingsPeriods.test.ts',
      'src/test/fixtures/roninsInsightsPage.json',
      // Its plan records the rows /ai-agency/'s cited table showed on 16 December 2026, each by its assistant's name.
      'docs/plans/active/insights-pages-plan-2026-12-15.md',
      // Google's Gemini Decision answers the Decisions Jev did, asked through Vertex (16 December 2026). Its asker is
      // the adapter, where naming the provider and its models is the point, as `vertexProviderService.ts` above; the
      // rest of the code reads the name from `aiModelService.ts`. The dated record is about that one provider.
      'convex/vertexDecisionsService.ts',
      'convex/vertexDecisionsService.test.ts',
      'docs/plans/active/gemini-decision-replaces-jev-2026-12-16.md',
      // Share of voice in AI answers counts each tracked assistant's answers by name: its eye test holds More Handles'
      // counts per assistant, and the Dashboard's plan records Ronins' (17 December 2026). Naming them is the subject.
      'convex/chatAppEyes/visibility.test.ts',
      'docs/plans/active/dashboard-way-1-plan-2026-11-21.md',
    ]);

    const files = walkRepoFiles(repoRoot, repoTextExtensions);
    const geminiReference = /gemini/i;
    const legacyAgentFileReference = /GEMINI\.md/;
    const offenders = files.flatMap((filePath) => {
      const normalizedPath = relativePath(filePath).replaceAll(path.sep, '/');

      if (allowedGeminiReferenceFiles.has(normalizedPath)) {
        return [];
      }

      return fs
        .readFileSync(filePath, 'utf8')
        .split('\n')
        .flatMap((line, index) =>
          geminiReference.test(line) && !legacyAgentFileReference.test(line)
            ? [`${normalizedPath}:${index + 1}: ${line.trim()}`]
            : []
        );
    });

    expect(
      offenders,
      `Unclassified Gemini-era references found. Keep actual model IDs/provider docs allowlisted, but rename stale platform language:\n${offenders.join('\n')}`
    ).toEqual([]);
  });


  /**
   * A tool's model-facing name is written down in exactly one place.
   *
   * Until 2026-08-24 a tool reached the model as its routing key with the
   * punctuation swapped for underscores, so "what is this tool called" had two
   * answers and neither field was honest. The fix gave a tool an explicit
   * `modelName`, chosen per tool.
   *
   * The fix only holds if nothing copies that name somewhere else. A tool name
   * written into a prompt, a fixture, a document or a screen goes stale the
   * moment the tool is renamed — and goes stale silently, because nothing
   * checks a string against a database. So the names live in the connector
   * definitions, and everywhere else reads them.
   *
   * This is deliberately a name-by-name check rather than a pattern: a pattern
   * for "looks like a tool name" would match half the codebase.
   */
  test('a tool model name is not hardcoded outside its definition', () => {
    const allowedFiles = new Set([
      // Where the names are chosen. The single source.
      'convex/toolConnectorDefinitions.ts',
      // The backfill that gave existing rows their name, which must name them.
      'convex/dataMigrations.ts',
      // The demo seed builds one tool directly and names it from a constant.
      'convex/localDemoSeed.ts',
      'src/provider-classification-drift.test.ts',
    ]);

    const chosenNames = [
      'describe_scraper_job', 'run_scraper_job', 'read_web_page', 'search_knowledge',
      'update_company_profile', 'create_task', 'call_api', 'send_notification',
      'write_board_report', 'read_customer_record', 'record_customer_detail',
      'read_prospect_group', 'record_prospect_site', 'next_research_task',
      'next_market_discovery_task', 'record_market_group', 'review_market_group',
      'read_market_group_locations', 'record_market_location', 'price_prospects',
      'find_chain_gaps', 'save_report_summary', 'read_mailbox', 'reply_to_email',
      // The Assistant's company figures (assistant-foundation-plan.md, item 7).
      'list_websites', 'read_site_overview', 'read_search_console', 'read_ai_mentions', 'read_open_tasks',
    ];

    const files = walkRepoFiles(repoRoot, repoTextExtensions);
    const offenders = files.flatMap((filePath) => {
      const normalizedPath = relativePath(filePath).replaceAll(path.sep, '/');
      // Tests may name a tool: that is what a fixture is for, and a renamed
      // tool breaking its own test is the system working.
      if (allowedFiles.has(normalizedPath) || /\.test\.[jt]sx?$/.test(normalizedPath)) return [];

      const contents = fs.readFileSync(filePath, 'utf8');
      return chosenNames
        .filter((name) => contents.includes(`"${name}"`) || contents.includes(`'${name}'`))
        .map((name) => `${normalizedPath}: "${name}"`);
    });

    expect(
      offenders,
      `A tool's model-facing name is hardcoded outside its definition. It will go stale silently the next time that tool is renamed — read it from the tool instead:\n${offenders.join('\n')}`
    ).toEqual([]);
  });


  test('provider SDK imports remain classified while adapters mature', () => {
    const allowedProviderSdkImportFiles = new Set([
      // The runtime's model-facing types, in one seam rather than in each file
      // that needs them. `agentRuntime.ts` and `agentObjectiveLoop.ts` both
      // imported them directly until 2026-08-26, and the split that created
      // the second one added it to this list to pass — which the shrink-only
      // rule forbids. Both came off; this went on. Net one shorter.
      'convex/utils/providerContentTypes.ts',
      // Of the four ai.ts successors (2026-08-21 split), only aiSpeech still
      // imports a provider SDK directly (@google/genai Modality for TTS).
      'convex/aiSpeech.ts',
      // Adapters are where provider SDK usage belongs.
      'convex/googleAgentProvider.ts',
      'convex/googleProviderAdapter.ts',
      'convex/orchestrator.ts',
      'convex/salesReportActions.ts',
      'convex/vertexProviderService.test.ts',
      'convex/vertexProviderService.ts',
      'src/provider-classification-drift.test.ts',
    ]);

    const files = [
      ...walkFiles(path.join(repoRoot, 'convex'), new Set(['.ts'])),
      ...walkFiles(path.join(repoRoot, 'src'), new Set(['.ts', '.tsx'])),
    ].filter((filePath) => !relativePath(filePath).replaceAll(path.sep, '/').includes('/_generated/'));
    const providerSdkImport = /from\s+["']@google\/genai["']|new\s+GoogleGenAI\s*\(/;
    const offenders = files.flatMap((filePath) => {
      const normalizedPath = relativePath(filePath).replaceAll(path.sep, '/');

      if (allowedProviderSdkImportFiles.has(normalizedPath)) {
        return [];
      }

      return fs
        .readFileSync(filePath, 'utf8')
        .split('\n')
        .flatMap((line, index) =>
          providerSdkImport.test(line)
            ? [`${normalizedPath}:${index + 1}: ${line.trim()}`]
            : []
        );
    });

    expect(
      offenders,
      `Unclassified provider SDK imports found. Keep provider SDK usage in adapters or explicitly classified transitional runtime files:\n${offenders.join('\n')}`
    ).toEqual([]);
  });


  test('raw provider model calls stay behind retry wrappers', () => {
    const allowedRawProviderCallFiles = new Set([
      'convex/vertexProviderService.ts',
      'src/provider-classification-drift.test.ts',
    ]);

    const files = [
      ...walkFiles(path.join(repoRoot, 'convex'), new Set(['.ts'])),
      ...walkFiles(path.join(repoRoot, 'src'), new Set(['.ts', '.tsx'])),
    ].filter((filePath) => !relativePath(filePath).replaceAll(path.sep, '/').includes('/_generated/'));
    const rawProviderCall = /\b(?:ai|client)\.models\.(?:generateContent|embedContent)\s*\(/;
    const offenders = files.flatMap((filePath) => {
      const normalizedPath = relativePath(filePath).replaceAll(path.sep, '/');

      if (allowedRawProviderCallFiles.has(normalizedPath)) {
        return [];
      }

      return fs
        .readFileSync(filePath, 'utf8')
        .split('\n')
        .flatMap((line, index) =>
          rawProviderCall.test(line)
            ? [`${normalizedPath}:${index + 1}: ${line.trim()}`]
            : []
        );
    });

    expect(
      offenders,
      `Raw provider model calls must go through retry wrappers before they reach provider SDKs:\n${offenders.join('\n')}`
    ).toEqual([]);
  });


  test('provider model ID literals remain classified', () => {
    const allowedProviderModelLiteralFiles = new Set([
      // DataForSEO parameter values, not runtime model choices: the names an
      // AI engine is asked under when we buy an answer from it. They live in
      // the one file whose subject is those engines.
      'convex/seoAiEngines.ts',
      // These current guides describe that same answer-engine catalog, rather than the runtime's model provider.
      'docs/developer/ai-questions-and-answers.md',
      'docs/end-user/ai-questions-and-answers.md',
      // The Generative Search audit sheet names the request each assistant's answer was bought with and the model
      // that asks Claude, to check a saved answer against its source: the answer-engine catalogue, not a runtime choice.
      'docs/developer/data-audit/generative-search.md',
      'convex/aiModelService.ts',
      'convex/aiModelService.test.ts',
      'convex/aiModels.test.ts',
      'convex/aiModelsActions.test.ts',
      'convex/aiModelsActions.ts',
      'convex/anthropicAgentProvider.test.ts',
      'convex/anthropicProviderService.test.ts',
      'convex/googleAgentProvider.test.ts',
      'convex/openrouterAgentProvider.test.ts',
      'convex/chat.test.ts',
      'convex/globalSystems.test.ts',
      'convex/knowledge.test.ts',
      'convex/openaiProviderService.test.ts',
      'convex/seedWorkflows.ts',
      'convex/vertexProviderService.ts',
      // What each Gemini takes is read from its id (`vertexModelRules`), so the
      // test of that rule has to name real ids: 2026-11-09, after Gemini 3.8
      // Flash and Gemini 4 Argon changed what a request may carry, and
      // 2026-11-21, when Gemini 4 Neon and Hydrogen took their places.
      'convex/vertexProviderService.test.ts',
      'docs/plans/completed/model-provider-agnostic-plan.md',
      'docs/product/ai-visibility-landscape-sept-2026.md',
      'src/app/(dashboard)/admin/ai/costs/_components/AICostCharts.test.tsx',
      'src/provider-classification-drift.test.ts',
      // A topical map's searches, saved as they were bought: "custom gpt development" is a search, not a model.
      'src/test/fixtures/standInMapHome.json',
      // The Gemini Decision models the catalogue sync looks for, by name, as Vertex lists none (16 December 2026):
      // the adapter, its test and the dated record of the move from Jev, as in the list of Gemini references above.
      'convex/vertexDecisionsService.ts',
      'convex/vertexDecisionsService.test.ts',
      'docs/plans/active/gemini-decision-replaces-jev-2026-12-16.md',
    ]);

    const providerModelLiteral = /\b(?:gemini-[a-z0-9.-]+|text-embedding-\d(?:-[a-z]+)?|gpt-[a-z0-9.-]+|claude-[a-z0-9.-]+)\b/;
    const files = walkRepoFiles(repoRoot, repoTextExtensions);
    const offenders = files.flatMap((filePath) => {
      const normalizedPath = relativePath(filePath).replaceAll(path.sep, '/');

      if (allowedProviderModelLiteralFiles.has(normalizedPath)) {
        return [];
      }

      return fs
        .readFileSync(filePath, 'utf8')
        .split('\n')
        .flatMap((line, index) =>
          providerModelLiteral.test(line)
            ? [`${normalizedPath}:${index + 1}: ${line.trim()}`]
            : []
        );
    });

    expect(
      offenders,
      `Unclassified provider model ID literals found. Store runtime model choices in the model catalogue/defaults instead of hardcoding IDs:\n${offenders.join('\n')}`
    ).toEqual([]);
  });
});
