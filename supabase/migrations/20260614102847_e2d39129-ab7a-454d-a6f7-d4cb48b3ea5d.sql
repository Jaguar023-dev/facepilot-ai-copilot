
-- Phase 2: conversation memory table + clean mock data
CREATE TABLE IF NOT EXISTS public.conversation_context (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id UUID NOT NULL REFERENCES public.pages(id) ON DELETE CASCADE,
  conversation_id TEXT NOT NULL,
  turns JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(page_id, conversation_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.conversation_context TO authenticated;
GRANT ALL ON public.conversation_context TO service_role;

ALTER TABLE public.conversation_context ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own page conversation context"
ON public.conversation_context
FOR ALL
USING (EXISTS (SELECT 1 FROM public.pages p WHERE p.id = conversation_context.page_id AND p.user_id = auth.uid()))
WITH CHECK (EXISTS (SELECT 1 FROM public.pages p WHERE p.id = conversation_context.page_id AND p.user_id = auth.uid()));

CREATE TRIGGER tr_conversation_context_touch
BEFORE UPDATE ON public.conversation_context
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Remove rows that were seeded without real Facebook IDs (mock/demo data).
DELETE FROM public.comments WHERE fb_comment_id IS NULL;
DELETE FROM public.messages WHERE fb_user_id IS NULL;
