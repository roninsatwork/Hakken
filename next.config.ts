import { NextConfig } from 'next';
import { withSentryConfig } from '@sentry/nextjs/config';
import createNextIntlPlugin from 'next-intl/plugin';
import { createSecureHeaders } from 'next-secure-headers';
import path from 'node:path';
import { buildAppContentSecurityPolicy } from './src/lib/securityHeaders';

// The e2e auth bypass must never ship armed. It is correctly gated at every
// consumer (src/proxy.ts and the fixture routes all check this env var), but
// that safety rested entirely on nobody ever setting it in production. Fail
// the build instead of trusting the fleet's env config forever.
const e2eAuthEnabled = process.env.E2E_AUTH_ENABLED === '1'
  && process.env.E2E_AUTH_ENVIRONMENT === 'local'
  && process.env.NODE_ENV !== 'production';

if (process.env.E2E_AUTH_ENABLED === '1' && !e2eAuthEnabled && process.env.NODE_ENV === 'production') {
  throw new Error(
    'E2E_AUTH_ENABLED=1 in a production build: this would ship a working auth bypass. Unset it.'
  );
}

const nextConfig: NextConfig = {
  // The build's type check leaves the tests out (tsconfig.build.json), as the deploy's Docker build always has
  // (.dockerignore): with them it ran out of Node's 4GB on 7 November 2026. `npm run typecheck` still checks
  // every file, tests included, on every push and before a deploy.
  typescript: { tsconfigPath: 'tsconfig.build.json' },
  // The optional local Arcade check must not replace the running app's cache.
  ...(process.env.HAKKEN_ARCADE_CHECK === '1'
    ? { distDir: '.next-arcade', typescript: { tsconfigPath: 'tsconfig.arcade.json' } }
    : {}),
  // The browser tests' own server (playwright.config.ts, port 3100) builds in its own folder: Next
  // allows one dev server per build folder, so the smoke tests run beside the app on port 3000
  // (Anthony, 2026-10-29) instead of asking for it to be stopped.
  ...(e2eAuthEnabled && process.env.HAKKEN_ARCADE_CHECK !== '1' ? { distDir: '.next-e2e' } : {}),
  env: {
    CONVEX_SITE_URL: process.env.CONVEX_SITE_URL,
  },
  // Keep physical-device capture sessions on the local development host connected to
  // Turbopack/HMR. Override this when the Mac's LAN address changes; production does
  // not use this development-only origin allow-list.
  allowedDevOrigins: (process.env.NEXT_ALLOWED_DEV_ORIGINS ?? "192.168.1.60")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  output: 'standalone',
  ...(e2eAuthEnabled
    ? {
        turbopack: {
          resolveAlias: {
            'convex/react': './src/e2e/convexReactMock.tsx',
          },
        },
      }
    : {}),
  webpack(config) {
    if (e2eAuthEnabled) {
      config.resolve.alias = {
        ...(config.resolve.alias || {}),
        'convex/react': path.resolve(process.cwd(), 'src/e2e/convexReactMock.tsx'),
      };
    }

    return config;
  },
  // Ask Hakken in ChatGPT and Claude (docs/plans/active/ask-hakken-from-ai-chat-apps-plan-2026-11-21.md): the MCP
  // door and its sign-in endpoints answer at Hakken's own address, passed through to Convex.
  async rewrites() {
    return [
      { source: "/.well-known/oauth-protected-resource", destination: "/api/chat-apps/protected-resource" },
      { source: "/.well-known/oauth-protected-resource/mcp", destination: "/api/chat-apps/protected-resource-mcp" },
      { source: "/.well-known/oauth-authorization-server", destination: "/api/chat-apps/authorization-server" },
      { source: "/oauth/token", destination: "/api/chat-apps/token" },
      { source: "/oauth/register", destination: "/api/chat-apps/register" },
      { source: "/mcp", destination: "/api/chat-apps/mcp" },
    ];
  },
  async headers() {
    const defaultHeaders = createSecureHeaders({
      contentSecurityPolicy: buildAppContentSecurityPolicy(process.env),
    });

    // `frameGuard: false` drops X-Frame-Options so the widget can be framed at
    // all. Which sites may frame it is decided per widget, at request time, by
    // `applyWidgetEmbedPolicy` in src/proxy.ts — it emits an enforcing
    // `Content-Security-Policy: frame-ancestors` built from that widget's
    // allowedDomains. No frame-ancestors directive is declared here: static
    // config has no request context, and the spec ignores frame-ancestors in
    // report-only policies anyway, so declaring one would only mislead.
    const embedHeaders = createSecureHeaders({
      frameGuard: false,
      contentSecurityPolicy: {
        reportOnly: true,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", "https:"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:", "blob:", "https:"],
          connectSrc: ["'self'", "https:", "wss:", "ws:"],
          frameSrc: ["'self'", "https:"],
        },
      },
    });

    return [
      { source: "/", headers: defaultHeaders },
      { source: "/login", headers: defaultHeaders },
      { source: "/oauth/:path*", headers: defaultHeaders },
      { source: "/admin/:path*", headers: defaultHeaders },
      { source: "/app/:path*", headers: defaultHeaders },
      { source: "/sandbox/:path*", headers: defaultHeaders },
      { source: "/w/:path*", headers: embedHeaders },
      { source: "/embed.js", headers: embedHeaders },
    ];
  },
  async redirects() {
    return [
      // Content (content-people-knowledge-plan.md, 2026-10-10): News sources
      // became each person's channels in Who to follow, and Helpful content's
      // articles joined Knowledge's one list.
      { source: "/admin/content/news-sources/:path*", destination: "/admin/content/who-to-follow", permanent: false },
      { source: "/admin/content/helpful-content", destination: "/admin/content/knowledge", permanent: false },
      { source: "/admin/content/helpful-content/new", destination: "/admin/content/knowledge/from-link", permanent: false },
      { source: "/admin/content/helpful-content/:articleId", destination: "/admin/content/knowledge/web/:articleId", permanent: false },
      // The site Calendar was removed on 2026-10-01: most sites are checked
      // weekly or monthly, so a month of day cells was mostly empty.
      {
        source: "/app/sites/:siteId/calendar",
        destination: "/app/sites/:siteId",
        permanent: false,
      },
      // Google Analytics' Heroes and attention was removed on 2026-10-13
      // (Anthony: "remove the page please we don't need it"). Saved advice and
      // notes may still link to it or to one of its pages (`:rest*` matches
      // none or more): both open Landing pages, where each page's own screen
      // keeps its four stages.
      {
        source: "/app/analytics/:siteId/heroes/:rest*",
        destination: "/app/analytics/:siteId/landing-pages",
        permanent: true,
      },
      // Search Console's Wins and losses was dropped on 2026-11-19 (Anthony:
      // "Yes, drop it"): Keywords sorted by Up or down lists the same keywords
      // and the same change. Saved advice may still link to it, losses first
      // or not, so each opens Keywords in that order.
      {
        source: "/app/search-console/:siteId/wins-and-losses",
        has: [{ type: "query", key: "move", value: "loss" }],
        destination: "/app/search-console/:siteId/keywords?sort=change&dir=asc",
        permanent: true,
      },
      {
        source: "/app/search-console/:siteId/wins-and-losses",
        destination: "/app/search-console/:siteId/keywords?sort=change",
        permanent: true,
      },
      // Search Console's Almost there was taken out of the menu on 2026-11-20 (Anthony: "lets remove almost there from
      // the menu"): its keywords at places 4 to 20 are Position bands' 4–10 and 11–20. Old links open Position bands.
      {
        source: "/app/search-console/:siteId/almost-there",
        destination: "/app/search-console/:siteId/position-bands",
        permanent: true,
      },
      // Missed demand was taken out the same day (Anthony: "Yes, take it out"): its second list is Keywords with Tracked on
      // Not tracked, and its first was Visibility's monthly searches, which Keyword research shows. Old links open Keywords.
      {
        source: "/app/search-console/:siteId/missed-demand",
        destination: "/app/search-console/:siteId/keywords",
        permanent: true,
      },
      // By page classification was taken out the same day (Anthony: "i think its a duplicat amnd we dotn need it", then
      // "Yes, take it out"): Classifications shows each classification's times shown, clicks and pages. Old links open it.
      {
        source: "/app/search-console/:siteId/types",
        destination: "/app/search-console/:siteId/demand-by-service",
        permanent: true,
      },
      // Real against estimated too ("lets take out thi spage too please"): its rows were the website's pages, Google's
      // clicks beside Visibility's estimate. Old links open Pages.
      {
        source: "/app/search-console/:siteId/real-against-estimated",
        destination: "/app/search-console/:siteId/pages",
        permanent: true,
      },
      // A topic's own page, and every page under it, went on 9 December 2026 (Anthony: "i want to remove the detail pagaes
      // for the sub topics down"). Old links open Topical Authority, whose own pages are the three named here.
      {
        source: "/app/insights/:siteId/topics/:topicKey((?!(?:every|group|your-pages)(?:/|$))[^/]+)/:rest*",
        destination: "/app/insights/:siteId/topics",
        permanent: false,
      },
      {
        source: "/admin/companies/:id/users",
        destination: "/admin/companies/:id/directory/users",
        permanent: false,
      },
      {
        source: "/admin/companies/:id/invites",
        destination: "/admin/companies/:id/directory/invites",
        permanent: false,
      },
      {
        source: "/admin/companies/:id/knowledge",
        destination: "/admin/companies/:id/ai/knowledge",
        permanent: false,
      },
      {
        source: "/admin/companies/:id/prompt",
        destination: "/admin/companies/:id/ai/prompt",
        permanent: false,
      },
      {
        source: "/admin/companies/:id/system-prompt",
        destination: "/admin/companies/:id/ai/prompt",
        permanent: false,
      },
      {
        source: "/admin/companies/:id/rules/new",
        destination: "/admin/companies/:id/ai/rules/new",
        permanent: false,
      },
      {
        source: "/admin/companies/:id/rules/:ruleId",
        destination: "/admin/companies/:id/ai/rules/:ruleId",
        permanent: false,
      },
      {
        source: "/admin/companies/:id/rules",
        destination: "/admin/companies/:id/ai/rules",
        permanent: false,
      },
      {
        source: "/admin/companies/:id/models",
        destination: "/admin/companies/:id/ai/models",
        permanent: false,
      },
      {
        source: "/admin/companies/:id/chat-logs",
        destination: "/admin/companies/:id/ai/chat-logs",
        permanent: false,
      },
    ];
  },
};

const withNextIntl = createNextIntlPlugin();

/**
 * Sentry's build step, which does two jobs beyond the runtime SDK.
 *
 * It installs the hooks that let server-side errors be attributed to a request,
 * and — only when given a token — it uploads source maps so a stack trace names
 * a line of our code instead of a column in a minified bundle.
 *
 * Upload is switched off unless `SENTRY_AUTH_TOKEN` is present. A build should
 * not need a secret to succeed: CI, a local production build, and anyone who
 * clones this repo all build without one, and a plugin that fails or warns
 * loudly in that state trains people to ignore build output. With no token the
 * traces still arrive, just minified.
 */
const sourceMapsConfigured = Boolean(
  process.env.SENTRY_AUTH_TOKEN && process.env.SENTRY_ORG && process.env.SENTRY_PROJECT
);

export default withSentryConfig(withNextIntl(nextConfig), {
  ...(process.env.SENTRY_ORG ? { org: process.env.SENTRY_ORG } : {}),
  ...(process.env.SENTRY_PROJECT ? { project: process.env.SENTRY_PROJECT } : {}),
  sourcemaps: { disable: !sourceMapsConfigured },
  // The plugin's own progress output, not ours. Errors still surface.
  silent: true,
  // Strips Sentry's internal debug logging from the production bundle.
  // (`disableLogger` is the deprecated spelling and warns under Turbopack.)
  webpack: { treeshake: { removeDebugLogging: true } },
});
