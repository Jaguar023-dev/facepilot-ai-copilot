# Content Manager Module — Build Plan

A large enterprise module. I'll ship it in **4 phases** so each is testable before the next. Confirm phasing and I start Phase 1.

## Scope guardrails
- Works only on Facebook **Pages** connected via the Settings "Continue with Facebook" SDK flow (reuses `pages.page_access_token` + `facebook_sessions`).
- Never touches personal profiles. Every action revalidates token + `pages_manage_posts` / `pages_read_engagement` before calling Graph API.
- All write actions go through audited server functions (`createServerFn` + `requireSupabaseAuth`).

---

## Phase 1 — Sync engine + data model
**DB migration** (new tables, RLS scoped to workspace):
- `fb_page_posts` — fb_post_id, page_id, workspace_id, caption, post_type (photo/video/reel/text/link), media_url, thumbnail_url, permalink, status (published/scheduled/draft/archived/deleted), published_at, scheduled_at, reactions, comments_count, shares_count, reach, impressions, raw_insights jsonb, synced_at.
- `fb_post_archive` — snapshot of archived posts (caption, media refs, analytics).
- `content_library_items` — unifies fb posts / AI drafts / scheduled / archived.
- `bulk_operations` — id, type (delete/duplicate/archive/repost/analyze), status, total, succeeded, failed, started_at, finished_at, payload, user_id.
- `bulk_operation_items` — per-post status, error_code, error_message, retries.

**Server functions** (`src/lib/content-manager.functions.ts`):
- `syncPagePosts({ pageId, since? })` — pulls `/{pageId}/posts` + `/insights` in batches, upserts.
- Cron: `/api/public/hooks/content-sync` every 15 min → syncs each connected page incrementally.
- Realtime channel for post row updates.

## Phase 2 — Content Manager UI (read + filter + search)
Route: `src/routes/_authenticated/content-manager.tsx`
- Active page selector (reuses `useActivePage`).
- Filter bar: date presets (today / yesterday / 7d / 30d / 90d / YTD / custom range) + type chips (image/video/reel/text/scheduled/draft/published/archived).
- Search: caption keywords, post id, hashtag, content type.
- View toggle: **Table / Grid / Timeline**, all virtualized (`@tanstack/react-virtual`) for thousands of rows.
- Row shows preview, caption, date, reactions/comments/shares, reach, impressions, status badge.
- Pagination + infinite scroll via TanStack Query `useInfiniteQuery`.

## Phase 3 — Selection, bulk actions, safe delete
- Selection: per-row, page-select-all, "select all matching filter" (server-side id list).
- Bulk actions panel: **Delete / Export (CSV+JSON) / Duplicate / Schedule repost / AI analyze / Archive**.
- **Safe delete modal**: shows count → warning → type `DELETE` → Final Delete.
- **Progress tracker** (`bulk_operations` row, polled every 2s): "Deleting post N of M", progress bar, success/failure counts, ETA, Pause / Cancel / Retry-failed.
- **Failed deletion handler**: per-item retry with exponential backoff, logs error_code + raw FB response.
- Background processing via cron worker `/api/public/hooks/bulk-worker` (30s tick) that drains queued `bulk_operations` with rate-limit awareness (FB 200 calls/hour/user budget).

## Phase 4 — Editor, duplication, archive, AI insights, library
- **Post editor** dialog: edit caption / hashtags / CTA / replace media (Graph `POST /{post-id}`), re-sync after.
- **Duplicate**: repost now, schedule, or open in Content Studio for edits.
- **Archive**: copies row to `fb_post_archive`, marks status archived; restore + reuse.
- **AI analysis** (Lovable AI gemini-2.5-flash): top topics, best posting times, audience interests, engagement patterns, viral indicators → rendered as insights card.
- **Content Library** route: unified view across FB posts / AI drafts / scheduled / archived with search/filter/clone.
- **Permissions validation** helper called before every write: checks token expiry from `facebook_sessions`, page token presence, required scope; on failure shows reconnect CTA pointing to Settings.
- **Audit logs**: every action writes to existing `audit_logs` table (actor, page, action, target post_id, result, metadata).

---

## Technical notes
- Reuses existing `pages`, `facebook_sessions`, `audit_logs`, `useActivePage`, FB SDK helpers.
- All Graph calls server-side using stored `page_access_token` (no client SDK writes).
- RLS: every new table scoped via `is_workspace_member(auth.uid(), workspace_id)`.
- Rate limiting: chunked 50/req, 1s spacing between bulk batches, automatic backoff on FB `#17` / `#613`.

Reply **"go"** to start Phase 1 (migration + sync engine), or tell me which phase to start with / skip.
