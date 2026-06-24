
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE public.fb_page_posts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  page_id UUID NOT NULL REFERENCES public.pages(id) ON DELETE CASCADE,
  fb_post_id TEXT NOT NULL,
  caption TEXT,
  post_type TEXT NOT NULL DEFAULT 'status',
  media_url TEXT,
  thumbnail_url TEXT,
  permalink TEXT,
  status TEXT NOT NULL DEFAULT 'published',
  published_at TIMESTAMPTZ,
  scheduled_at TIMESTAMPTZ,
  reactions INTEGER NOT NULL DEFAULT 0,
  comments_count INTEGER NOT NULL DEFAULT 0,
  shares_count INTEGER NOT NULL DEFAULT 0,
  reach INTEGER NOT NULL DEFAULT 0,
  impressions INTEGER NOT NULL DEFAULT 0,
  raw_insights JSONB NOT NULL DEFAULT '{}'::jsonb,
  hashtags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  synced_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (page_id, fb_post_id)
);
CREATE INDEX idx_fb_page_posts_user ON public.fb_page_posts(user_id);
CREATE INDEX idx_fb_page_posts_page ON public.fb_page_posts(page_id);
CREATE INDEX idx_fb_page_posts_status ON public.fb_page_posts(status);
CREATE INDEX idx_fb_page_posts_published_at ON public.fb_page_posts(published_at DESC);
CREATE INDEX idx_fb_page_posts_type ON public.fb_page_posts(post_type);
CREATE INDEX idx_fb_page_posts_caption_trgm ON public.fb_page_posts USING gin (caption gin_trgm_ops);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.fb_page_posts TO authenticated;
GRANT ALL ON public.fb_page_posts TO service_role;
ALTER TABLE public.fb_page_posts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own page posts" ON public.fb_page_posts FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER trg_fb_page_posts_updated BEFORE UPDATE ON public.fb_page_posts
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.fb_post_archive (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  page_id UUID NOT NULL REFERENCES public.pages(id) ON DELETE CASCADE,
  fb_post_id TEXT NOT NULL,
  caption TEXT,
  media_refs JSONB NOT NULL DEFAULT '{}'::jsonb,
  analytics JSONB NOT NULL DEFAULT '{}'::jsonb,
  snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  archived_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_fb_post_archive_user ON public.fb_post_archive(user_id);
CREATE INDEX idx_fb_post_archive_page ON public.fb_post_archive(page_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.fb_post_archive TO authenticated;
GRANT ALL ON public.fb_post_archive TO service_role;
ALTER TABLE public.fb_post_archive ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own archive" ON public.fb_post_archive FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.bulk_operations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  page_id UUID REFERENCES public.pages(id) ON DELETE SET NULL,
  op_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  total INTEGER NOT NULL DEFAULT 0,
  succeeded INTEGER NOT NULL DEFAULT 0,
  failed INTEGER NOT NULL DEFAULT 0,
  processed INTEGER NOT NULL DEFAULT 0,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  result JSONB NOT NULL DEFAULT '{}'::jsonb,
  error TEXT,
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_bulk_ops_user ON public.bulk_operations(user_id);
CREATE INDEX idx_bulk_ops_status ON public.bulk_operations(status);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bulk_operations TO authenticated;
GRANT ALL ON public.bulk_operations TO service_role;
ALTER TABLE public.bulk_operations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own bulk ops" ON public.bulk_operations FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER trg_bulk_ops_updated BEFORE UPDATE ON public.bulk_operations
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.bulk_operation_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  operation_id UUID NOT NULL REFERENCES public.bulk_operations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  fb_post_id TEXT NOT NULL,
  local_post_id UUID,
  status TEXT NOT NULL DEFAULT 'pending',
  error_code TEXT,
  error_message TEXT,
  retries INTEGER NOT NULL DEFAULT 0,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_bulk_items_op ON public.bulk_operation_items(operation_id);
CREATE INDEX idx_bulk_items_status ON public.bulk_operation_items(status);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bulk_operation_items TO authenticated;
GRANT ALL ON public.bulk_operation_items TO service_role;
ALTER TABLE public.bulk_operation_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own bulk items" ON public.bulk_operation_items FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

ALTER PUBLICATION supabase_realtime ADD TABLE public.bulk_operations;
ALTER PUBLICATION supabase_realtime ADD TABLE public.fb_page_posts;
