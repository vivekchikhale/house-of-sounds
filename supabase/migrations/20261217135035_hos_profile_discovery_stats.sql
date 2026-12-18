-- Return aggregate counts only for profiles the caller can discover and whose
-- private journal is visible to them. This avoids leaking the social graph.
CREATE OR REPLACE FUNCTION public.visible_profile_social_stats(profile_ids uuid[])
RETURNS TABLE(profile_id uuid, follower_count bigint, following_count bigint, post_count bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    p.id,
    count(DISTINCT f.follower_id) FILTER (WHERE f.status = 'accepted'),
    count(DISTINCT following.following_id) FILTER (WHERE following.status = 'accepted'),
    count(DISTINCT cp.id)
  FROM public.profiles p
  LEFT JOIN public.follows f ON f.following_id = p.id
  LEFT JOIN public.follows following ON following.follower_id = p.id
  LEFT JOIN public.community_posts cp ON cp.author_id = p.id AND cp.visibility = 'public'
  WHERE auth.uid() IS NOT NULL
    AND cardinality(coalesce(profile_ids, ARRAY[]::uuid[])) <= 1000
    AND p.id = ANY(coalesce(profile_ids, ARRAY[]::uuid[]))
    AND NOT hos_private.is_blocked(auth.uid(), p.id)
    AND (NOT p.is_private OR p.id = auth.uid() OR hos_private.is_following(auth.uid(), p.id))
  GROUP BY p.id;
$$;
REVOKE ALL ON FUNCTION public.visible_profile_social_stats(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.visible_profile_social_stats(uuid[]) TO authenticated;

-- A private handle can be resolved only by an exact lookup from a signed-in
-- listener. Return only the id and handle needed to send a follow request;
-- profile details remain protected until a request is accepted.
CREATE OR REPLACE FUNCTION public.lookup_private_profile_by_handle(candidate text)
RETURNS TABLE(id uuid, username text, is_private boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.id, p.username, p.is_private
  FROM public.profiles p
  WHERE auth.uid() IS NOT NULL
    AND lower(btrim(candidate)) ~ '^[a-z0-9][a-z0-9._]{2,19}$'
    AND p.username = lower(btrim(candidate))
    AND p.is_private = true
    AND NOT hos_private.is_blocked(auth.uid(), p.id)
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.lookup_private_profile_by_handle(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lookup_private_profile_by_handle(text) TO authenticated;
