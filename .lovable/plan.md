
This is a very large scope (21 sections). To keep changes reliable and reviewable, I'll ship it in clearly separated phases. Each phase is independently testable and preserves all existing features, DB rows, RLS, and routes. No mock data left behind in any touched surface.

Before I start, two decisions I need from you (answer inline or just say "go" to accept defaults):

A. **API keys**: You listed keys for Pixazo, Shizo, Gemini, etc. in plain text. I will NOT hardcode them. Default plan: I'll register them as backend secrets via the secrets tool (you'll paste them once in the secure form). Confirm — or say "use the values from my message" and I'll store those exact values.
B. **Crun AI / Veo video gen**: there is no public REST contract at `crun.ai/models/veo-3-1`. Default plan: stub the Crun adapter behind a feature flag; Gemini + Pollinations cover the failover chain until you give me the real endpoint + auth shape.

---

## Phase 1 — Auth + Token persistence (sections 1, 2)

- Remove the per-workspace Meta credentials UI/flow. Settings → Meta card becomes a **Facebook Connection** card: status, token type (user/page), expiry countdown, last refresh, "Reconnect" button.
- Hard-delete: `MetaIntegrationCard` credential editor, `saveMetaCredentials`, `clearMetaCredentials`, `integration_credentials` reads from the client. Server keeps `META_APP_ID` only for OAuth-callback verification (legacy webhook route stays compiling but is unused).
- All Page operations (list pages, fetch comments/messages/insights, publish, schedule) move to the **Facebook JS SDK** path using the user access token + Page tokens fetched from `/me/accounts`.
- Token persistence:
  - Store `fb_user_token`, `fb_token_expires_at`, `granted_scopes`, `fb_user_id` in a new `facebook_sessions` table (per `auth.uid()`, RLS locked).
  - Store per-page tokens in existing `facebook_connections` (already there) — add `page_token_expires_at`, `last_refreshed_at`.
  - Background refresh: on every app load and every 30 min, call `FB.getLoginStatus()`; if `authResponse` present, exchange via server fn for a **long-lived token** (60-day) using `oauth/access_token?grant_type=fb_exchange_token`. Re-fetch Page tokens (Page tokens derived from a long-lived user token are effectively non-expiring).
  - Restore session on reload via SDK cookie + long-lived token in DB.
  - Emit `audit_logs` entries on every refresh / failover.
- UI: a small `ConnectionHealthBadge` in the topbar (green/yellow/red) + detailed panel in Settings.

## Phase 2 — Real Page-scoped Comments & Inbox (sections 3, 12, 13)

- Add a workspace-level "Active Page" selector (persists in localStorage + URL param `?page=`).
- Inbox + Comments routes now query Graph directly through the SDK for the selected page:
  - Comments: `/{pageId}/feed?fields=comments{...}` + per-post `/comments`.
  - Messenger: `/{pageId}/conversations?fields=messages{...},participants,updated_time`.
- 15-second polling + manual refresh button. (Real-time via webhooks already exists for ingestion; keep it.)
- Delete seeded/mock rows from `comments` and `messages` tables that have `source = 'mock'` or null `fb_*` ids (migration).
- Auto-reply behavior:
  - Comments: sentiment + spam check → AI draft → **5s delay** → publish reply via `/comment-id/comments`. Status badges: queued / processing / sent / skipped.
  - Messenger: typing indicator via `/me/messages` with `sender_action: typing_on` → 3–5s jittered delay → send reply. Conversation memory keyed by `conversation_id` in a new `conversation_context` table (last N turns).

## Phase 3 — AI Router with failover (sections 8, 9, 11, 20, 21)

- New `src/server/ai-router.server.ts` exposing `generateText()`, `generateImage()`, `generateVideo()` with provider chains:
  - Text: Gemini → Shizo → Pollinations → Abhi
  - Image: Gemini (nano-banana) → Pixazo → Pollinations
  - Video: Gemini → Crun (stub) → Pollinations
- Each provider is a small adapter with `health()`, `call()`, timeout, retry (1×), cost estimate.
- Records every call to a new `ai_provider_events` table: provider, kind, latency_ms, status, error, cost_estimate, user_id, workspace_id.
- Admin dashboard card shows per-provider success-rate, p50 latency, daily calls, current active.
- All existing AI call sites (`ai.functions.ts`, `meta.functions.ts` publishPost image gen, autopilot, chat) refactored to call the router. No direct provider URLs in components.
- **Trend Discovery** (section 11) uses router text gen + Genrenator endpoints for ideation, plus Graph `/search?type=...` and page insights for real signals. Removes hardcoded trends seed.

## Phase 4 — Autopilot upgrades (sections 4, 5)

- Existing autopilot config page gains a **Campaign Overview** dashboard: scheduled, queued, next post (countdown), last post, frequency, items remaining, ETA completion (computed from posts table).
- New mode `manual` on `autopilot_configs.mode` (enum addition migration). Manual mode UI:
  - Drag-and-drop bulk image upload to the existing `generated-post-images` bucket (or a new `manual-uploads` bucket — I'll add it).
  - Per-image caption, hashtags, scheduled_at, target page.
  - Queue table with reorder, edit, delete, bulk-schedule (spread over N days at time-of-day).
  - Writes to `posts` with `status='scheduled'`; the existing `publish-scheduled` cron picks them up.

## Phase 5 — Reels (sections 6, 7)

- New route `/_authenticated/reels` — Reel Management Center.
- Upload via SDK Resumable Upload API: `/{pageId}/video_reels` 3-step (start → transfer → finish) with `upload_phase`.
- Scheduling: store in `posts` with new `kind='reel'` column + `video_url`, picked up by the same cron.
- Analytics: `/{video_id}/video_insights` metrics: `total_video_views`, `total_video_impressions`, `total_video_reactions_by_type_total`, `total_video_avg_time_watched`, shares.
- AI Reel generation panel: router-backed; outputs concept, hook (≤3s), 15–60s script broken into scenes, caption, CTA, multiple duration presets (15s/30s/60s). Video synthesis routed through the video chain; if all video providers fail, return script+storyboard for manual recording.

## Phase 6 — Analytics, Errors, Audit, Admin (sections 14–17)

- Analytics route: real Graph insights for selected page — `page_fans`, `page_impressions`, `page_engaged_users`, `page_posts_impressions`, per-post `/insights`, best-time heatmap computed from last 90 days of posts, reel performance, messaging stats from `conversations`.
- Error Logs: `error_logs` table already exists; add filterable UI, "Retry" action that re-enqueues the original job (job_payload column added).
- Audit Logs: `audit_logs` exists; extend with categories (auth, publish, ai_failover, token_refresh, comment_reply, message_reply, manual_action). New audit UI with filters + CSV export.
- Admin Dashboard: cards for active users (7d), connected pages, scheduled/published, messages handled, comments handled, AI requests (24h), failed requests, system health (provider statuses).

## Phase 7 — Cleanup (sections 10, 18)

- Grep + remove every `mock`, `demo`, `sample`, `placeholder` data path. Replace with router/Graph queries or empty-state UI.
- Performance: query caching via TanStack Query staleTime per surface, debounced refreshes, route-level code-split already in place.
- Loading states + error boundaries on every new route.

---

## Technical notes (skip if not interested)

- **Schema migrations** (one combined migration per phase, with GRANTs):
  - `facebook_sessions(user_id pk, fb_user_id, access_token, expires_at, scopes, refreshed_at)`
  - `conversation_context(conversation_id pk, page_id, turns jsonb, updated_at)`
  - `ai_provider_events(id, provider, kind, status, latency_ms, cost_estimate, error, workspace_id, user_id, created_at)`
  - `autopilot_configs.mode` enum gains `'manual'`
  - `posts.kind` text default `'post'` (values: post, reel, story)
  - `posts.video_url`, `posts.scene_breakdown jsonb`
  - `error_logs.job_payload jsonb`
- **Secrets to register** (Phase 3 prerequisite): `GEMINI_API_KEY`, `GEMINI_MODEL`, `SHIZO_API_KEY`, `SHIZO_API_URL`, `PIXAZO_API_KEY`, `POLLINATIONS_URL`, `ABHI_API_URL`, `GENRENATOR_API_URL`, `CRUN_API_URL`. (`META_APP_SECRET` becomes unused but stays.)
- **Token refresh** uses a server fn `exchangeForLongLivedToken` calling `https://graph.facebook.com/{v}/oauth/access_token?grant_type=fb_exchange_token&client_id=2797594713950128&client_secret=$META_APP_SECRET&fb_exchange_token=<short>`. App Secret stays server-only.
- **SDK-only Graph calls** preserve the existing `facebook-sdk.ts` wrapper; we expand it with `fbGraph(path, params)` + page-token helper and stop using the server-side `meta.helpers` Graph fetcher for user-driven flows.

---

## What I need from you to start

1. Answer A (secrets handling) and B (Crun stub OK?).
2. Confirm phase order — I recommend executing Phase 1 first and pausing for you to test the auth/persistence change before moving on, since Phases 2–7 all depend on the SDK-token path being solid.

Reply "go" with answers and I'll begin Phase 1.
