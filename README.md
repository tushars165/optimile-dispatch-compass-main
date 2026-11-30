# Optimile

/skill:migrate-external-project Source: code archive. Migrate the attached project into Lovable.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://optimile-dispatch-compass.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/037df65b-b82c-45f2-be54-a90de0e54f2c).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Supabase authentication

Auth, tenants and role provisioning run on Supabase. Set these in `.env` (git-ignored):

```sh
VITE_SUPABASE_URL=...
VITE_SUPABASE_PUBLISHABLE_KEY=...
```

One-time setup in the Supabase project:

1. **Database** — run [`supabase/migrations/20261102000000_auth_tenancy.sql`](supabase/migrations/20261102000000_auth_tenancy.sql) in the SQL editor (or `supabase db push`). It creates `tenants`, `profiles`, `user_roles`, the sign-up trigger, the `assign_role` / `revoke_role` / `set_user_active` RPCs and row-level security.
2. **Edge function** — `supabase functions deploy invite-user`. It invites users with the service role, which never reaches the browser.
3. **Auth → URL configuration** — set the Site URL to the app's origin and add `<origin>/reset-password` and `<origin>/` to the redirect URLs (for local dev, `http://localhost:8081/...` too).
4. **First super admin** — sign up normally, then in the SQL editor:
   ```sql
   insert into public.user_roles (user_id, role)
   select id, 'super-admin' from auth.users where email = '<your email>';
   ```
5. Optional: enable the Google / Azure providers to use the SSO buttons.

Roles: `super-admin` (platform), `tenant-admin`, `dispatch-manager`, `operations-manager`, `fleet-supervisor`, `driver`. Self-service sign-up creates a new tenant with the user as its Tenant Admin; everyone else joins by invitation from a Tenant Admin (Users screen) or a Super Admin (Tenants screen).
