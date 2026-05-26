
REVOKE SELECT (access_token) ON public.facebook_connections FROM anon, authenticated;
REVOKE SELECT (page_access_token) ON public.pages FROM anon, authenticated;
REVOKE SELECT (meta_app_secret, meta_webhook_verify_token) ON public.integration_credentials FROM anon, authenticated;

DROP POLICY IF EXISTS "Users view own page trends" ON public.trends;
DROP POLICY IF EXISTS "Users insert page trends" ON public.trends;

CREATE POLICY "Users view own page trends"
  ON public.trends FOR SELECT
  USING (
    page_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.pages
      WHERE pages.id = trends.page_id AND pages.user_id = auth.uid()
    )
  );

CREATE POLICY "Users insert page trends"
  ON public.trends FOR INSERT
  WITH CHECK (
    page_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.pages
      WHERE pages.id = trends.page_id AND pages.user_id = auth.uid()
    )
  );

ALTER TABLE IF EXISTS realtime.messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Deny all realtime broadcast" ON realtime.messages;
CREATE POLICY "Deny all realtime broadcast"
  ON realtime.messages FOR SELECT
  TO authenticated, anon
  USING (false);

DROP POLICY IF EXISTS "Only admins insert roles" ON public.user_roles;
CREATE POLICY "Only admins insert roles"
  ON public.user_roles AS RESTRICTIVE FOR INSERT
  TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS "Only admins modify roles" ON public.user_roles;
CREATE POLICY "Only admins modify roles"
  ON public.user_roles AS RESTRICTIVE FOR UPDATE
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS "Only admins delete roles" ON public.user_roles;
CREATE POLICY "Only admins delete roles"
  ON public.user_roles AS RESTRICTIVE FOR DELETE
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));
