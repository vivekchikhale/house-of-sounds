-- Supabase-managed copy of the account/profile/private-archive baseline.
-- The Supabase migration history in this directory is the backend schema source of truth.

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_reserved_username(name text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT name = ANY (ARRAY['you','me','admin','house','houseofsounds','guest','mara.vinyl','sundayloud','support','root','system']);
$$;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9][a-z0-9._]{2,19}$'),
  display_name text NOT NULL DEFAULT '' CHECK (char_length(display_name) <= 40),
  bio text NOT NULL DEFAULT '' CHECK (char_length(bio) <= 160),
  avatar_url text,
  is_private boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Listeners read public profiles and their own" ON public.profiles
  FOR SELECT TO authenticated USING (is_private = false OR id = (select auth.uid()));
CREATE POLICY "Listeners edit their own profile" ON public.profiles
  FOR UPDATE TO authenticated USING (id = (select auth.uid())) WITH CHECK (id = (select auth.uid()) AND NOT public.is_reserved_username(username));
CREATE TRIGGER profiles_set_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.user_data (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  key text NOT NULL CHECK (key ~ '^hos-[a-z-]{1,32}$'),
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, key),
  CHECK (pg_column_size(value) < 2000000)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_data TO authenticated;
GRANT ALL ON public.user_data TO service_role;
ALTER TABLE public.user_data ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read their data" ON public.user_data FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Owners add their data" ON public.user_data FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners change their data" ON public.user_data FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners remove their data" ON public.user_data FOR DELETE TO authenticated USING (user_id = (select auth.uid()));
CREATE TRIGGER user_data_set_updated_at BEFORE UPDATE ON public.user_data
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.username_available(candidate text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT lower(candidate) ~ '^[a-z0-9][a-z0-9._]{2,19}$'
    AND NOT public.is_reserved_username(lower(candidate))
    AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE username = lower(candidate));
$$;
REVOKE EXECUTE ON FUNCTION public.username_available(text) FROM public;
GRANT EXECUTE ON FUNCTION public.username_available(text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  wanted text := lower(coalesce(NEW.raw_user_meta_data->>'username', ''));
  base text;
  handle text;
  shown text := left(btrim(coalesce(NEW.raw_user_meta_data->>'name', NEW.raw_user_meta_data->>'full_name', '')), 40);
  tries int := 0;
BEGIN
  IF wanted ~ '^[a-z0-9][a-z0-9._]{2,19}$' THEN
    base := wanted;
  ELSE
    base := regexp_replace(lower(split_part(coalesce(NEW.email, ''), '@', 1)), '[^a-z0-9._]', '', 'g');
    base := regexp_replace(base, '^[._]+', '');
    IF char_length(base) < 3 THEN base := 'listener'; END IF;
    base := left(base, 14);
  END IF;
  handle := base;
  WHILE public.is_reserved_username(handle) OR EXISTS (SELECT 1 FROM public.profiles WHERE username = handle) LOOP
    tries := tries + 1;
    handle := left(base, 14) || floor(random() * 90000 + 10000)::int::text;
    EXIT WHEN tries > 20;
  END LOOP;
  IF shown = '' THEN shown := handle; END IF;
  INSERT INTO public.profiles (id, username, display_name) VALUES (NEW.id, handle, shown)
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
