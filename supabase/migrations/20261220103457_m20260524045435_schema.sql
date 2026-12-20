
CREATE TABLE public.fb_groups (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  workspace_id UUID,
  name TEXT NOT NULL,
  country TEXT,
  category TEXT,
  fb_url TEXT NOT NULL,
  notes TEXT,
  joined BOOLEAN NOT NULL DEFAULT false,
  is_admin BOOLEAN NOT NULL DEFAULT false,
  member_count INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.fb_groups ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own groups" ON public.fb_groups
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX idx_fb_groups_user ON public.fb_groups(user_id);
CREATE INDEX idx_fb_groups_country ON public.fb_groups(country);

CREATE TRIGGER trg_fb_groups_updated
  BEFORE UPDATE ON public.fb_groups
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.group_post_drafts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  group_id UUID NOT NULL REFERENCES public.fb_groups(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  scheduled_for TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'draft',
  posted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.group_post_drafts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own group drafts" ON public.group_post_drafts
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX idx_group_drafts_user ON public.group_post_drafts(user_id);
CREATE INDEX idx_group_drafts_group ON public.group_post_drafts(group_id);
CREATE INDEX idx_group_drafts_sched ON public.group_post_drafts(scheduled_for);

CREATE TRIGGER trg_group_drafts_updated
  BEFORE UPDATE ON public.group_post_drafts
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
