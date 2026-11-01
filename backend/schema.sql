BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.crm_admins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (email = lower(btrim(email))),
  password_hash text NOT NULL CHECK (password_hash ~ '^\$2[aby]\$[0-9]{2}\$[./A-Za-z0-9]{53}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.crm_inquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 100),
  email text NOT NULL CHECK (email = lower(btrim(email)) AND email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  phone text NOT NULL CHECK (phone ~ '^\+?[0-9() -]+$' AND char_length(regexp_replace(phone, '[^0-9]', '', 'g')) BETWEEN 7 AND 15),
  user_type text NOT NULL CHECK (user_type IN ('Parent', 'Student', 'School')),
  category text NOT NULL CHECK (category IN ('Scholarship', 'Concert', 'Admission', 'General Query')),
  message text NOT NULL CHECK (char_length(btrim(message)) BETWEEN 10 AND 2000),
  status text NOT NULL DEFAULT 'New' CHECK (status IN ('New', 'In Progress', 'Resolved')),
  assigned_admin_id uuid REFERENCES public.crm_admins(id) ON DELETE SET NULL,
  follow_up_date date,
  follow_up_outcome text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.crm_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  inquiry_id uuid NOT NULL REFERENCES public.crm_inquiries(id) ON DELETE CASCADE,
  admin_id uuid REFERENCES public.crm_admins(id) ON DELETE SET NULL,
  admin_email text NOT NULL,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.crm_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  inquiry_id uuid NOT NULL REFERENCES public.crm_inquiries(id) ON DELETE CASCADE,
  admin_id uuid REFERENCES public.crm_admins(id) ON DELETE SET NULL,
  admin_email text,
  summary text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.crm_sessions (
  jti uuid PRIMARY KEY,
  admin_id uuid NOT NULL REFERENCES public.crm_admins(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS crm_inquiries_created_idx ON public.crm_inquiries (created_at DESC);
CREATE INDEX IF NOT EXISTS crm_inquiries_category_created_idx ON public.crm_inquiries (category, created_at DESC);
CREATE INDEX IF NOT EXISTS crm_inquiries_type_created_idx ON public.crm_inquiries (user_type, created_at DESC);
CREATE INDEX IF NOT EXISTS crm_inquiries_search_idx ON public.crm_inquiries (lower(name), phone);
CREATE INDEX IF NOT EXISTS crm_notes_inquiry_created_idx ON public.crm_notes (inquiry_id, created_at DESC);
CREATE INDEX IF NOT EXISTS crm_activities_inquiry_created_idx ON public.crm_activities (inquiry_id, created_at DESC);
CREATE INDEX IF NOT EXISTS crm_sessions_expiry_idx ON public.crm_sessions (expires_at);

CREATE OR REPLACE FUNCTION public.crm_set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS crm_inquiries_updated_at ON public.crm_inquiries;
CREATE TRIGGER crm_inquiries_updated_at
BEFORE UPDATE ON public.crm_inquiries
FOR EACH ROW EXECUTE FUNCTION public.crm_set_updated_at();

ALTER TABLE public.crm_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_inquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_sessions ENABLE ROW LEVEL SECURITY;

COMMIT;
