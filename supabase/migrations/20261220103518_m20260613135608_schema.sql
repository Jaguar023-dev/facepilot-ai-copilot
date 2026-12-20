
-- Phase 1: Facebook session storage for SDK-based auth with long-lived token persistence
CREATE TABLE IF NOT EXISTS public.facebook_sessions (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  fb_user_id text NOT NULL,
  access_token text NOT NULL,
  token_type text NOT NULL DEFAULT 'long_lived',
  expires_at timestamptz,
  granted_scopes text[] NOT NULL DEFAULT '{}',
  last_refreshed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.facebook_sessions TO authenticated;
GRANT ALL ON public.facebook_sessions TO service_role;

ALTER TABLE public.facebook_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their own FB session"
ON public.facebook_sessions
FOR ALL
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER facebook_sessions_touch
BEFORE UPDATE ON public.facebook_sessions
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Augment existing facebook_connections for per-page token freshness tracking (idempotent)
ALTER TABLE public.facebook_connections
  ADD COLUMN IF NOT EXISTS page_token_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_refreshed_at timestamptz;
