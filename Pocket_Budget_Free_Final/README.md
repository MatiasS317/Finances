# Pocket Budget — Free-Tier iPhone Deployment

**Release:** Free-tier hosting configuration, December 2026. This is a deployable code starter, **not** a live, approved, or independently security-audited financial service. A private repository does not make a deployed service private.

## What this build actually does

- Render **Free Web Service** hosts the PWA and Node backend, with no paid services in `render.yaml`.
- An external PostgreSQL database (recommended: **Supabase Free** using an SSL connection pooler) stores transactions, category rules, installment plans, and reports.
- A separate scheduler (e.g. free cron-job.org) calls an authenticated endpoint at 10 PM **America/Phoenix**.
- Users separately authorize **Chase/Citi** through the app's own Plaid Link; ChatGPT's existing Plaid authorizations **cannot be reused**. Live data requires appropriate Plaid Trial/Production product access.
- Apple Card is **manual CSV import only** in this PWA. Apple FinanceKit requires separately approved native iOS integration.
- iPhone push: requires HTTPS, **Add to Home Screen**, an allowed notification permission, and configured VAPID keys.
- No real financial data or Plaid secrets are included in the repository.

## 1. Replace files in your private GitHub repository

Upload the **contents of this folder** to the root of your existing private `Finances` GitHub repository, replacing existing files. The critical file is `render.yaml`; it now provisions only a free web service. In GitHub you can edit just `render.yaml` using its pencil icon and paste the file from this release, then upload the changed `src/server.js` and `test/deployment.test.js`. Do not upload any `.env`, access tokens, CSVs, or bank exports. Delete the old repository ZIP after the new files are committed.

## 2. Set up a free PostgreSQL database with Supabase

1. Create a Supabase account and a **Free** project at https://supabase.com/dashboard. Check account/region limits and billing details before confirming.
2. Set a **unique long database password** and keep it in your password manager.
3. Under your project **Connect** / **Database connection**, copy a **Session pooler** connection string (port 5432, IPv4 compatible), not the direct IPv6-only host or transaction pooler. Fill in your database password locally.
4. Use the connection string as `DATABASE_URL` in Render's protected environment variables. Set `DB_SSL=true`; never commit a database URL to GitHub.
5. The app will create its SQL tables on successful startup (`sql/schema.sql`). Supabase Free may pause after inactivity, and no paid backup or recovery guarantee is included. Make encrypted backups, verify restore capability and least-privilege DB roles **before storing live finance data**.

## 3. Deploy a FREE web service on Render

Two approaches are supported; **choose only one**:

### Preferred, easiest: New → Web Service

1. In https://dashboard.render.com, click **New → Web Service**, and select only your private `MatiasS317/Finances` repository.
2. Branch `main`; root directory blank; runtime **Node**. Build: `npm install --omit=dev`; start: `npm start`; instance **Free**, not Starter.
3. Set your secret environment variables (see section 4). Render may show a failed initial deploy until they are configured. Note your assigned `https://YOUR-APP.onrender.com` URL and set `APP_ORIGIN` to that exact origin, without `/` at the end; redeploy.
4. There must be **no** Render database, paid disk, background worker or Render Cron Job.

### Alternative: New → Blueprint

The updated `render.yaml` now describes a **single Free web service**, with no paid database or cron. Choose repository `Finances`, branch `main`, Blueprint path `render.yaml`, and review every resource/plan before deployment. **Do not add payment details or accept a paid plan** if you want to remain free. Provide required environment variables securely. If Render requests payment details or proposes paid services, stop rather than proceeding.

## 4. Required Render environment variables

In Render → Web Service → Environment, add:

| Name | Value / notes |
|---|---|
| `NODE_ENV` | `production` |
| `DB_SSL` | `true` (verify SSL against Supabase's certificate) |
| `DATABASE_URL` | Supabase **Session pooler** PostgreSQL connection string (secret) |
| `APP_ORIGIN` | Exact HTTPS Render origin, e.g. `https://your-app.onrender.com` |
| `APP_PASSWORD_HASH` | Output from `npm run password-hash -- "LONG_UNIQUE_PASSWORD"` executed locally; only store the hash, not plaintext |
| `SESSION_KEY` | Independent random 64-hex-character value from `openssl rand -hex 32` |
| `TOKEN_ENCRYPTION_KEY` | A *different* `openssl rand -hex 32` value; keep a secured backup of this key |
| `CRON_SECRET` | A third, separate high-entropy random string, e.g. another `openssl rand -hex 32` |
| `PLAID_CLIENT_ID`, `PLAID_SECRET` | From **your own** Plaid account; sandbox initially |
| `PLAID_ENV` | `sandbox` until eligible/approved for production |
| `PLAID_REDIRECT_URI` | Your exact app HTTPS URL + `/`, and register it in Plaid when required |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Generated locally with `npx web-push generate-vapid-keys` |
| `VAPID_SUBJECT` | `mailto:YOUR_EMAIL` (your email is not a secret) |

To generate the password hash, download/extract the project on your own Mac with Node.js 20+, run `npm install` and `npm run password-hash -- "your-long-private-password"`. Note that passing the plaintext password as a command-line argument may leave it in shell history; alternatively run `node src/hash-password.js` with an interactive wrapper. **Never send any of these secrets to ChatGPT or add them to GitHub.**

For an initial UI/database test without connecting a bank, Plaid credentials can be left unconfigured in the service's Environment screen if you deploy via **New → Web Service**, as long as you do not select Connect Bank. Set the Plaid credentials later.

## 5. Configure the 10 PM scheduler for free

1. At https://cron-job.org/ create a free account. The scheduler is an **external service**; its administrators handle request configuration, so assess its privacy terms before sharing the cron header secret.
2. Create a **GET** wake-up job to `https://YOUR-APP.onrender.com/health` at **9:55 PM, America/Phoenix**. This starts Render's sleeping free instance ahead of the report.
3. Create a **POST** report job to `https://YOUR-APP.onrender.com/internal/nightly` at **10:00 PM, America/Phoenix**, and add a custom header `x-cron-secret: YOUR_CRON_SECRET`. Select POST with an empty body. **Never put the secret in a URL.**
4. Keep saved scheduler response bodies disabled if available. On the service, `APP_ORIGIN` and other secrets must never be exposed in public logs. Test the schedule with sandbox bank data.
5. Render Free sleeps after inactivity, may cold-start slowly, and free schedulers may time out or be delayed. **The nightly report/push is best-effort, not guaranteed at precisely 10:00 PM.** A longer-running task may exceed cron-job.org's request timeout.

If you would rather not give the cron provider an authentication header, you can use a private GitHub Actions workflow with `CRON_SECRET` in GitHub Actions Secrets instead; scheduled GitHub Actions may run late. Do not use both schedulers or you'll get duplicate notifications.

## 6. Connect banks and iPhone

1. Test the application with a mock Plaid **Sandbox** institution and confirm connection, synchronization and categorization work.
2. If Plaid approves your Trial/Production usage, update credentials/`PLAID_ENV` in Render and authorize the real Chase/Citi institutions via the app; each connection requires **new explicit user authorization**. ChatGPT's Plaid tokens cannot be reused. Check eligibility, product availability and limits.
3. Apple Card remains import-only through CSV until a separate native FinanceKit app is available and approved.
4. On iPhone Safari, open the Render HTTPS URL → **Share → Add to Home Screen** → launch the installed app → **Enable notifications** in app settings → allow notifications.
5. The app can show financial information only after app authentication. Restrict Render team membership and secure the login with a unique password. This starter provides single-password access only: add per-user accounts, MFA and an independent security review before depending on it for sensitive live finances.

## 7. Verify data and cost limits

Run `npm test` locally. Check category corrections, refunds, pending→posted replacement, duplicate transaction IDs, the $468.07/12-month Amazon plan, the Chase Prime **Interest Saving Balance** (manual verification), 10 PM timezone, and production push on a real iPhone. Track service and bank-provider billing eligibility and usage.

**Budgeting note:** The existing dashboard models installment amounts as monthly spending and reserves the two car-payment totals. Card payments are not added a second time as purchases. It is **not** yet a full automatic credit-card statement reconciliation engine. Never use its computed surplus alone to make large spending decisions.

**Privacy note:** Secure hosting and encryption are important, but the starter has not had a professional penetration test, MFA implementation or audited backup/incident response plan. It is not appropriate to store real financial tokens until these controls and your risk tolerance are reviewed.
