
-- ============ ENUMS ============
CREATE TYPE public.app_role AS ENUM ('admin', 'member', 'viewer');
CREATE TYPE public.post_status AS ENUM ('draft', 'pending_approval', 'scheduled', 'published', 'failed', 'rejected');
CREATE TYPE public.approval_status AS ENUM ('pending', 'approved', 'rejected', 'auto_approved');
CREATE TYPE public.risk_level AS ENUM ('low', 'medium', 'high', 'critical');
CREATE TYPE public.sentiment AS ENUM ('positive', 'neutral', 'negative', 'mixed');
CREATE TYPE public.notification_type AS ENUM ('approval_needed', 'high_risk', 'viral_opportunity', 'sentiment_spike', 'inbox_escalation', 'token_expiry', 'moderation', 'performance_win', 'system');

-- ============ PROFILES ============
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT,
  email TEXT,
  avatar_url TEXT,
  locale TEXT DEFAULT 'en',
  timezone TEXT DEFAULT 'UTC',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- ============ USER ROLES ============
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, role)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Security definer function to check roles (avoids RLS recursion)
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

-- ============ WORKSPACES ============
CREATE TABLE public.workspaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan TEXT NOT NULL DEFAULT 'free',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.workspace_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(workspace_id, user_id)
);
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;

-- Security definer to check workspace membership
CREATE OR REPLACE FUNCTION public.is_workspace_member(_user_id UUID, _workspace_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.workspace_members
    WHERE user_id = _user_id AND workspace_id = _workspace_id
  ) OR EXISTS (
    SELECT 1 FROM public.workspaces
    WHERE id = _workspace_id AND owner_id = _user_id
  )
$$;

-- ============ FACEBOOK CONNECTIONS ============
CREATE TABLE public.facebook_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id UUID REFERENCES public.workspaces(id) ON DELETE CASCADE,
  fb_user_id TEXT NOT NULL,
  fb_name TEXT,
  access_token TEXT NOT NULL,
  token_expires_at TIMESTAMPTZ,
  scopes TEXT[],
  status TEXT NOT NULL DEFAULT 'active',
  last_health_check TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.facebook_connections ENABLE ROW LEVEL SECURITY;

-- ============ PAGES ============
CREATE TABLE public.pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id UUID REFERENCES public.workspaces(id) ON DELETE CASCADE,
  connection_id UUID REFERENCES public.facebook_connections(id) ON DELETE CASCADE,
  fb_page_id TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT,
  picture_url TEXT,
  follower_count INTEGER DEFAULT 0,
  page_access_token TEXT,
  assistant_enabled BOOLEAN DEFAULT false,
  assistant_config JSONB DEFAULT '{}'::jsonb,
  primary_language TEXT DEFAULT 'en',
  supported_languages TEXT[] DEFAULT ARRAY['en'],
  posting_timezone TEXT DEFAULT 'UTC',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, fb_page_id)
);
ALTER TABLE public.pages ENABLE ROW LEVEL SECURITY;

-- ============ PAGE INTELLIGENCE ============
CREATE TABLE public.page_intelligence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id UUID NOT NULL REFERENCES public.pages(id) ON DELETE CASCADE UNIQUE,
  brand_voice JSONB DEFAULT '{}'::jsonb,
  audience_profile JSONB DEFAULT '{}'::jsonb,
  top_themes TEXT[],
  peak_hours JSONB DEFAULT '[]'::jsonb,
  tone TEXT,
  geographic_distribution JSONB DEFAULT '{}'::jsonb,
  language_distribution JSONB DEFAULT '{}'::jsonb,
  competitor_pages TEXT[],
  moderation_sensitivity TEXT DEFAULT 'medium',
  last_scanned_at TIMESTAMPTZ,
  scan_status TEXT DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.page_intelligence ENABLE ROW LEVEL SECURITY;

-- ============ POSTS ============
CREATE TABLE public.posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id UUID NOT NULL REFERENCES public.pages(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  fb_post_id TEXT,
  content TEXT NOT NULL,
  media_urls TEXT[],
  status post_status NOT NULL DEFAULT 'draft',
  language TEXT DEFAULT 'en',
  scheduled_for TIMESTAMPTZ,
  published_at TIMESTAMPTZ,
  ai_generated BOOLEAN DEFAULT false,
  ai_reasoning TEXT,
  trend_source TEXT,
  predicted_engagement NUMERIC,
  risk_score NUMERIC DEFAULT 0,
  risk_level risk_level DEFAULT 'low',
  target_audience TEXT,
  actual_engagement JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;

-- ============ COMMENTS ============
CREATE TABLE public.comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id UUID NOT NULL REFERENCES public.pages(id) ON DELETE CASCADE,
  post_id UUID REFERENCES public.posts(id) ON DELETE CASCADE,
  fb_comment_id TEXT,
  author_name TEXT,
  author_fb_id TEXT,
  content TEXT NOT NULL,
  language TEXT,
  sentiment sentiment,
  intent TEXT,
  is_spam BOOLEAN DEFAULT false,
  is_hidden BOOLEAN DEFAULT false,
  ai_draft_reply TEXT,
  ai_confidence NUMERIC,
  risk_level risk_level DEFAULT 'low',
  replied_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;

-- ============ MESSAGES ============
CREATE TABLE public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id UUID NOT NULL REFERENCES public.pages(id) ON DELETE CASCADE,
  conversation_id TEXT NOT NULL,
  fb_user_id TEXT,
  user_name TEXT,
  direction TEXT NOT NULL,
  content TEXT NOT NULL,
  language TEXT,
  sentiment sentiment,
  intent TEXT,
  urgency TEXT DEFAULT 'normal',
  ai_handled BOOLEAN DEFAULT false,
  needs_human BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

-- ============ APPROVALS ============
CREATE TABLE public.approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id UUID NOT NULL REFERENCES public.pages(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL,
  payload JSONB NOT NULL,
  ai_reasoning TEXT,
  confidence NUMERIC,
  risk_level risk_level NOT NULL DEFAULT 'medium',
  status approval_status NOT NULL DEFAULT 'pending',
  reviewed_by UUID REFERENCES auth.users(id),
  reviewed_at TIMESTAMPTZ,
  reviewer_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.approvals ENABLE ROW LEVEL SECURITY;

-- ============ AI ACTIONS ============
CREATE TABLE public.ai_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id UUID REFERENCES public.pages(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL,
  description TEXT,
  input JSONB,
  output JSONB,
  confidence NUMERIC,
  source TEXT,
  approval_state TEXT,
  outcome TEXT,
  user_override BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.ai_actions ENABLE ROW LEVEL SECURITY;

-- ============ AUDIT LOGS ============
CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  page_id UUID REFERENCES public.pages(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  description TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ============ NOTIFICATIONS ============
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type notification_type NOT NULL,
  title TEXT NOT NULL,
  body TEXT,
  link TEXT,
  read BOOLEAN DEFAULT false,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- ============ TRENDS ============
CREATE TABLE public.trends (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id UUID REFERENCES public.pages(id) ON DELETE CASCADE,
  topic TEXT NOT NULL,
  description TEXT,
  category TEXT,
  region TEXT,
  language TEXT DEFAULT 'en',
  relevance_score NUMERIC DEFAULT 0,
  velocity NUMERIC DEFAULT 0,
  source TEXT,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.trends ENABLE ROW LEVEL SECURITY;

-- ============ RLS POLICIES ============

-- profiles
CREATE POLICY "Users view own profile" ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "Users insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "Admins view all profiles" ON public.profiles FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

-- user_roles
CREATE POLICY "Users view own roles" ON public.user_roles FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins manage roles" ON public.user_roles FOR ALL USING (public.has_role(auth.uid(), 'admin'));

-- workspaces
CREATE POLICY "Members view workspace" ON public.workspaces FOR SELECT USING (public.is_workspace_member(auth.uid(), id));
CREATE POLICY "Owner manages workspace" ON public.workspaces FOR ALL USING (auth.uid() = owner_id);
CREATE POLICY "Users create workspace" ON public.workspaces FOR INSERT WITH CHECK (auth.uid() = owner_id);

-- workspace_members
CREATE POLICY "Members view membership" ON public.workspace_members FOR SELECT USING (auth.uid() = user_id OR public.is_workspace_member(auth.uid(), workspace_id));
CREATE POLICY "Owner manages members" ON public.workspace_members FOR ALL USING (
  EXISTS (SELECT 1 FROM public.workspaces WHERE id = workspace_id AND owner_id = auth.uid())
);

-- facebook_connections (user owns)
CREATE POLICY "Users manage own FB connections" ON public.facebook_connections FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- pages
CREATE POLICY "Users manage own pages" ON public.pages FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- page_intelligence
CREATE POLICY "Users view own page intelligence" ON public.page_intelligence FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.pages WHERE id = page_id AND user_id = auth.uid())
);
CREATE POLICY "Users update own page intelligence" ON public.page_intelligence FOR ALL USING (
  EXISTS (SELECT 1 FROM public.pages WHERE id = page_id AND user_id = auth.uid())
) WITH CHECK (
  EXISTS (SELECT 1 FROM public.pages WHERE id = page_id AND user_id = auth.uid())
);

-- posts
CREATE POLICY "Users manage own posts" ON public.posts FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- comments
CREATE POLICY "Users view own page comments" ON public.comments FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.pages WHERE id = page_id AND user_id = auth.uid())
);
CREATE POLICY "Users update own page comments" ON public.comments FOR UPDATE USING (
  EXISTS (SELECT 1 FROM public.pages WHERE id = page_id AND user_id = auth.uid())
);
CREATE POLICY "Users insert page comments" ON public.comments FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM public.pages WHERE id = page_id AND user_id = auth.uid())
);

-- messages
CREATE POLICY "Users view own page messages" ON public.messages FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.pages WHERE id = page_id AND user_id = auth.uid())
);
CREATE POLICY "Users insert page messages" ON public.messages FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM public.pages WHERE id = page_id AND user_id = auth.uid())
);

-- approvals
CREATE POLICY "Users manage own approvals" ON public.approvals FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ai_actions
CREATE POLICY "Users view own AI actions" ON public.ai_actions FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert AI actions" ON public.ai_actions FOR INSERT WITH CHECK (auth.uid() = user_id);

-- audit_logs
CREATE POLICY "Users view own audit logs" ON public.audit_logs FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own audit logs" ON public.audit_logs FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admins view all audit logs" ON public.audit_logs FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

-- notifications
CREATE POLICY "Users view own notifications" ON public.notifications FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users update own notifications" ON public.notifications FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users insert own notifications" ON public.notifications FOR INSERT WITH CHECK (auth.uid() = user_id);

-- trends
CREATE POLICY "Users view own page trends" ON public.trends FOR SELECT USING (
  page_id IS NULL OR EXISTS (SELECT 1 FROM public.pages WHERE id = page_id AND user_id = auth.uid())
);
CREATE POLICY "Users insert page trends" ON public.trends FOR INSERT WITH CHECK (
  page_id IS NULL OR EXISTS (SELECT 1 FROM public.pages WHERE id = page_id AND user_id = auth.uid())
);

-- ============ TRIGGERS ============

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

CREATE TRIGGER tr_profiles_touch BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER tr_workspaces_touch BEFORE UPDATE ON public.workspaces FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER tr_fb_conn_touch BEFORE UPDATE ON public.facebook_connections FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER tr_pages_touch BEFORE UPDATE ON public.pages FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER tr_page_int_touch BEFORE UPDATE ON public.page_intelligence FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER tr_posts_touch BEFORE UPDATE ON public.posts FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Auto-create profile + role + default workspace on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_workspace_id UUID;
BEGIN
  INSERT INTO public.profiles (id, email, display_name, avatar_url)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data->>'avatar_url'
  );

  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'member');

  INSERT INTO public.workspaces (name, owner_id)
  VALUES (COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)) || '''s Workspace', NEW.id)
  RETURNING id INTO new_workspace_id;

  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  VALUES (new_workspace_id, NEW.id, 'owner');

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============ INDEXES ============
CREATE INDEX idx_pages_user ON public.pages(user_id);
CREATE INDEX idx_posts_page ON public.posts(page_id);
CREATE INDEX idx_posts_status ON public.posts(status);
CREATE INDEX idx_comments_page ON public.comments(page_id);
CREATE INDEX idx_messages_page ON public.messages(page_id);
CREATE INDEX idx_messages_conv ON public.messages(conversation_id);
CREATE INDEX idx_approvals_user_status ON public.approvals(user_id, status);
CREATE INDEX idx_notifications_user_read ON public.notifications(user_id, read);
CREATE INDEX idx_audit_user ON public.audit_logs(user_id);
CREATE INDEX idx_ai_actions_user ON public.ai_actions(user_id);
CREATE INDEX idx_trends_page ON public.trends(page_id);
