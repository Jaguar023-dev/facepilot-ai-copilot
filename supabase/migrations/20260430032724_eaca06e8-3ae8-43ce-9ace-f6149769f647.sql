CREATE TABLE public.autopilot_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  page_id UUID NOT NULL,
  topic TEXT NOT NULL,
  tone TEXT NOT NULL DEFAULT 'friendly, on-brand, with a clear CTA',
  language TEXT NOT NULL DEFAULT 'English',
  interval_minutes INTEGER NOT NULL DEFAULT 60,
  enabled BOOLEAN NOT NULL DEFAULT true,
  last_run_at TIMESTAMPTZ,
  next_run_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT autopilot_interval_min CHECK (interval_minutes >= 5 AND interval_minutes <= 10080),
  CONSTRAINT autopilot_unique_page UNIQUE (page_id)
);

ALTER TABLE public.autopilot_configs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own autopilot"
  ON public.autopilot_configs
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER update_autopilot_updated_at
  BEFORE UPDATE ON public.autopilot_configs
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX idx_autopilot_due ON public.autopilot_configs (next_run_at) WHERE enabled = true;