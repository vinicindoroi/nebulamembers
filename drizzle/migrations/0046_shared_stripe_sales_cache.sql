CREATE TABLE public.student_stripe_sales_cache (
 user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
 connection_version text NOT NULL,
 from_ts bigint NOT NULL,
 to_ts bigint NOT NULL,
 payload jsonb NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.student_stripe_sales_cache TO service_role;
REVOKE ALL ON public.student_stripe_sales_cache FROM anon, authenticated;
ALTER TABLE public.student_stripe_sales_cache ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.student_stripe_sales_cache IS 'Server-only shared Stripe sales snapshot; authenticated approved-owner functions enforce access.';