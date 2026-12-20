
-- Lock down search_path on trigger function (was already set, but linter wants explicit)
ALTER FUNCTION public.touch_updated_at() SET search_path = public;

-- Revoke direct API access to internal helpers — they're only used inside RLS policies
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_workspace_member(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
