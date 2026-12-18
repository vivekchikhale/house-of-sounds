# House of Sounds

House of Sounds is a music discovery and listening diary with album search, charts, Release Radar, Sonic Explorer, Taste Explorer, personal listening logs, and a shared listener community. This release keeps the current TanStack Start, React, and Svelte 5 app and connects accounts and community features to a new Supabase backend.

## Live website

The public production site is **[house-of-sounds.vercel.app](https://house-of-sounds.vercel.app)**. Visitors can browse as guests or create an account. The Vercel deployment is live; follow [Launch guide.md](Launch%20guide.md) to add the production email redirects in Supabase Auth and to connect GitHub for automatic deploys.

## Quick preview on Windows

1. Install Node.js 24 or newer from [nodejs.org](https://nodejs.org/). The Vercel project and clean npm install are pinned to Node.js 24.
2. Extract the ZIP to a normal folder.
3. Double-click **Open House of Sounds.bat**. On first run it copies `.env.example` to `.env`, installs dependencies, starts the app, and opens Brave, Chrome, or your default browser at `http://127.0.0.1:8080`.
4. Keep the server terminal open while using the site. Close that window to stop it.

`preview.html` is a quick-start page. The full interactive app must run through the local server using the BAT file (or `npm run dev`); it is not a single-file static website.

## Accounts and backend

The included `.env.example` is connected to the House of Sounds Supabase project. It contains a browser-safe publishable key; it contains no service-role secret. The app uses Supabase Auth for email and password accounts, `profiles` for account settings, `user_data` for each account's private cloud archive, and the community tables for shared posts, follows, likes, reactions, comments, saves, moderation controls, and notifications. The database migrations are in `supabase/migrations/` and are already applied to the configured Supabase project.

Guests can explore with browser-local data. Signing in syncs the account's own listening archive across devices. Only diary entries explicitly published to the community are shared. Collections, Sonic Paths, and private archive data remain in the owner's account archive.

## GitHub and Vercel

1. Put the extracted project folder in a GitHub repository. `.env` and local build artifacts are ignored by `.gitignore`.
2. In the existing Vercel `house-of-sounds` project, connect this repository under **Settings → Git**. Do not create a second project. Its production URL and Supabase environment variables are already configured.
3. Keep Node.js 24, `npm ci`, and `npm run build`; the included lockfile supports clean installs.
4. In Supabase Dashboard → Authentication → URL Configuration, set the production Site URL and allow the local and Vercel callback URLs. This is required for sign-up confirmation and password recovery links. See [Launch guide.md](Launch%20guide.md).
5. For reliable public email sign-ups, configure a production SMTP provider in Supabase Auth and review the email templates.

## Catalogue data

Search, charts, artwork, and release lookups use Apple's public iTunes catalogue endpoints and need an internet connection.

## Checks

Run these from the project folder after installing dependencies:

```sh
npm run lint
npm run test:hos
npm test
npm run build
```

The Supabase security advisor intentionally flags the exact private-handle lookup as a `SECURITY DEFINER` function. It returns only a matching account's UUID, handle, and privacy flag to authenticated users, rejects blocked targets, and does not expose the account's profile details. A private internal rate-limit table has RLS enabled with no client policies by design.

