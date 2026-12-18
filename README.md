# BuildTrack AI

BuildTrack AI is a Next.js App Router construction management app using Supabase for authentication and owner-scoped project data. It includes projects, expenses, labour attendance and wages, material inventory, and optional Gemini risk analysis.

## Local setup

1. Use Node.js 20.9 or newer.
2. Install dependencies with `npm ci`.
3. Copy `.env.example` to `.env.local` and configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and (optionally) `GEMINI_API_KEY`. Keep `.env.local` out of Git. The Gemini key is server-only.
4. In Supabase SQL Editor, run `supabase/01-project-finance.sql` on a new database, then run `supabase/02-resource-management.sql`. The second migration adds resource tables and security policies; it does not drop tables or delete records. Do not rerun the first script on a database where its tables already exist.
5. In Supabase Authentication settings, configure the site URL and email confirmation redirect to `/auth/confirm` for your local and deployed URLs.
6. Start the app with `npm run dev`.

## Database and security

Authenticated project and resource data is scoped through Supabase RLS. The resource migration requires the project schema from `01-project-finance.sql`. Material quantity changes are recorded as purchase or consumption transactions; consumption is rejected when it would make stock negative. Material transaction rows are immutable through the client API.

AI analysis is optional. Without `GEMINI_API_KEY`, the route returns an explicit unavailable response and does not generate a fallback result. It loads the selected project and its related records through the signed-in user's Supabase session.

## Checks

Run `npm run lint` and `npm run build` before deployment. Live authentication, RLS isolation, and AI provider checks require configured Supabase accounts and Gemini credentials.
