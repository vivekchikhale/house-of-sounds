# House of Sounds database

## Project

The app uses a fresh Supabase project in `ap-south-1`. Its ID is `ssdhyjvybieyctsqpdky`. The seven migrations below have been applied remotely and are included under `supabase/migrations/` for history and future reproducible environments.

| Migration | Purpose |
| --- | --- |
| `20261217130954_hos_accounts_profiles_archive` | Auth-linked profiles, username checks, private account archive storage, profile creation trigger |
| `20261217131822_hos_community_network` | Posts, follows, reactions, comments, saved posts, blocks, mutes, reports, notifications, avatar storage, RLS and write safeguards |
| `20261217132137_hos_backend_hardening` | Tightened profile/social visibility, invoker-safe profile aggregate view, indexes |
| `20261217134058_hos_realtime_follow_requests` | Private profile visibility during follow requests and Realtime publication membership |
| `20261217135035_hos_profile_discovery_stats` | Exact private-handle request lookup and temporary aggregate helper definition |
| `20261217135846_hos_stats_function_cleanup` | Removes the broad aggregate helper; retains the exact, limited lookup RPC |
| `20261217145828_hos_private_archive_realtime` | Adds the private account archive table to the Realtime publication for live cross-device updates |

Do not apply these files a second time to the already-configured project. The Supabase CLI can use this folder to manage future migrations if CLI access is configured for the project.

## Tables and access

Every application table has row-level security enabled. `authenticated` clients may only access records permitted by the policies. The internal `hos_private.community_write_events` table intentionally has no client policies or grants; database triggers use it to rate-limit post and comment creation.

| Table | Purpose |
| --- | --- |
| `profiles` | Public/private listener handle, display name, bio, avatar URL, privacy preference |
| `user_data` | JSON archive partitioned by owner and `hos-*` key; row and size constraints |
| `community_posts` | Explicitly published album, song, review, collection, or path record |
| `follows` | Accepted follows and pending private-account requests |
| `post_likes`, `post_reactions` | One like/reaction per account and post |
| `community_comments` | Bounded comments and one-level replies |
| `saved_posts` | Account-owned saved community posts |
| `user_blocks`, `user_mutes` | Account-owned moderation preferences; blocks hide both ways and clear follow edges |
| `community_reports` | Reports tied to one post or comment |
| `notifications` | Recipient-only follow, request, like, comment, reply events |
| `hos_private.community_write_events` | Server-only rate-limit bookkeeping |

A `profile_social_stats` view calculates public aggregates under caller and base-table RLS. `lookup_private_profile_by_handle(candidate)` supports an exact private-account request lookup for authenticated users; it returns only the account UUID, username, and privacy flag and filters blocked accounts. It does not grant private profile detail access. The Supabase security advisor reports a warning for the function's `SECURITY DEFINER` execution mode; the function is deliberately narrow and only executable by authenticated users.

## Account archive keys

The browser's personal listening archive is synced under `user_data` by key. All records are filtered by `user_id = auth.uid()` in RLS. Keys include diary logs, saved records, activity, artist picks and favorites, starred items, recent searches, collections, Sonic Paths, and notification preferences. The archive hydrates on sign-in and listens for changes from the same account on other devices. Social actions and canonical profile data use their normalized tables. Appearance settings and caches remain device-local. Only posts explicitly published to the community appear in `community_posts`.

## Supabase Auth and Storage setup

The project needs no service-role key in the client. Set the site's production URL and local/Vercel redirect allowlist in Supabase **Authentication → URL Configuration**. For public sign-ups, configure an SMTP provider and review confirmation/recovery templates. The `avatars` bucket accepts limited image formats and size and only an account's own UUID folder can be written by that account.
