-- Shared listener profiles, diary posts, follows, reactions, comments,
-- moderation controls, notifications and private avatar storage.

CREATE SCHEMA IF NOT EXISTS hos_private;
REVOKE ALL ON SCHEMA hos_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA hos_private TO authenticated;

CREATE TABLE public.community_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  source_key text CHECK (source_key IS NULL OR char_length(source_key) <= 160),
  kind text NOT NULL CHECK (kind IN ('album', 'song', 'review', 'collection', 'path')),
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object' AND pg_column_size(payload) <= 200000),
  body text NOT NULL DEFAULT '' CHECK (char_length(body) <= 2000),
  rating numeric(2,1) CHECK (rating IS NULL OR (rating >= 0.5 AND rating <= 5 AND rating * 2 = trunc(rating * 2))),
  listened_on date,
  visibility text NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'followers', 'private')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (author_id, source_key)
);
CREATE INDEX community_posts_feed_idx ON public.community_posts (created_at DESC, id DESC);
CREATE INDEX community_posts_author_idx ON public.community_posts (author_id, created_at DESC);
CREATE INDEX community_posts_visibility_idx ON public.community_posts (visibility, created_at DESC);
CREATE TRIGGER community_posts_set_updated_at BEFORE UPDATE ON public.community_posts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.follows (
  follower_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  following_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'accepted' CHECK (status IN ('pending', 'accepted', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, following_id),
  CHECK (follower_id <> following_id)
);
CREATE INDEX follows_following_idx ON public.follows (following_id, status, created_at DESC);

CREATE TABLE public.post_likes (
  post_id uuid NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);
CREATE INDEX post_likes_user_idx ON public.post_likes (user_id, created_at DESC);

CREATE TABLE public.post_reactions (
  post_id uuid NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reaction text NOT NULL CHECK (reaction IN ('love', 'fire', 'mind', 'repeat', 'skip')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);
CREATE INDEX post_reactions_user_idx ON public.post_reactions (user_id, created_at DESC);
CREATE TRIGGER post_reactions_set_updated_at BEFORE UPDATE ON public.post_reactions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.community_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  parent_id uuid,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (post_id, id),
  FOREIGN KEY (post_id, parent_id) REFERENCES public.community_comments(post_id, id) ON DELETE CASCADE
);
CREATE INDEX community_comments_post_idx ON public.community_comments (post_id, created_at, id);
CREATE INDEX community_comments_author_idx ON public.community_comments (author_id, created_at DESC);

CREATE TABLE public.saved_posts (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  post_id uuid NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, post_id)
);
CREATE INDEX saved_posts_post_idx ON public.saved_posts (post_id, created_at DESC);

CREATE TABLE public.user_blocks (
  blocker_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
CREATE INDEX user_blocks_blocked_idx ON public.user_blocks (blocked_id, blocker_id);

CREATE TABLE public.user_mutes (
  muter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  muted_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (muter_id, muted_id),
  CHECK (muter_id <> muted_id)
);

CREATE TABLE public.community_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  post_id uuid REFERENCES public.community_posts(id) ON DELETE CASCADE,
  comment_id uuid REFERENCES public.community_comments(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (reason IN ('spam', 'harassment', 'privacy', 'other')),
  details text NOT NULL DEFAULT '' CHECK (char_length(details) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((post_id IS NOT NULL) <> (comment_id IS NOT NULL))
);
CREATE INDEX community_reports_created_idx ON public.community_reports (created_at DESC);

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('follow', 'follow_request', 'like', 'comment', 'reply')),
  post_id uuid REFERENCES public.community_posts(id) ON DELETE CASCADE,
  comment_id uuid REFERENCES public.community_comments(id) ON DELETE CASCADE,
  follower_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  CHECK (recipient_id <> actor_id)
);
CREATE INDEX notifications_inbox_idx ON public.notifications (recipient_id, read_at, created_at DESC);

CREATE TABLE hos_private.community_write_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('post', 'comment')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX community_write_events_user_idx ON hos_private.community_write_events (user_id, kind, created_at DESC);
ALTER TABLE hos_private.community_write_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON hos_private.community_write_events FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION hos_private.is_blocked(p_first uuid, p_second uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_blocks b
    WHERE (b.blocker_id = p_first AND b.blocked_id = p_second)
       OR (b.blocker_id = p_second AND b.blocked_id = p_first)
  );
$$;

CREATE OR REPLACE FUNCTION hos_private.is_following(p_follower uuid, p_following uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.follows f
    WHERE f.follower_id = p_follower AND f.following_id = p_following AND f.status = 'accepted'
  );
$$;

CREATE OR REPLACE FUNCTION hos_private.can_view_post(p_post_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.community_posts p
    JOIN public.profiles author ON author.id = p.author_id
    WHERE p.id = p_post_id
      AND (
        p.author_id = (SELECT auth.uid())
        OR (
          NOT hos_private.is_blocked((SELECT auth.uid()), p.author_id)
          AND (
            (p.visibility = 'public' AND (NOT author.is_private OR hos_private.is_following((SELECT auth.uid()), p.author_id)))
            OR (p.visibility = 'followers' AND hos_private.is_following((SELECT auth.uid()), p.author_id))
          )
        )
      )
  );
$$;

GRANT EXECUTE ON FUNCTION hos_private.is_blocked(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION hos_private.is_following(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION hos_private.can_view_post(uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION hos_private.is_blocked(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION hos_private.is_following(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION hos_private.can_view_post(uuid) FROM PUBLIC, anon;

DROP POLICY IF EXISTS "Listeners read public profiles and their own" ON public.profiles;
CREATE POLICY profiles_visible_to_listeners ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR (
      NOT hos_private.is_blocked((SELECT auth.uid()), id)
      AND (NOT is_private OR hos_private.is_following((SELECT auth.uid()), id))
    )
  );

ALTER TABLE public.community_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_mutes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON public.community_posts TO authenticated;
GRANT UPDATE (payload, body, rating, listened_on, visibility) ON public.community_posts TO authenticated;
GRANT SELECT, DELETE ON public.follows TO authenticated;
GRANT INSERT (follower_id, following_id) ON public.follows TO authenticated;
GRANT UPDATE (status) ON public.follows TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.post_likes TO authenticated;
GRANT SELECT, INSERT, UPDATE (reaction), DELETE ON public.post_reactions TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.community_comments TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.saved_posts TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.user_blocks TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.user_mutes TO authenticated;
GRANT SELECT, INSERT ON public.community_reports TO authenticated;
GRANT SELECT ON public.notifications TO authenticated;
GRANT UPDATE (read_at) ON public.notifications TO authenticated;

CREATE POLICY community_posts_visible ON public.community_posts
  FOR SELECT TO authenticated USING ((SELECT hos_private.can_view_post(id)));
CREATE POLICY community_posts_create_own ON public.community_posts
  FOR INSERT TO authenticated WITH CHECK (author_id = (SELECT auth.uid()));
CREATE POLICY community_posts_edit_own ON public.community_posts
  FOR UPDATE TO authenticated USING (author_id = (SELECT auth.uid()))
  WITH CHECK (author_id = (SELECT auth.uid()));
CREATE POLICY community_posts_delete_own ON public.community_posts
  FOR DELETE TO authenticated USING (author_id = (SELECT auth.uid()));

CREATE POLICY follows_read_participating ON public.follows
  FOR SELECT TO authenticated USING (follower_id = (SELECT auth.uid()) OR following_id = (SELECT auth.uid()));
CREATE POLICY follows_create_self ON public.follows
  FOR INSERT TO authenticated WITH CHECK (follower_id = (SELECT auth.uid()) AND follower_id <> following_id);
CREATE POLICY follows_respond_to_request ON public.follows
  FOR UPDATE TO authenticated USING (following_id = (SELECT auth.uid()) AND status = 'pending')
  WITH CHECK (following_id = (SELECT auth.uid()) AND status IN ('accepted', 'rejected'));
CREATE POLICY follows_remove_participating ON public.follows
  FOR DELETE TO authenticated USING (follower_id = (SELECT auth.uid()) OR following_id = (SELECT auth.uid()));

CREATE POLICY post_likes_read_visible ON public.post_likes
  FOR SELECT TO authenticated USING ((SELECT hos_private.can_view_post(post_id)));
CREATE POLICY post_likes_add_visible ON public.post_likes
  FOR INSERT TO authenticated WITH CHECK (
    user_id = (SELECT auth.uid())
    AND (SELECT hos_private.can_view_post(post_id))
    AND EXISTS (SELECT 1 FROM public.community_posts p WHERE p.id = post_id AND p.author_id <> (SELECT auth.uid()))
  );
CREATE POLICY post_likes_remove_own ON public.post_likes
  FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE POLICY post_reactions_read_visible ON public.post_reactions
  FOR SELECT TO authenticated USING ((SELECT hos_private.can_view_post(post_id)));
CREATE POLICY post_reactions_add_visible ON public.post_reactions
  FOR INSERT TO authenticated WITH CHECK (
    user_id = (SELECT auth.uid()) AND (SELECT hos_private.can_view_post(post_id))
  );
CREATE POLICY post_reactions_change_own ON public.post_reactions
  FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY post_reactions_remove_own ON public.post_reactions
  FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE POLICY community_comments_read_visible ON public.community_comments
  FOR SELECT TO authenticated USING ((SELECT hos_private.can_view_post(post_id)));
CREATE POLICY community_comments_add_visible ON public.community_comments
  FOR INSERT TO authenticated WITH CHECK (
    author_id = (SELECT auth.uid()) AND (SELECT hos_private.can_view_post(post_id))
  );
CREATE POLICY community_comments_remove_own_or_post ON public.community_comments
  FOR DELETE TO authenticated USING (
    author_id = (SELECT auth.uid())
    OR EXISTS (SELECT 1 FROM public.community_posts p WHERE p.id = post_id AND p.author_id = (SELECT auth.uid()))
  );

CREATE POLICY saved_posts_read_own ON public.saved_posts
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY saved_posts_add_visible ON public.saved_posts
  FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()) AND (SELECT hos_private.can_view_post(post_id)));
CREATE POLICY saved_posts_remove_own ON public.saved_posts
  FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE POLICY user_blocks_read_own ON public.user_blocks
  FOR SELECT TO authenticated USING (blocker_id = (SELECT auth.uid()));
CREATE POLICY user_blocks_create_own ON public.user_blocks
  FOR INSERT TO authenticated WITH CHECK (blocker_id = (SELECT auth.uid()) AND blocker_id <> blocked_id);
CREATE POLICY user_blocks_remove_own ON public.user_blocks
  FOR DELETE TO authenticated USING (blocker_id = (SELECT auth.uid()));

CREATE POLICY user_mutes_read_own ON public.user_mutes
  FOR SELECT TO authenticated USING (muter_id = (SELECT auth.uid()));
CREATE POLICY user_mutes_create_own ON public.user_mutes
  FOR INSERT TO authenticated WITH CHECK (muter_id = (SELECT auth.uid()) AND muter_id <> muted_id);
CREATE POLICY user_mutes_remove_own ON public.user_mutes
  FOR DELETE TO authenticated USING (muter_id = (SELECT auth.uid()));

CREATE POLICY community_reports_read_own ON public.community_reports
  FOR SELECT TO authenticated USING (reporter_id = (SELECT auth.uid()));
CREATE POLICY community_reports_create_own ON public.community_reports
  FOR INSERT TO authenticated WITH CHECK (
    reporter_id = (SELECT auth.uid())
    AND (
      (post_id IS NOT NULL AND (SELECT hos_private.can_view_post(post_id)))
      OR (comment_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.community_comments c WHERE c.id = comment_id AND hos_private.can_view_post(c.post_id)
      ))
    )
  );

CREATE POLICY notifications_read_recipient ON public.notifications
  FOR SELECT TO authenticated USING (recipient_id = (SELECT auth.uid()));
CREATE POLICY notifications_mark_read ON public.notifications
  FOR UPDATE TO authenticated USING (recipient_id = (SELECT auth.uid()))
  WITH CHECK (recipient_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION hos_private.prepare_follow()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  target_private boolean;
BEGIN
  IF NEW.follower_id IS DISTINCT FROM (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'A listener can only follow from their own account' USING ERRCODE = '42501';
  END IF;
  IF NEW.follower_id = NEW.following_id THEN
    RAISE EXCEPTION 'A listener cannot follow themselves' USING ERRCODE = '23514';
  END IF;
  IF hos_private.is_blocked(NEW.follower_id, NEW.following_id) THEN
    RAISE EXCEPTION 'This listener is unavailable' USING ERRCODE = '42501';
  END IF;
  SELECT p.is_private INTO target_private FROM public.profiles p WHERE p.id = NEW.following_id;
  IF target_private IS NULL THEN
    RAISE EXCEPTION 'Listener not found' USING ERRCODE = '23503';
  END IF;
  NEW.status := CASE WHEN target_private THEN 'pending' ELSE 'accepted' END;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION hos_private.prepare_follow() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER follows_prepare BEFORE INSERT ON public.follows
  FOR EACH ROW EXECUTE FUNCTION hos_private.prepare_follow();

CREATE OR REPLACE FUNCTION hos_private.cleanup_follow_on_block()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  DELETE FROM public.follows f
  WHERE (f.follower_id = NEW.blocker_id AND f.following_id = NEW.blocked_id)
     OR (f.follower_id = NEW.blocked_id AND f.following_id = NEW.blocker_id);
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION hos_private.cleanup_follow_on_block() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER user_blocks_remove_follows AFTER INSERT ON public.user_blocks
  FOR EACH ROW EXECUTE FUNCTION hos_private.cleanup_follow_on_block();

CREATE OR REPLACE FUNCTION hos_private.enforce_write_rate_limit()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor_id uuid := (SELECT auth.uid());
  action_name text := TG_ARGV[0];
  recent_count integer;
BEGIN
  IF actor_id IS NULL OR actor_id IS DISTINCT FROM NEW.author_id THEN
    RAISE EXCEPTION 'Sign in to write' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(actor_id::text, 0));
  SELECT count(*)::integer INTO recent_count
  FROM hos_private.community_write_events e
  WHERE e.user_id = actor_id AND e.kind = action_name AND e.created_at > now() - interval '1 minute';
  IF recent_count >= 5 THEN
    RAISE EXCEPTION 'Slow down a little and try again in a minute' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO hos_private.community_write_events (user_id, kind) VALUES (actor_id, action_name);
  DELETE FROM hos_private.community_write_events WHERE created_at < now() - interval '1 day';
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION hos_private.enforce_write_rate_limit() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER community_posts_rate_limit BEFORE INSERT ON public.community_posts
  FOR EACH ROW EXECUTE FUNCTION hos_private.enforce_write_rate_limit('post');
CREATE TRIGGER community_comments_rate_limit BEFORE INSERT ON public.community_comments
  FOR EACH ROW EXECUTE FUNCTION hos_private.enforce_write_rate_limit('comment');

CREATE OR REPLACE FUNCTION hos_private.validate_comment_parent()
RETURNS trigger
LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  parent_parent uuid;
BEGIN
  IF NEW.parent_id IS NOT NULL THEN
    SELECT c.parent_id INTO parent_parent
    FROM public.community_comments c
    WHERE c.id = NEW.parent_id AND c.post_id = NEW.post_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Reply target must be a comment on this post' USING ERRCODE = '23503';
    END IF;
    IF parent_parent IS NOT NULL THEN
      RAISE EXCEPTION 'Replies can only be one level deep' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION hos_private.validate_comment_parent() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER community_comments_check_parent BEFORE INSERT ON public.community_comments
  FOR EACH ROW EXECUTE FUNCTION hos_private.validate_comment_parent();

CREATE OR REPLACE FUNCTION hos_private.notify_follow_insert()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.notifications (recipient_id, actor_id, kind, follower_id)
  VALUES (NEW.following_id, NEW.follower_id, CASE WHEN NEW.status = 'pending' THEN 'follow_request' ELSE 'follow' END, NEW.follower_id);
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION hos_private.notify_follow_insert() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER follows_notify_insert AFTER INSERT ON public.follows
  FOR EACH ROW EXECUTE FUNCTION hos_private.notify_follow_insert();

CREATE OR REPLACE FUNCTION hos_private.notify_follow_accepted()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF OLD.status = 'pending' AND NEW.status = 'accepted' THEN
    INSERT INTO public.notifications (recipient_id, actor_id, kind, follower_id)
    VALUES (NEW.follower_id, NEW.following_id, 'follow', NEW.follower_id);
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION hos_private.notify_follow_accepted() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER follows_notify_accepted AFTER UPDATE OF status ON public.follows
  FOR EACH ROW EXECUTE FUNCTION hos_private.notify_follow_accepted();

CREATE OR REPLACE FUNCTION hos_private.notify_post_like()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  post_author uuid;
BEGIN
  SELECT p.author_id INTO post_author FROM public.community_posts p WHERE p.id = NEW.post_id;
  IF post_author IS NOT NULL AND post_author <> NEW.user_id THEN
    INSERT INTO public.notifications (recipient_id, actor_id, kind, post_id)
    VALUES (post_author, NEW.user_id, 'like', NEW.post_id);
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION hos_private.notify_post_like() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER post_likes_notify AFTER INSERT ON public.post_likes
  FOR EACH ROW EXECUTE FUNCTION hos_private.notify_post_like();

CREATE OR REPLACE FUNCTION hos_private.notify_comment()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  recipient uuid;
  notification_kind text := 'comment';
BEGIN
  IF NEW.parent_id IS NOT NULL THEN
    SELECT c.author_id INTO recipient FROM public.community_comments c WHERE c.id = NEW.parent_id;
    notification_kind := 'reply';
  END IF;
  IF recipient IS NULL THEN
    SELECT p.author_id INTO recipient FROM public.community_posts p WHERE p.id = NEW.post_id;
    notification_kind := 'comment';
  END IF;
  IF recipient IS NOT NULL AND recipient <> NEW.author_id THEN
    INSERT INTO public.notifications (recipient_id, actor_id, kind, post_id, comment_id)
    VALUES (recipient, NEW.author_id, notification_kind, NEW.post_id, NEW.id);
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION hos_private.notify_comment() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER community_comments_notify AFTER INSERT ON public.community_comments
  FOR EACH ROW EXECUTE FUNCTION hos_private.notify_comment();

CREATE OR REPLACE FUNCTION public.profile_social_stats(p_profile_id uuid)
RETURNS TABLE (follower_count bigint, following_count bigint, post_count bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT
    (SELECT count(*) FROM public.follows f WHERE f.following_id = p.id AND f.status = 'accepted'),
    (SELECT count(*) FROM public.follows f WHERE f.follower_id = p.id AND f.status = 'accepted'),
    (SELECT count(*) FROM public.community_posts cp WHERE cp.author_id = p.id AND cp.visibility = 'public')
  FROM public.profiles p
  WHERE p.id = p_profile_id
    AND (
      p.id = (SELECT auth.uid())
      OR (
        NOT hos_private.is_blocked((SELECT auth.uid()), p.id)
        AND (NOT p.is_private OR hos_private.is_following((SELECT auth.uid()), p.id))
      )
    );
$$;
REVOKE ALL ON FUNCTION public.profile_social_stats(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.profile_social_stats(uuid) TO authenticated;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('avatars', 'avatars', true, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;
DROP POLICY IF EXISTS "Listener can read own avatar object" ON storage.objects;
DROP POLICY IF EXISTS "Listener can upload own avatar" ON storage.objects;
DROP POLICY IF EXISTS "Listener can replace own avatar" ON storage.objects;
DROP POLICY IF EXISTS "Listener can remove own avatar" ON storage.objects;
CREATE POLICY "Listener can read own avatar object" ON storage.objects
  FOR SELECT TO authenticated USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
CREATE POLICY "Listener can upload own avatar" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
CREATE POLICY "Listener can replace own avatar" ON storage.objects
  FOR UPDATE TO authenticated USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text)
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
CREATE POLICY "Listener can remove own avatar" ON storage.objects
  FOR DELETE TO authenticated USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);

DO $$
DECLARE
  target_table text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    EXECUTE 'CREATE PUBLICATION supabase_realtime';
  END IF;
  FOREACH target_table IN ARRAY ARRAY['community_posts', 'follows', 'notifications'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = target_table
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', target_table);
    END IF;
  END LOOP;
END;
$$;
