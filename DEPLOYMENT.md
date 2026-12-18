# House of Sounds — launch guide

## Open the live website

[Open House of Sounds](https://house-of-sounds.vercel.app)

The site is deployed on Vercel and its production URL returned **HTTP 200** after a successful production build. Anyone can open the site; Vercel’s team SSO gate is off. Visitors can browse as guests, and can create an account with email and password for social and synced features.

The site is hosted on Vercel. Supabase hosts the account and data backend. The earlier Windows `.bat` launcher only starts a private preview on the computer running it; it does not publish a website to the internet.

## Finish email sign-up and recovery links

The web app is deployed and connected to Supabase, but Supabase Auth still needs the production URL in its redirect allow-list. Without this step, confirmation and password recovery emails may send people to a rejected or incorrect destination.

1. Open the [Supabase project](https://supabase.com/dashboard/project/ssdhyjvybieyctsqpdky/auth/url-configuration).
2. Go to **Authentication → URL Configuration**.
3. Set **Site URL** to `https://house-of-sounds.vercel.app`.
4. Add these **Redirect URLs**:
   - `https://house-of-sounds.vercel.app/**`
   - `http://localhost:8080/**`
   - `http://127.0.0.1:8080/**`
5. Save the settings.

Supabase’s built-in email sender has testing limits. Before inviting a wider audience, set up a production SMTP provider under **Authentication → SMTP Settings** and review the confirmation and password recovery email templates. Email/password is enabled; Google sign-in is not configured.

## Preview locally on Windows

1. Install Node.js 24 or newer from [nodejs.org](https://nodejs.org/). Node.js 24 is used for the Vercel production build and reliable clean npm installs.
2. Extract `hos ohio.zip`.
3. Double-click **Open House of Sounds.bat**.
4. The launcher creates `.env` from `.env.example` when needed, installs dependencies from the lockfile on first run, starts the local app, and opens it in Brave, Chrome, or your default browser at `http://127.0.0.1:8080`.
5. Keep the server window open while using the preview. Close it to stop the local server.

`preview.html` is a quick-start page with links to the live site and local preview. The full interactive app is served by the Vite app server; `preview.html` by itself is not the app.

## Vercel and GitHub

The Vercel project `house-of-sounds` already exists and currently serves the production site at `https://house-of-sounds.vercel.app`. It was deployed directly from this source package. This copy is not connected to GitHub yet, so new Git pushes will **not** deploy automatically.

To enable automatic deploys:

1. Create a GitHub repository from the extracted `hos ohio` folder using GitHub Desktop or GitHub’s website.
2. Make sure the real `.env` file is not committed; `.gitignore` excludes it. Only `.env.example` belongs in Git.
3. In Vercel, open the existing **house-of-sounds** project and connect the GitHub repository under **Settings → Git**. Keep the project root at the folder containing `package.json`.
4. Keep the existing project settings: Node.js 24, `npm ci`, and `npm run build`. Supabase browser-safe environment values are already set on this Vercel project for Production, Preview, and Development.
5. Push the repository’s production branch. Vercel will build and deploy future commits.

The package includes a complete npm lockfile so Vercel can install the same dependency tree from a clean environment. It does not include `node_modules`, deployment caches, or local `.env` files.

## Supabase project and data

The app uses the existing House of Sounds Supabase project (`ssdhyjvybieyctsqpdky`, region `ap-south-1`). The seven migrations in `supabase/migrations/` are applied to that project. The browser uses a **publishable** key, which is safe for client-side use. Never replace it with a service-role or secret key, and never commit a real `.env` file.

The environment variable names are:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `VITE_SUPABASE_PROJECT_ID`
- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_PROJECT_ID`

Email/password credentials and sessions live in Supabase Auth. Profiles, personal account data, and community actions use the Supabase database with row-level security. A diary entry becomes public only when its listener chooses to publish it. Avatar uploads use the Supabase Storage bucket. Music search and artwork come from Apple’s public iTunes endpoints.

## Notes

- The production deployment was confirmed **READY**, and its public route returned **200 OK**.
- The project has no custom domain; `house-of-sounds.vercel.app` is the public address.
- The visual browser surface was unavailable in the desktop session, so verification used Vercel’s deployment status and an HTTP response check rather than a hands-on visual walkthrough.
- For multi-account checks, use separate email addresses and browser profiles. Verify email confirmation after adding the redirect URLs, then check private follow requests, published logs, likes, comments, and notifications.
- The Supabase security advisor previously reported one `SECURITY DEFINER` warning on `public.lookup_private_profile_by_handle(text)`. It is limited to authenticated requests and returns only the minimum information required to send a follow request; private profile details remain behind row-level security.
