ALTER TABLE public.student_meta_connections ADD COLUMN id uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE public.student_meta_connections ADD COLUMN facebook_user_id text NOT NULL DEFAULT 'legacy';
ALTER TABLE public.student_meta_connections DROP CONSTRAINT student_meta_connections_pkey;
ALTER TABLE public.student_meta_connections ADD PRIMARY KEY (id);
ALTER TABLE public.student_meta_connections ADD CONSTRAINT student_meta_connections_user_fb UNIQUE (user_id, facebook_user_id);
CREATE TABLE public.student_meta_account_settings (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  account_id text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  PRIMARY KEY (user_id, account_id)
);
GRANT ALL ON public.student_meta_account_settings TO service_role;
ALTER TABLE public.student_meta_account_settings ENABLE ROW LEVEL SECURITY;