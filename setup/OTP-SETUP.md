# Set up 24-hour UMMS email-code sign-in

This is passwordless email verification, not Microsoft enterprise SSO. Obtain your organization's approval for the identity/email provider, Airtable and hosting before deploying for work. This app does not need patient information; do not enter patient-identifiable information unless your organization has approved the entire system and its data handling.

## 1. Create a Supabase project dedicated to this application

- https://supabase.com/dashboard > New project.
- Authentication > Sign In / Providers: enable Email, allow new users to sign up, keep Confirm email ON. Leave unrelated providers disabled.
- Set the Email OTP length to 6 digits and expiry to 600 seconds (10 minutes).
- Authentication > URL Configuration: Site URL is the exact canonical HTTPS URL for this inventory app (no trailing slash in APP_ORIGIN).
- Authentication > Email Templates: replace BOTH Confirm sign up and Magic link or OTP with the HTML below. Remove any sign-in link from both templates.
  
```html
<h2>Inventory sign-in</h2>
<p>Your verification code is: <strong>{{ .Token }}</strong></p>
<p>If you did not request this code, ignore this email.</p>
```

## 2. Block other email domains at Supabase

In SQL Editor > New query, paste the included setup/restrict-umm-signups.sql and Run. Then Authentication > Hooks, enable Before User Created, select a Postgres function, choose public.restrict_umm_signup, and save. This supplements the mandatory server-side domain check in the app. Use a fresh project so there are no previously created accounts. References:
https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook
https://supabase.com/docs/guides/auth/auth-email-passwordless

## 3. Configure email delivery

Supabase's built-in mail is limited and intended for testing with your Supabase project team emails. For staff use, have UMMS IT approve a custom SMTP sender (e.g. Resend or organizational SMTP). Verify the sender domain with that email service; you do not need to send FROM umm.edu, and must not use an unauthorized sender domain. Get SMTP host/port/username/password and verified sender address; enter these in Supabase Authentication email/SMTP settings, enable Custom SMTP and save. Configure a reasonable email sending rate limit, and keep verification rate limits enabled. Do not publish SMTP credentials or put them in GitHub. Reference: https://supabase.com/docs/guides/auth/auth-smtp

## 4. Configure Vercel

Use Node.js 22.x in project Settings > General (the Supabase SDK needs Node >=22). Keep all existing Airtable variables. Add these new server-side variables in Settings > Environment Variables for Production (and configure separate Preview origin/secrets only if you actually need protected previews):

- SUPABASE_URL — Project URL from Supabase Connect or project settings.
- SUPABASE_PUBLISHABLE_KEY — publishable key (sb_publishable_...) from Supabase Connect/API keys. Do not use a secret service-role key.
- SESSION_SECRET — 32 cryptographically random bytes written as 64 hexadecimal characters, private. In a trusted local terminal run `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Alternatively use a trusted local password manager to generate 64 random hexadecimal characters. Never paste secrets into chat or GitHub.
- APP_ORIGIN — exact deployed HTTPS origin (e.g. https://your-inventory.vercel.app), no path or trailing slash; only use this address to sign in. If changing domains, update the origin and redeploy.

## 5. Deploy

Extract the OTP ZIP and upload the extracted project files to the repository root. Keep package.json, src/, and all other project files; omit node_modules and secrets. Commit and let Vercel deploy. Redeploy if you change environment variables. The protected package fails closed when configuration is missing; there is no environment switch that silently disables sign-in. Deploy first to an approved test environment with separate credentials.

Protect or remove older unprotected Vercel deployments and preview URLs. Otherwise someone could still use their old API routes. Consider rotating the Airtable credential used by older deployments and giving the new deployment a new scoped credential. Do not treat a private GitHub repository as protection for an already public Vercel deployment.

## 6. Test

1. Open the website in a private browser window: login must appear.
2. Visit /inventory and /api/inventory without a session. You should get a redirect for the page and HTTP 401 for the API.
3. Try name@gmail.com, name@umm.edu.example.com; rejected without sending email.
4. Test a real @umm.edu account. Request a 6-digit code, test wrong code, then use the real code.
5. Confirm the Inventory, Reorder, Scan, Pumps, Unknown Scans and Cycle Count are accessible, using a test Airtable base for any changes.
6. Refresh and navigate throughout the app: remain signed in. Sign out: page and API require login again.
7. Session credential has an absolute non-renewing expiration 86,400 seconds after verification. At expiration, subsequent API calls are rejected and the open page returns to login. No special Supabase session-lifetime plan is required for the app-issued session. Tests cover token expiry, domain restriction and tampering.

## Security and limitations

- Both code-send and verification routes validate exact @umm.edu email. Verification relies on the Supabase-authenticated, confirmed email, not just text entered in a form. Every inventory API independently checks the signed session; page middleware checks it too. Mutating requests require the configured origin. The cookie is HTTP-only, Secure in production, and SameSite Lax.
- The app session does not automatically extend with use. Logout deletes the local cookie; it does not instantaneously revoke a copied cookie or a specific employee's already-issued session. For emergency revocation, rotate SESSION_SECRET and redeploy, invalidating all sessions on the new deployment. Protect earlier deployments too. A revoked employee account may have an existing session until its 24-hour expiry. If immediate per-user offboarding and user/group access policies are necessary, use IT-managed SSO and server-side revocable sessions.
- Any verified @umm.edu mailbox is allowed by design; this does not restrict access by departmental role. Existing Scanned By fields remain unchanged.
- The OTP package updates Next.js from 14.2.23 to 14.2.35 (latest 14.2 release available when prepared); this is not a guarantee of ongoing support or absence of security flaws. Coordinate a maintained framework upgrade and IT security review before production.
- Live SMTP delivery, Supabase account setup, and Airtable writes must be validated in your environment.
