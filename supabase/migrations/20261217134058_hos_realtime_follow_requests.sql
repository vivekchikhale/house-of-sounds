-- Keep private profiles visible only to their own account, accepted followers,
-- and the two people involved in a pending follow request.
DROP POLICY IF EXISTS profiles_visible_to_listeners ON public.profiles;
CREATE POLICY profiles_visible_to_listeners ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR (
      NOT hos_private.is_blocked((SELECT auth.uid()), id)
      AND (
        NOT is_private
        OR hos_private.is_following((SELECT auth.uid()), id)
        OR EXISTS (
          SELECT 1
          FROM public.follows f
          WHERE f.status = 'pending'
            AND (
              (f.follower_id = id AND f.following_id = (SELECT auth.uid()))
              OR (f.follower_id = (SELECT auth.uid()) AND f.following_id = id)
            )
        )
      )
    )
  );

-- The client subscribes to these tables so likes, replies and profile edits
-- refresh promptly across signed-in sessions.
DO $$
DECLARE
  target_table text;
BEGIN
  FOREACH target_table IN ARRAY ARRAY[
    'profiles', 'community_posts', 'follows', 'post_likes',
    'post_reactions', 'community_comments', 'notifications'
  ] LOOP
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
      AND NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = target_table
      ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', target_table);
    END IF;
  END LOOP;
END;
$$;
