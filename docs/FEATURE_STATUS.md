# Feature status

Checked on 17 Dec 2026 for version 3.0.0. Words used: **Complete**, **Partially complete**,
**Requires external credentials**, **Blocked**, **Not implemented**.

| Feature | Status | Note |
| --- | --- | --- |
| Hero and landing carousel | Complete | Preserved unchanged |
| Top bar, navigation, mobile bar | Complete | Tightened at 390px for the new updates control |
| Buttons and control states | Complete | Shared disabled, busy, press and focus treatment |
| Glowing orb pointer | Complete | Disabled and drag states, time-based trailing added |
| Album atmosphere: search, preview, apply, reset, persist | Complete | Persists per device, not per account |
| Discover curation | Complete | Built from live chart data |
| Release calendar | Complete | Limited to what Apple lists; not a full industry calendar |
| Charts (Apple, 17 storefronts, albums and songs) | Complete | No movement data exists, none shown |
| Billboard charts | Blocked | Licensed data, no public API |
| Genre charts | Complete | In Discover genre shelves |
| Sonic Explorer / Sonic map | Complete | Metadata links only; no audio analysis |
| Taste DNA / Taste Explorer | Complete | From the listener's own data |
| Diary: log, rate, review, date, edit, delete | Complete | Device-local |
| Song logging | Complete | Device-local |
| Saved records | Complete | Device-local |
| Collections and Sonic Paths | Complete | Device-local |
| Backup export and import | Complete | |
| Sign up, sign in, sign out, guest | Requires external credentials | Supabase auth flows are implemented; no connected project was available for live account verification |
| Password reset | Requires external credentials | Link by e-mail to `/reset-password`; delivery to a real inbox needs a configured Supabase project and was not checked |
| Profile editing, own profile | Complete | Stored per account on this device; archive/profile data syncs when the Supabase project is configured |
| Profile photo upload | Complete | User-chosen JPG/PNG/WebP resized to a small JPEG; stored with the user's own account data and included in configured account sync. Initials remain the fallback. |
| Public/private profiles, per-entry visibility | Not implemented | Nothing is public yet; all own data is device-only |
| Server-enforced privacy | Not implemented | Needs a server; rules are specified in `DATABASE_SCHEMA.md` |
| Feed: like, reply, react, save, share, mute, block, report | Partially complete | Works and persists locally against sample listeners |
| Follow and unfollow | Partially complete | Same |
| Following / all / reviews / paths feed filters | Complete | |
| Trending ranking by engagement | Not implemented | Sample numbers would make it meaningless |
| Real shared community | Blocked | Needs a hosted account and data service |
| Search: artists, albums, songs | Complete | |
| Search: listeners, collections, paths, posts | Complete | New in 3.0; respects blocks |
| Recent searches and suggestions | Complete | |
| Updates centre, unread count, mark as read, history | Complete | New in 3.0 |
| Updates for followers, likes, replies, mentions | Not implemented | Needs a server; never simulated |
| Album of the Day, Year in Music, compatibility, share cards | Not implemented | See `FUTURE_ROADMAP.md` |
| Apple Music API (token-based) | Requires external credentials | Public iTunes endpoints are used instead |
| Responsive layouts | Complete | Checked at 1280px and 390px |
| Reduced motion, keyboard, focus, labels | Complete | |
| Automated checks | Complete | 87 focused music/community tests, 9 Vitest tests, Oxlint, and Vercel-targeted production build pass in this workspace. |

## Checked in a browser for 3.0 (Chromium)

Release calendar loads live data and shows the empty and "last 14 days" states; updates panel
opens, closes with Escape and stores read state; search finds a collection and a listener and
opens the profile; the search window's "Jump to" buttons navigate (they did nothing before);
no console errors; no horizontal overflow at 390px; top bar controls no longer overlap at 390px.

## Not checked

Safari and Firefox; the orb pointer's feel in motion (reviewed in code, not on a recording);
a day on which Apple lists pre-orders for the test storefront (none were listed on the day, so the
upcoming groups were verified by tests rather than with live rows).

| Private archive sync | Requires external credentials | Diary, saved records, activity, artist picks and favorites, collections, paths, recent searches, and notification preferences mirror to owner-only `user_data`; signed-in devices hydrate on sign-in and receive live updates through Realtime |
