# Security Architecture

## Controls Implemented

- **Authentication & Sessions**: Async `node:crypto` `scrypt` password hashing (non-blocking), constant-time dummy verification for missing emails, password length bounds (8–128 chars), HS256 JWT stored in `httpOnly`, `sameSite=lax`, `secure` (defaults `true` in production) cookies, and `token_version` revocation on password change.
- **Database & RLS**: Supabase `supabase_schema.sql` enables RLS and revokes direct `anon`/`authenticated` privileges on `users` and `kv`. The backend requires `SUPABASE_SERVICE_ROLE_KEY` exclusively (no anon-key fallback). Local SQLite enforces `PRAGMA foreign_keys = ON`.
- **SSRF & SVG Injection Defense**: `/api/export/thumbnail` uses `fetchSafeRemoteImage()` (HTTPS-only, DNS resolution rejecting private/loopback/link-local/metadata IPs, redirects disabled, MIME allowlist, 8 MB cap) and strictly validates colors, font enum, integer size bounds, and XML escaping before Sharp compositing.
- **Request Validation & Limits**: Zod schemas validate request bodies across auth, state, chat, image, research, export, and generation routes. `express-rate-limit` protects auth, profile/password updates, AI endpoints, and YouTube suggest (`trust proxy` enabled in production/Vercel).
- **HTTP Hardening**: `securityHeaders` (and Nginx headers in Docker) set `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS (production), and CSP (Nginx). CSRF origin verification protects cookie-authenticated mutating requests.
- **Production Fail-Fast**: Server refuses to start in production if `JWT_SECRET` is default or shorter than 32 characters. `dotenv.config()` never overrides real deployment environment variables.
- **Secrets & Error Hygiene**: Provider keys are passed via HTTP headers (`x-goog-api-key`, `Authorization: Bearer`), never query strings. Global Express error handling returns generic 500 messages without stack traces. Dev demo credentials are gated behind `import.meta.env.DEV`.
- **Client Supply Chain**: Removed synchronous third-party `js.puter.com` script from `index.html`.
