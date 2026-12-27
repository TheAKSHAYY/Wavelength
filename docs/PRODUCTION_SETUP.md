# Wavelength on Vercel

## Neon Postgres on Vercel

1. Connect a dedicated Neon Free database to the production environment of the Wavelength project. The Vercel integration can supply the server-only `DATABASE_URL`. Use a separate development database for local work. Keep connection strings out of Git and browser variables.
2. Set a random production `JWT_SECRET` of at least 32 characters if none exists. Keep any existing secure secret. Redeploy after changing variables.
3. During the first database request, the server creates the private `wavelength` schema and its `users` and `workspaces` tables. The database role needs permission to create that schema. Account login uses the existing Express sessions.
4. Confirm that `/api/health` reports `neon`. This identifies the configured provider. Verify connectivity by registering a test account, saving a project and checking it after signing out and back in.

When `DATABASE_URL` is set it takes priority. No accounts or projects are copied from other databases automatically. Vercel requires persistent storage. Local development can use SQLite.

## Alternative setup with an empty Supabase project

1. Create a free Postgres project. For an India-based audience, select Mumbai and keep the server function near the database.
2. Run the repository's `supabase_schema.sql` in the new project's SQL editor. It creates `public.users` and `public.kv`. For existing projects, review the migrations first.
3. In Vercel project settings, set production-only environment variables. Use the project's `SUPABASE_URL` and server-only `SUPABASE_SECRET_KEY`. The legacy `SUPABASE_SERVICE_ROLE_KEY` also works. Keep keys out of browser bundles and Git.
4. Set a strong random `JWT_SECRET` with at least 32 characters for a new deployment. Preserve an existing secure value to keep sessions valid. Redeploy after changing environment variables.
5. Confirm that `/api/health` reports Supabase. Register a test account, save a profile and a project, log out and sign back in from another browser to verify persistence.

The Express server manages passwords and sessions. Accounts live in the application's users table. Supabase Auth configuration is unnecessary for this flow. Local SQLite users and projects do not automatically transfer to cloud storage.

## Optional UPI support

The plan is free. Leave both variables empty to hide payments. To enable the support panel, set `UPI_ID` to a receiving address and `UPI_PAYEE_NAME` to the public recipient name, then redeploy. Both fields are public. Never enter a PIN or OTP.

Open Settings → Free plan and check the recipient in your UPI app before sharing the QR. Visitors choose their own amount. The app does not verify payments, change access, store financial data or issue receipts.
