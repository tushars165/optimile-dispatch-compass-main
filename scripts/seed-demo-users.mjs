// Creates (or resets) one demo login per role in a "Demo Logistics" tenant.
// For development / staging projects only — never run against production.
//
//   SUPABASE_SERVICE_ROLE_KEY=... npm run seed:demo
//
// Reads VITE_SUPABASE_URL from .env. Re-running is safe: existing demo users
// get their password reset and any missing role re-granted.
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const password = process.env.DEMO_PASSWORD ?? "OptiMile#Demo2026";

if (!url) {
  console.error("VITE_SUPABASE_URL is missing. Add it to .env and use `npm run seed:demo`.");
  process.exit(1);
}
if (!serviceRoleKey) {
  console.error(
    "SUPABASE_SERVICE_ROLE_KEY is missing. Pass it in your shell for this one command, e.g.\n" +
      "  SUPABASE_SERVICE_ROLE_KEY='<key>' npm run seed:demo\n" +
      "(Supabase dashboard → Project Settings → API keys). Don't put it in .env: VITE_ vars ship to the browser.",
  );
  process.exit(1);
}

const DEMO_TENANT = { name: "Demo Logistics", slug: "demo-logistics" };

// example.com is reserved for documentation, so these never reach a real inbox
const DEMO_USERS = [
  { email: "superadmin@example.com", full_name: "Demo Super Admin", role: "super-admin" },
  { email: "tenantadmin@example.com", full_name: "Demo Tenant Admin", role: "tenant-admin" },
  { email: "dispatch@example.com", full_name: "Demo Dispatch Manager", role: "dispatch-manager" },
  {
    email: "operations@example.com",
    full_name: "Demo Operations Manager",
    role: "operations-manager",
  },
  { email: "fleet@example.com", full_name: "Demo Fleet Supervisor", role: "fleet-supervisor" },
  { email: "driver@example.com", full_name: "Demo Driver", role: "driver" },
];

const admin = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function check(error, what) {
  if (error) {
    console.error(`${what}: ${error.message}`);
    process.exit(1);
  }
}

async function findUserByEmail(email) {
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    check(error, "list users");
    const match = data.users.find((u) => u.email?.toLowerCase() === email);
    if (match || data.users.length < 1000) return match ?? null;
  }
}

let { data: tenant, error: tenantError } = await admin
  .from("tenants")
  .select("id")
  .eq("slug", DEMO_TENANT.slug)
  .maybeSingle();
check(tenantError, "look up demo tenant (has the migration been applied?)");
if (!tenant) {
  ({ data: tenant, error: tenantError } = await admin
    .from("tenants")
    .insert(DEMO_TENANT)
    .select("id")
    .single());
  check(tenantError, "create demo tenant");
}

for (const demo of DEMO_USERS) {
  const tenantId = demo.role === "super-admin" ? null : tenant.id;
  let user = await findUserByEmail(demo.email);

  if (user) {
    const { error } = await admin.auth.admin.updateUserById(user.id, {
      password,
      email_confirm: true,
    });
    check(error, `reset ${demo.email}`);
  } else {
    const { data, error } = await admin.auth.admin.createUser({
      email: demo.email,
      password,
      email_confirm: true,
      user_metadata: { full_name: demo.full_name },
    });
    check(error, `create ${demo.email}`);
    user = data.user;
  }

  const { error: profileError } = await admin
    .from("profiles")
    .update({ tenant_id: tenantId, full_name: demo.full_name, is_active: true })
    .eq("id", user.id);
  check(profileError, `profile for ${demo.email}`);

  let roleQuery = admin
    .from("user_roles")
    .select("id")
    .eq("user_id", user.id)
    .eq("role", demo.role);
  roleQuery = tenantId ? roleQuery.eq("tenant_id", tenantId) : roleQuery.is("tenant_id", null);
  const { data: existingRole, error: roleLookupError } = await roleQuery.maybeSingle();
  check(roleLookupError, `role lookup for ${demo.email}`);
  if (!existingRole) {
    const { error } = await admin
      .from("user_roles")
      .insert({ user_id: user.id, tenant_id: tenantId, role: demo.role });
    check(error, `grant ${demo.role} to ${demo.email}`);
  }

  console.log(`ok  ${demo.role.padEnd(20)} ${demo.email}`);
}

console.log(
  `\nAll demo users share the password set by DEMO_PASSWORD (default shown in this script).`,
);
