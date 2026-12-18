-- Close public username lookup with column-level grants and optimize common joins.

DROP POLICY IF EXISTS profiles_username_lookup ON public.profiles;
CREATE POLICY profiles_username_lookup ON public.profiles
  FOR SELECT TO anon USING (NOT is_private);
GRANT SELECT (username) ON public.profiles TO anon;

CREATE OR REPLACE FUNCTION public.username_available(candidate text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT lower(candidate) ~ '^[a-z0-9][a-z0-9._]{2,19}$'
    AND NOT public.is_reserved_username(lower(candidate))
    AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE username = lower(candidate));
$$;
REVOKE EXECUTE ON FUNCTION public.username_available(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.username_available(text) TO anon, authenticated, service_role;

-- Reading the social graph is limited to accepted edges on public profiles,
-- plus edges involving the current account. Private profiles remain visible
-- only to approved followers.
DROP POLICY IF EXISTS follows_read_participating ON public.follows;
CREATE POLICY follows_read_participating ON public.follows
  FOR SELECT TO authenticated USING (
    follower_id = (SELECT auth.uid())
    OR following_id = (SELECT auth.uid())
    OR (
      status = 'accepted'
      AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = following_id AND NOT p.is_private)
      AND NOT hos_private.is_blocked((SELECT auth.uid()), following_id)
    )
  );

-- View counts are computed under the caller's permissions and base-table RLS.
DROP FUNCTION IF EXISTS public.profile_social_stats(uuid);
CREATE VIEW public.profile_social_stats WITH (security_invoker = true) AS
SELECT
  p.id AS profile_id,
  count(DISTINCT f.follower_id) FILTER (WHERE f.status = 'accepted') AS follower_count,
  count(DISTINCT following.following_id) FILTER (WHERE following.status = 'accepted') AS following_count,
  count(DISTINCT cp.id) AS post_count
FROM public.profiles p
LEFT JOIN public.follows f ON f.following_id = p.id
LEFT JOIN public.follows following ON following.follower_id = p.id
LEFT JOIN public.community_posts cp ON cp.author_id = p.id AND cp.visibility = 'public'
GROUP BY p.id;
GRANT SELECT ON public.profile_social_stats TO authenticated;

CREATE INDEX community_comments_parent_idx ON public.community_comments (post_id, parent_id);
CREATE INDEX community_reports_comment_idx ON public.community_reports (comment_id) WHERE comment_id IS NOT NULL;
CREATE INDEX community_reports_post_idx ON public.community_reports (post_id) WHERE post_id IS NOT NULL;
CREATE INDEX community_reports_reporter_idx ON public.community_reports (reporter_id, created_at DESC);
CREATE INDEX notifications_actor_idx ON public.notifications (actor_id, created_at DESC);
CREATE INDEX notifications_comment_idx ON public.notifications (comment_id) WHERE comment_id IS NOT NULL;
CREATE INDEX notifications_follower_idx ON public.notifications (follower_id) WHERE follower_id IS NOT NULL;
CREATE INDEX notifications_post_idx ON public.notifications (post_id) WHERE post_id IS NOT NULL;
CREATE INDEX user_mutes_muted_idx ON public.user_mutes (muted_id, muter_id);
