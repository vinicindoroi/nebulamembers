CREATE TABLE public.mailmkt_configs (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  resend_api_key text NOT NULL DEFAULT '',
  default_from_name text NOT NULL DEFAULT '',
  default_from_email text NOT NULL DEFAULT '',
  default_reply_to text NOT NULL DEFAULT '',
  webhook_secret text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.mailmkt_configs TO authenticated;
GRANT ALL ON public.mailmkt_configs TO service_role;
ALTER TABLE public.mailmkt_configs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "approved owner manages mailmkt config" ON public.mailmkt_configs
  FOR ALL TO authenticated
  USING (user_id = auth.uid() AND public.is_member_approved())
  WITH CHECK (user_id = auth.uid() AND public.is_member_approved());

CREATE TABLE public.mailmkt_flows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  trigger_type text NOT NULL DEFAULT 'webhook' CHECK (trigger_type IN ('webhook','manual','stripe_paid','stripe_abandoned','form_submit')),
  trigger_event text NOT NULL DEFAULT 'lead.created',
  active boolean NOT NULL DEFAULT false,
  nodes jsonb NOT NULL DEFAULT '[]'::jsonb,
  edges jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.mailmkt_flows TO authenticated;
GRANT ALL ON public.mailmkt_flows TO service_role;
ALTER TABLE public.mailmkt_flows ENABLE ROW LEVEL SECURITY;
CREATE POLICY "approved owner manages mailmkt flows" ON public.mailmkt_flows
  FOR ALL TO authenticated
  USING (user_id = auth.uid() AND public.is_member_approved())
  WITH CHECK (user_id = auth.uid() AND public.is_member_approved());
CREATE INDEX mailmkt_flows_user_idx ON public.mailmkt_flows (user_id, updated_at DESC);

CREATE TABLE public.mailmkt_enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  flow_id uuid NOT NULL REFERENCES public.mailmkt_flows(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_email text NOT NULL,
  recipient_name text NOT NULL DEFAULT '',
  variables jsonb NOT NULL DEFAULT '{}'::jsonb,
  current_node_id text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','waiting','completed','failed','cancelled')),
  next_run_at timestamptz NOT NULL DEFAULT now(),
  steps_executed integer NOT NULL DEFAULT 0,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.mailmkt_enrollments TO authenticated;
GRANT ALL ON public.mailmkt_enrollments TO service_role;
ALTER TABLE public.mailmkt_enrollments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "approved owner manages mailmkt enrollments" ON public.mailmkt_enrollments
  FOR ALL TO authenticated
  USING (user_id = auth.uid() AND public.is_member_approved())
  WITH CHECK (user_id = auth.uid() AND public.is_member_approved());
CREATE INDEX mailmkt_enrollments_due_idx ON public.mailmkt_enrollments (next_run_at) WHERE status IN ('active','waiting');
CREATE INDEX mailmkt_enrollments_flow_idx ON public.mailmkt_enrollments (flow_id, created_at DESC);

CREATE TABLE public.mailmkt_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  flow_id uuid REFERENCES public.mailmkt_flows(id) ON DELETE SET NULL,
  enrollment_id uuid REFERENCES public.mailmkt_enrollments(id) ON DELETE SET NULL,
  recipient_email text NOT NULL,
  subject text NOT NULL DEFAULT '',
  step_label text,
  resend_id text,
  ok boolean NOT NULL,
  status_code integer,
  source text NOT NULL DEFAULT 'flow',
  error text,
  sent_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, DELETE ON public.mailmkt_logs TO authenticated;
GRANT ALL ON public.mailmkt_logs TO service_role;
ALTER TABLE public.mailmkt_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "approved owner reads mailmkt logs" ON public.mailmkt_logs
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() AND public.is_member_approved());
CREATE POLICY "approved owner deletes mailmkt logs" ON public.mailmkt_logs
  FOR DELETE TO authenticated
  USING (user_id = auth.uid() AND public.is_member_approved());
CREATE INDEX mailmkt_logs_user_idx ON public.mailmkt_logs (user_id, sent_at DESC);
CREATE INDEX mailmkt_logs_flow_idx ON public.mailmkt_logs (flow_id, sent_at DESC);
