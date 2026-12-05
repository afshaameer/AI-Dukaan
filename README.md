# AI Dukaan — full-stack starter

A React + Vite frontend backed by Supabase. Includes a searchable directory, category and pricing filters, user sign-up/sign-in, saved favourites, side-by-side comparison, contact submissions and an admin CRUD dashboard.

## 1. What you need

- Node.js LTS and npm
- A GitHub account
- A Supabase account/project
- A deployment host such as Cloudflare Pages or Netlify

## 2. Run locally

1. Extract this ZIP.
2. Open the `ai-dukaan-platform` folder in VS Code.
3. Open a terminal in that folder and run:

   ```bash
   npm install
   ```

4. In the Supabase dashboard, create a project.
5. Open **SQL Editor**, paste all of `supabase/schema.sql`, and run it.
6. In Supabase, open **Project Settings → API** and copy the Project URL and anon/public key.
7. Copy `.env.example` to a new file named `.env` and fill in the values:

   ```env
   VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
   ```

8. Start the site:

   ```bash
   npm run dev
   ```

9. Open the local address printed in the terminal (usually `http://localhost:5173`).

Never put the Supabase `service_role` key in frontend code or in a `VITE_` variable. The anon key is designed for browser use when Row Level Security is enabled.

## 3. Create your admin account

1. Sign up through the website using your own email.
2. In Supabase → SQL Editor, run this statement after replacing the email with the exact email you registered:

   ```sql
   update public.profiles
   set role = 'admin'
   where id = (select id from auth.users where email = 'YOUR_EMAIL_ADDRESS');
   ```

3. Sign out and sign in again. The Admin tab should appear.
4. Add tools from the admin form. Only admin accounts can insert, update or delete tools because of database Row Level Security policies.

Do not let users choose their own role. Never expose admin promotion through the public website.

## 4. Deploy

### Cloudflare Pages
1. Push this project to a GitHub repository.
2. In Cloudflare, go to Workers & Pages → Create → Pages → Connect to Git.
3. Choose the repository.
4. Build command: `npm run build`
5. Build output directory: `dist`
6. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` under build environment variables.
7. Deploy. Add your production domain to Supabase Authentication → URL Configuration → Site URL and Redirect URLs.

Netlify works similarly: build command `npm run build`, publish directory `dist`, and add the same environment variables.

## 5. Pricing verification — safe and realistic approach

The app stores `pricing_url`, `pricing_status`, `pricing_verified_at` and `pricing_notes`. Admins can mark a price page as checked after visiting the vendor's official pricing page.

For a production-grade verification pipeline:
- Maintain a review queue for each vendor pricing page.
- Recheck high-change vendors weekly or monthly.
- Use official APIs, vendor feeds or partner data where available.
- Where no API exists, use a compliant monitoring service or a human review workflow. Respect each site's terms, robots rules, rate limits and copyright; do not assume that scraping is permitted.
- Store the exact source URL, checked timestamp, currency, billing interval, plan name, included quota and reviewer.
- Mark changed/unavailable pages `needs_review`; do not silently overwrite old prices.
- Show users “last checked” and a clear note that prices can change.
- Never describe a price as live unless it was retrieved and validated recently.

This starter intentionally does not scrape third-party pricing pages or fabricate live prices. A real automated checker should run server-side on a schedule (for example, a Cloudflare Worker Cron Trigger) and use approved APIs or a permitted monitoring provider. Do not run vendor-page scraping in the user's browser.

## 6. Recommended product roadmap

### Phase 1 — reliable directory
- Agree a standard listing format and taxonomy.
- Verify each listing against its official product and pricing pages.
- Add source links and last-reviewed dates.
- Add duplicate detection and a moderation queue.

### Phase 2 — accounts and personalisation
- Add profile settings, favourites and collections.
- Add user-submitted tool suggestions, but require admin approval.
- Add recently viewed tools and saved comparisons.

### Phase 3 — trustworthy comparisons
- Use structured fields: pricing tiers, limits, platforms, integrations, API availability, open-source status, data handling and use cases.
- Compare like-for-like plan tiers, not vague “cheap/expensive” labels.
- Make unknown values explicit rather than guessing.

### Phase 4 — discovery intelligence
- Add use-case finder (“I need to make short videos under a budget”).
- Add filters for free plan, API, open source, local deployment, language support and commercial use.
- Add curated collections and editorial reviews.
- Add model directory separately from AI apps; distinguish model families, releases, checkpoints and fine-tunes.

### Phase 5 — operations and trust
- Add admin roles, audit history, backups, rate limits, spam protection and email notifications.
- Add analytics that respect user privacy.
- Publish editorial methodology, corrections policy and source/last-checked date on every listing.

## 7. Important limitations of this starter

- The directory begins empty: insert reviewed listings through the admin dashboard.
- Contact submissions are stored in Supabase. The admin can read them in Supabase Table Editor; a future dashboard screen can manage them.
- The contact form currently permits anonymous submissions. Add CAPTCHA/rate limiting before public launch.
- Password reset, email verification UX, social login and account deletion are not implemented yet.
- No automatic vendor pricing scraper is included. Pricing accuracy requires a controlled verification process.
- Add privacy policy, terms, cookie notice (if applicable), accessibility review and security review before launch.

## 8. Data quality policy

Do not publish unsupported global totals for “all AI tools” or “all LLMs”. Define the counting method and date, distinguish a directory's own catalogue size from the global market, and cite the dataset or source. Keep model families separate from individual versions and fine-tunes.
