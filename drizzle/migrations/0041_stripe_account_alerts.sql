CREATE TABLE public.student_stripe_alerts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 code text NOT NULL,
 title text NOT NULL,
 message text NOT NULL,
 active boolean NOT NULL DEFAULT true,
 first_seen_at timestamptz NOT NULL DEFAULT now(),
 last_seen_at timestamptz NOT NULL DEFAULT now(),
 resolved_at timestamptz
);
GRANT SELECT ON public.student_stripe_alerts TO authenticated;
GRANT ALL ON public.student_stripe_alerts TO service_role;
ALTER TABLE public.student_stripe_alerts ENABLE ROW LEVEL SECURITY;
CREATE POLICY stripe_alerts_owner_read ON public.student_stripe_alerts FOR SELECT TO authenticated USING (user_id = auth.uid() AND public.is_member_approved());
CREATE UNIQUE INDEX stripe_alerts_active_unique ON public.student_stripe_alerts(user_id, code) WHERE active;
ALTER TABLE public.student_stripe_connections ADD COLUMN monitor_checked_at timestamptz;
CREATE OR REPLACE FUNCTION public.notify_stripe_alert() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 INSERT INTO public.notifications(title, content, audience, recipient_id, sent_at) VALUES(NEW.title, NEW.message, 'all', NEW.user_id, now());
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.notify_stripe_alert() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER stripe_alert_notification AFTER INSERT ON public.student_stripe_alerts FOR EACH ROW EXECUTE FUNCTION public.notify_stripe_alert();