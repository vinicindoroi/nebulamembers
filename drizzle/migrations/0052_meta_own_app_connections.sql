ALTER TABLE public.student_meta_connections ADD COLUMN app_id text;
ALTER TABLE public.student_meta_connections ADD COLUMN app_secret_ciphertext text;
ALTER TABLE public.student_meta_connections ADD COLUMN can_manage boolean NOT NULL DEFAULT true;
ALTER TABLE public.student_meta_connections ALTER COLUMN expires_at DROP NOT NULL;