import { supabase, setRememberMe } from "@/integrations/supabase/client";
import type { AppRole, Profile, Tenant, UserRole } from "@/integrations/supabase/types";

export type { AppRole, Profile, Tenant, UserRole };

export const ROLE_LABELS: Record<AppRole, string> = {
  "super-admin": "Super Admin",
  "tenant-admin": "Tenant Admin",
  "dispatch-manager": "Dispatch Manager",
  "fleet-supervisor": "Fleet Supervisor",
  driver: "Driver",
  "operations-manager": "Operations Manager",
};

export const TENANT_ROLES: AppRole[] = [
  "tenant-admin",
  "dispatch-manager",
  "operations-manager",
  "fleet-supervisor",
  "driver",
];

// Order used to pick a landing screen when a user holds several roles.
const ROLE_PRIORITY: AppRole[] = ["super-admin", "tenant-admin", ...TENANT_ROLES.slice(1)];

export function primaryRole(roles: AppRole[]): AppRole | null {
  return ROLE_PRIORITY.find((r) => roles.includes(r)) ?? null;
}

// Roles whose screens read and write real data. Tenant Admin, Fleet Supervisor
// and Driver are still the original mock screens pending their own rollout
// (see memory optimile-role-api-rollout), so sign-in does not open them yet.
// An account holding only Tenant Admin sees a "not available yet" screen that
// names it; Fleet Supervisor and Driver are additionally in HIDDEN_ROLES below,
// so they never surface at all. Add a role here once its screens are wired.
export const WIRED_ROLES: AppRole[] = ["super-admin", "dispatch-manager", "operations-manager"];

export function isWiredRole(role: AppRole | string | null): boolean {
  return !!role && (WIRED_ROLES as string[]).includes(role);
}

// Roles that must not be visible anywhere in the product yet — not as a named
// "coming soon" placeholder, not in a role picker, not in any admin screen.
// An account holding only a hidden role is treated exactly like one with no
// role at all. Lift a role out of here (and into WIRED_ROLES once its screens
// are real) to reveal it again.
const HIDDEN_ROLES: AppRole[] = ["fleet-supervisor", "driver"];

export function visibleRoles(roles: AppRole[]): AppRole[] {
  return roles.filter((r) => !HIDDEN_ROLES.includes(r));
}

/** the role to land on: the highest-priority *wired* role the account holds, or null if none */
export function primaryWiredRole(roles: AppRole[]): AppRole | null {
  return ROLE_PRIORITY.find((r) => WIRED_ROLES.includes(r) && roles.includes(r)) ?? null;
}

export interface Access {
  profile: Profile | null;
  roles: AppRole[];
  tenant: Tenant | null;
}

export class AuthApiError extends Error {}

// Why this account may not use the app right now, or null when it may.
export function accessBlockReason(access: Access): string | null {
  if (access.profile && !access.profile.is_active) {
    return "Your account has been deactivated. Contact your administrator.";
  }
  if (access.tenant?.status === "suspended") {
    return "Your organization's access is suspended. Contact OptiMile support.";
  }
  if (access.tenant?.status === "decommissioned") {
    return "Your organization has been decommissioned.";
  }
  return null;
}

function fail(error: { message: string } | null): asserts error is null {
  if (error) throw new AuthApiError(error.message);
}

function appUrl(path = "/") {
  return `${window.location.origin}${path}`;
}

// ---------------------------------------------------------------------------
// Session
// ---------------------------------------------------------------------------

export async function signIn(email: string, password: string, remember: boolean) {
  setRememberMe(remember);
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  fail(error);
  return data.session;
}

export async function signInWithProvider(provider: "google" | "azure") {
  const { error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: appUrl("/"), ...(provider === "azure" ? { scopes: "email" } : {}) },
  });
  fail(error);
}

// Self-service sign-up creates a new organization (tenant) with the user as its
// tenant admin; see handle_new_user() in the migration.
export async function signUpOrganization(input: {
  fullName: string;
  companyName: string;
  email: string;
  password: string;
}) {
  const { data, error } = await supabase.auth.signUp({
    email: input.email.trim(),
    password: input.password,
    options: {
      emailRedirectTo: appUrl("/"),
      data: { full_name: input.fullName.trim(), company_name: input.companyName.trim() },
    },
  });
  fail(error);
  return { needsConfirmation: !data.session };
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  fail(error);
}

export async function requestPasswordReset(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: appUrl("/reset-password"),
  });
  fail(error);
}

export async function updatePassword(newPassword: string) {
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  fail(error);
}

export async function changePassword(email: string, currentPassword: string, newPassword: string) {
  // re-authenticate so a hijacked open session can't silently change the password
  const { error } = await supabase.auth.signInWithPassword({ email, password: currentPassword });
  if (error) throw new AuthApiError("Current password is incorrect");
  await updatePassword(newPassword);
}

export function validatePassword(password: string): string | null {
  if (password.length < 8) return "Use at least 8 characters";
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password)) return "Mix upper and lower case letters";
  if (!/\d/.test(password)) return "Include at least one number";
  return null;
}

// ---------------------------------------------------------------------------
// Profile & access
// ---------------------------------------------------------------------------

export async function fetchAccess(userId: string): Promise<Access> {
  const [profileRes, rolesRes] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", userId),
  ]);
  fail(profileRes.error);
  fail(rolesRes.error);

  const profile = profileRes.data;
  let tenant: Tenant | null = null;
  if (profile?.tenant_id) {
    const { data, error } = await supabase
      .from("tenants")
      .select("*")
      .eq("id", profile.tenant_id)
      .maybeSingle();
    fail(error);
    tenant = data;
  }

  return { profile, roles: (rolesRes.data ?? []).map((r) => r.role), tenant };
}

export async function updateProfile(
  userId: string,
  changes: Pick<Profile, "full_name" | "phone" | "job_title">,
) {
  const { data, error } = await supabase
    .from("profiles")
    .update(changes)
    .eq("id", userId)
    .select("*")
    .single();
  fail(error);
  return data;
}

// ---------------------------------------------------------------------------
// Provisioning (tenant admins / super admins)
// ---------------------------------------------------------------------------

export interface TenantMember extends Profile {
  roles: AppRole[];
}

export async function listTenantMembers(tenantId: string): Promise<TenantMember[]> {
  const [profilesRes, rolesRes] = await Promise.all([
    supabase.from("profiles").select("*").eq("tenant_id", tenantId).order("created_at"),
    supabase.from("user_roles").select("user_id, role").eq("tenant_id", tenantId),
  ]);
  fail(profilesRes.error);
  fail(rolesRes.error);

  const rolesByUser = new Map<string, AppRole[]>();
  for (const r of rolesRes.data ?? []) {
    rolesByUser.set(r.user_id, [...(rolesByUser.get(r.user_id) ?? []), r.role]);
  }
  return (profilesRes.data ?? []).map((p) => ({ ...p, roles: rolesByUser.get(p.id) ?? [] }));
}

export async function assignRole(userId: string, role: AppRole) {
  const { error } = await supabase.rpc("assign_role", { _user_id: userId, _role: role });
  fail(error);
}

export async function revokeRole(userId: string, role: AppRole) {
  const { error } = await supabase.rpc("revoke_role", { _user_id: userId, _role: role });
  fail(error);
}

export async function setUserActive(userId: string, active: boolean) {
  const { error } = await supabase.rpc("set_user_active", { _user_id: userId, _active: active });
  fail(error);
}

export async function inviteUser(input: {
  email: string;
  fullName?: string;
  roles: AppRole[];
  tenantId?: string;
  tenantName?: string;
}) {
  const { data, error } = await supabase.functions.invoke("invite-user", {
    body: {
      email: input.email,
      full_name: input.fullName,
      roles: input.roles,
      tenant_id: input.tenantId,
      tenant_name: input.tenantName,
      redirect_to: appUrl("/reset-password?invite=1"),
    },
  });
  if (error) {
    // surface the function's own error message rather than the generic wrapper
    const context = (error as { context?: Response }).context;
    const body = context ? await context.json().catch(() => null) : null;
    throw new AuthApiError(body?.error ?? error.message);
  }
  return data as { user_id: string; tenant_id: string; email: string; roles: AppRole[] };
}
