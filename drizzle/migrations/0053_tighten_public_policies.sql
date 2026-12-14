DROP POLICY IF EXISTS "Allow anonymous event inserts" ON public.funnel_events;
REVOKE INSERT ON public.funnel_events FROM anon, authenticated;

DROP POLICY IF EXISTS "Allow public insert" ON public.form_submissions;
CREATE POLICY "Public submits valid application form" ON public.form_submissions
FOR INSERT TO anon, authenticated
WITH CHECK (
  char_length(btrim(name)) BETWEEN 1 AND 200
  AND char_length(btrim(phone)) BETWEEN 1 AND 40
  AND char_length(email) <= 320
  AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  AND char_length(btrim(mentorship)) BETWEEN 1 AND 200
);

DROP POLICY IF EXISTS "Signed-in users read global_settings" ON public.global_settings;
CREATE POLICY "Approved members read global_settings" ON public.global_settings
FOR SELECT TO authenticated
USING (public.is_member_approved());

CREATE OR REPLACE FUNCTION public.leads_restriction_enabled()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE((SELECT restrict_to_leads FROM public.global_settings WHERE id = 'current'), false);
$$;
REVOKE ALL ON FUNCTION public.leads_restriction_enabled() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.leads_restriction_enabled() TO authenticated, service_role;