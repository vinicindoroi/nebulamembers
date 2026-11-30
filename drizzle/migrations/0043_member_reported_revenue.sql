CREATE TABLE public.member_reported_revenue (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount_brl numeric(18,2) NOT NULL CHECK (amount_brl >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.member_reported_revenue TO authenticated;
GRANT ALL ON public.member_reported_revenue TO service_role;
ALTER TABLE public.member_reported_revenue ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Approved owner reads reported revenue" ON public.member_reported_revenue FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()) AND public.is_member_approved());
INSERT INTO public.member_reported_revenue (user_id, amount_brl) VALUES ('2be34cbd-88f6-4a35-88df-ccf15f2060fb', 12567128.00);