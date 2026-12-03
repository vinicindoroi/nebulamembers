CREATE TABLE public.student_meta_automation_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  ad_account_ids text[] NOT NULL DEFAULT '{}',
  apply_to text NOT NULL CHECK (apply_to IN ('active_campaigns','paused_campaigns','all_campaigns','active_adsets','paused_adsets','active_ads','paused_ads')),
  name_filter text,
  action text NOT NULL CHECK (action IN ('activate','pause','increase_budget','decrease_budget','set_budget','increase_bid','decrease_bid','set_bid')),
  action_value numeric,
  action_value_type text CHECK (action_value_type IN ('percent','fixed')),
  action_max_budget numeric,
  action_min_budget numeric,
  action_max_bid numeric,
  action_min_bid numeric,
  condition_level text NOT NULL DEFAULT 'object' CHECK (condition_level IN ('object','dashboard')),
  period text NOT NULL DEFAULT '7d' CHECK (period IN ('today','yesterday','7d','30d')),
  frequency text NOT NULL DEFAULT '1h' CHECK (frequency IN ('15min','30min','1h','6h','daily')),
  cooldown_minutes integer NOT NULL DEFAULT 60 CHECK (cooldown_minutes >= 0),
  daily_execution_limit integer CHECK (daily_execution_limit > 0),
  active_from time,
  active_to time,
  active boolean NOT NULL DEFAULT true,
  simulation_mode boolean NOT NULL DEFAULT true,
  last_run_at timestamptz,
  next_run_at timestamptz DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_meta_automation_rules TO authenticated;
GRANT ALL ON public.student_meta_automation_rules TO service_role;
ALTER TABLE public.student_meta_automation_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "approved owner manages meta automation rules" ON public.student_meta_automation_rules FOR ALL TO authenticated
  USING (user_id = auth.uid() AND public.is_member_approved())
  WITH CHECK (user_id = auth.uid() AND public.is_member_approved());
CREATE INDEX idx_student_meta_automation_rules_user ON public.student_meta_automation_rules(user_id, created_at DESC);
CREATE INDEX idx_student_meta_automation_rules_due ON public.student_meta_automation_rules(active, next_run_at) WHERE active;

CREATE TABLE public.student_meta_automation_conditions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_id uuid NOT NULL REFERENCES public.student_meta_automation_rules(id) ON DELETE CASCADE,
  metric text NOT NULL CHECK (metric IN ('spend','cpa','roi','roas','profit','margin','cpc','budget','sales','revenue','impressions','clicks','ic','ctr','cpm','cpi')),
  operator text NOT NULL CHECK (operator IN ('gt','gte','lt','lte','eq','between')),
  value numeric NOT NULL,
  value_max numeric,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_meta_automation_conditions TO authenticated;
GRANT ALL ON public.student_meta_automation_conditions TO service_role;
ALTER TABLE public.student_meta_automation_conditions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "approved owner manages meta automation conditions" ON public.student_meta_automation_conditions FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.student_meta_automation_rules r WHERE r.id = rule_id AND r.user_id = auth.uid()) AND public.is_member_approved())
  WITH CHECK (EXISTS (SELECT 1 FROM public.student_meta_automation_rules r WHERE r.id = rule_id AND r.user_id = auth.uid()) AND public.is_member_approved());
CREATE INDEX idx_student_meta_automation_conditions_rule ON public.student_meta_automation_conditions(rule_id);

CREATE TABLE public.student_meta_automation_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_id uuid NOT NULL REFERENCES public.student_meta_automation_rules(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  executed_at timestamptz NOT NULL DEFAULT now(),
  simulated boolean NOT NULL DEFAULT true,
  objects_evaluated integer NOT NULL DEFAULT 0,
  objects_affected jsonb NOT NULL DEFAULT '[]'::jsonb,
  result text NOT NULL CHECK (result IN ('success','partial_error','error','no_match')),
  error_detail text
);
GRANT SELECT ON public.student_meta_automation_runs TO authenticated;
GRANT ALL ON public.student_meta_automation_runs TO service_role;
ALTER TABLE public.student_meta_automation_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "approved owner reads meta automation runs" ON public.student_meta_automation_runs FOR SELECT TO authenticated
  USING (user_id = auth.uid() AND public.is_member_approved());
CREATE INDEX idx_student_meta_automation_runs_rule ON public.student_meta_automation_runs(rule_id, executed_at DESC);
CREATE INDEX idx_student_meta_automation_runs_user ON public.student_meta_automation_runs(user_id, executed_at DESC);

CREATE TABLE public.student_meta_automation_settings (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  emergency_pause boolean NOT NULL DEFAULT false,
  global_daily_budget_change_limit integer CHECK (global_daily_budget_change_limit > 0),
  global_daily_bid_change_limit integer CHECK (global_daily_bid_change_limit > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_meta_automation_settings TO authenticated;
GRANT ALL ON public.student_meta_automation_settings TO service_role;
ALTER TABLE public.student_meta_automation_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "approved owner manages meta automation settings" ON public.student_meta_automation_settings FOR ALL TO authenticated
  USING (user_id = auth.uid() AND public.is_member_approved())
  WITH CHECK (user_id = auth.uid() AND public.is_member_approved());