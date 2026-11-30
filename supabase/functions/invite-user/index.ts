// Invites a user into a tenant and provisions their roles.
// Runs with the service role, so every authorization check happens here:
//   * tenant-admins invite into their own tenant only
//   * super-admins may invite into any tenant, or create a new tenant
//     (tenant_name) and invite its first tenant-admin
//   * super-admin itself is never grantable through this endpoint
import { createClient } from "npm:@supabase/supabase-js@2";

const TENANT_ROLES = [
  "tenant-admin",
  "dispatch-manager",
  "fleet-supervisor",
  "driver",
  "operations-manager",
] as const;
type TenantRole = (typeof TENANT_ROLES)[number];

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function slugify(name: string) {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${base || "tenant"}-${crypto.randomUUID().replace(/-/g, "").slice(0, 6)}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Not authenticated" }, 401);
  const { data: callerData, error: callerError } = await admin.auth.getUser(token);
  if (callerError || !callerData.user) return json({ error: "Not authenticated" }, 401);
  const caller = callerData.user;

  let body: {
    email?: string;
    full_name?: string;
    roles?: string[];
    tenant_id?: string;
    tenant_name?: string;
    redirect_to?: string;
  };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }

  const email = body.email?.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ error: "A valid email is required" }, 400);
  }
  const roles = [...new Set(body.roles ?? [])];
  if (roles.length === 0) return json({ error: "Select at least one role" }, 400);
  if (!roles.every((r): r is TenantRole => (TENANT_ROLES as readonly string[]).includes(r))) {
    return json({ error: "Invalid role requested" }, 400);
  }

  const [{ data: callerRoles }, { data: callerProfile }] = await Promise.all([
    admin.from("user_roles").select("role, tenant_id").eq("user_id", caller.id),
    admin.from("profiles").select("tenant_id, is_active").eq("id", caller.id).maybeSingle(),
  ]);
  if (callerProfile && !callerProfile.is_active) return json({ error: "Account is deactivated" }, 403);
  const isSuperAdmin = (callerRoles ?? []).some((r) => r.role === "super-admin");

  // Resolve the target tenant
  let tenantId: string | null = null;
  if (body.tenant_name) {
    if (!isSuperAdmin) return json({ error: "Only super admins can create tenants" }, 403);
    const name = body.tenant_name.trim();
    if (name.length < 2) return json({ error: "Tenant name is too short" }, 400);
    const { data: tenant, error } = await admin
      .from("tenants")
      .insert({ name, slug: slugify(name), created_by: caller.id })
      .select("id")
      .single();
    if (error) return json({ error: error.message }, 400);
    tenantId = tenant.id;
  } else if (body.tenant_id) {
    const allowed =
      isSuperAdmin ||
      (callerRoles ?? []).some((r) => r.role === "tenant-admin" && r.tenant_id === body.tenant_id);
    if (!allowed) return json({ error: "Not allowed to invite into this tenant" }, 403);
    tenantId = body.tenant_id;
  } else {
    tenantId = callerProfile?.tenant_id ?? null;
    const allowed = (callerRoles ?? []).some(
      (r) => r.role === "tenant-admin" && r.tenant_id === tenantId,
    );
    if (!tenantId || !allowed) return json({ error: "Only tenant admins can invite users" }, 403);
  }

  const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { full_name: body.full_name?.trim() || null },
    redirectTo: body.redirect_to,
  });
  if (inviteError || !invited.user) {
    // don't leave an empty tenant behind when its first admin can't be invited
    if (body.tenant_name && tenantId) await admin.from("tenants").delete().eq("id", tenantId);
    const status = /already been registered|already exists/i.test(inviteError?.message ?? "")
      ? 409
      : 400;
    return json({ error: inviteError?.message ?? "Invite failed" }, status);
  }

  const userId = invited.user.id;
  const { error: profileError } = await admin
    .from("profiles")
    .update({ tenant_id: tenantId, full_name: body.full_name?.trim() || null })
    .eq("id", userId);
  if (profileError) return json({ error: profileError.message }, 500);

  const { error: rolesError } = await admin.from("user_roles").insert(
    roles.map((role) => ({ user_id: userId, tenant_id: tenantId, role, granted_by: caller.id })),
  );
  if (rolesError) return json({ error: rolesError.message }, 500);

  return json({ user_id: userId, tenant_id: tenantId, email, roles });
});
