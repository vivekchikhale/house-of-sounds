-- Keep the signed-in listener's private archive live across their devices.
-- Realtime enforces the same user_data row-level policies as direct reads.
ALTER PUBLICATION supabase_realtime ADD TABLE public.user_data;
