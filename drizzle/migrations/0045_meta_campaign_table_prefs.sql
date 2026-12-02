CREATE TABLE public.student_meta_table_prefs (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('view','preset')),
  name text NOT NULL,
  columns jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, kind, name)
);
GRANT ALL ON public.student_meta_table_prefs TO service_role;
ALTER TABLE public.student_meta_table_prefs ENABLE ROW LEVEL SECURITY;