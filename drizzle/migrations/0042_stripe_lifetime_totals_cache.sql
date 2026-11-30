CREATE TABLE public.stripe_lifetime_totals (
  user_id uuid PRIMARY KEY,
  currency text NOT NULL,
  revenue bigint NOT NULL DEFAULT 0,
  orders integer NOT NULL DEFAULT 0,
  livemode boolean NOT NULL DEFAULT true,
  through_ts bigint NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.stripe_lifetime_totals TO authenticated;
GRANT ALL ON public.stripe_lifetime_totals TO service_role;

ALTER TABLE public.stripe_lifetime_totals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners can read their own lifetime totals"
ON public.stripe_lifetime_totals FOR SELECT TO authenticated
USING (auth.uid() = user_id);