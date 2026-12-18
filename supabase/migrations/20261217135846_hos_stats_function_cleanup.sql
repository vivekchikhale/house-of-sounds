-- The invoker-secure profile_social_stats view already exposes public
-- aggregates through base-table RLS. Remove the broader definer RPC.
DROP FUNCTION IF EXISTS public.visible_profile_social_stats(uuid[]);
