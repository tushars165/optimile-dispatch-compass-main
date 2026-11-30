// Data access for the Super Admin portal. Reads go through RLS (super admins
// can see every tenant); every write is a security-definer RPC that re-checks
// the caller is a super admin.
import { supabase } from "@/integrations/supabase/client";
import type {
  EnforcementType,
  Plan,
  PlanEnforcement,
  PlanFeatures,
  PlanLimits,
  PlanTier,
  PlanVersion,
  PlatformSettings,
  SupportTicket,
  Tenant,
  TenantDirectoryRow,
  TenantStatus,
  TenantStatusChange,
  TicketAction,
  TicketEvent,
  UserPreferences,
} from "@/integrations/supabase/types";
import { AuthApiError, inviteUser } from "../auth/api";

export type {
  EnforcementType,
  Plan,
  PlanEnforcement,
  PlanFeatures,
  PlanLimits,
  PlanTier,
  PlanVersion,
  PlatformSettings,
  SupportTicket,
  Tenant,
  TenantDirectoryRow,
  TenantStatus,
  TicketAction,
  UserPreferences,
};

function fail(error: { message: string } | null): asserts error is null {
  if (error) throw new AuthApiError(error.message);
}

// ---------------------------------------------------------------------------
// Display helpers shared by the screens
// ---------------------------------------------------------------------------

export const TENANT_STATUS_LABELS: Record<TenantStatus, string> = {
  requested: "Requested",
  active: "Active",
  restricted: "Restricted",
  suspended: "Suspended",
  decommissioned: "Decommissioned",
};

export const TICKET_STATUS_LABELS: Record<
  SupportTicket["status"],
  "Open" | "Acknowledged" | "In Progress" | "Resolved"
> = {
  open: "Open",
  acknowledged: "Acknowledged",
  in_progress: "In Progress",
  resolved: "Resolved",
};

export const ticketRef = (t: Pick<SupportTicket, "number">) => `TKT-${t.number}`;
export const versionLabel = (v: number | null | undefined) => (v ? `v${v}` : "—");
export const limitLabel = (n: number | null | undefined) =>
  n === null || n === undefined ? "Unlimited" : n.toLocaleString();

export function formatDate(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function timeAgo(iso: string | null | undefined) {
  if (!iso) return "Never";
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

const DORMANT_AFTER_DAYS = 14;

export type ActivityStatus = "Active" | "Dormant" | "Never Activated";

export function activityStatus(lastSignIn: string | null): ActivityStatus {
  if (!lastSignIn) return "Never Activated";
  const days = (Date.now() - new Date(lastSignIn).getTime()) / 86_400_000;
  return days > DORMANT_AFTER_DAYS ? "Dormant" : "Active";
}

export const overUserLimit = (t: Pick<TenantDirectoryRow, "max_users" | "user_count">) =>
  t.max_users !== null && t.user_count > t.max_users;

export const isSlaBreached = (t: Pick<SupportTicket, "status" | "sla_due_at">) =>
  t.status !== "resolved" && new Date(t.sla_due_at).getTime() < Date.now();

// Risk flags derivable from platform data. Operational signals (cost, SLA of
// deliveries, integrations) need the dispatch data model and aren't included.
export function tenantRisks(t: TenantDirectoryRow): string[] {
  const risks: string[] = [];
  if (t.status === "suspended") risks.push("Suspended");
  if (t.status === "restricted") risks.push("Restricted");
  if (t.status === "requested") risks.push("Awaiting Review");
  if (overUserLimit(t)) risks.push("Plan Limit");
  if (t.breached_tickets > 0) risks.push("SLA Breached Ticket");
  if (!t.last_sign_in_at && t.status !== "decommissioned") risks.push("Never Activated");
  return risks;
}

// ---------------------------------------------------------------------------
// Tenants
// ---------------------------------------------------------------------------

export async function getTenantDirectory(): Promise<TenantDirectoryRow[]> {
  const { data, error } = await supabase.rpc("tenant_directory");
  fail(error);
  return (data ?? []).map((row) => ({
    ...row,
    plan_price: row.plan_price === null ? null : Number(row.plan_price),
  }));
}

export interface StatusChangeWithActor extends TenantStatusChange {
  changed_by_email: string | null;
}

export interface TenantDetail {
  tenant: Tenant;
  plan: Plan | null;
  version: PlanVersion | null;
  history: StatusChangeWithActor[];
  userCount: number;
  adminCount: number;
  openTickets: number;
  lastSignInAt: string | null;
}

export async function getTenantDetail(tenantId: string): Promise<TenantDetail> {
  const [tenantRes, historyRes, directory] = await Promise.all([
    supabase.from("tenants").select("*").eq("id", tenantId).single(),
    supabase
      .from("tenant_status_history")
      .select("*")
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false }),
    getTenantDirectory(),
  ]);
  fail(tenantRes.error);
  fail(historyRes.error);
  const tenant = tenantRes.data;

  let version: PlanVersion | null = null;
  let plan: Plan | null = null;
  if (tenant.plan_version_id) {
    const { data, error } = await supabase
      .from("plan_versions")
      .select("*")
      .eq("id", tenant.plan_version_id)
      .single();
    fail(error);
    version = { ...data, price_monthly: Number(data.price_monthly) };
    const planRes = await supabase.from("plans").select("*").eq("id", data.plan_id).single();
    fail(planRes.error);
    plan = planRes.data;
  }

  const actorIds = [
    ...new Set((historyRes.data ?? []).map((h) => h.changed_by).filter(Boolean)),
  ] as string[];
  const emails = new Map<string, string>();
  if (actorIds.length) {
    const { data, error } = await supabase.from("profiles").select("id, email").in("id", actorIds);
    fail(error);
    for (const p of data ?? []) emails.set(p.id, p.email);
  }

  const row = directory.find((d) => d.id === tenantId);
  return {
    tenant,
    plan,
    version,
    history: (historyRes.data ?? []).map((h) => ({
      ...h,
      changed_by_email: h.changed_by ? (emails.get(h.changed_by) ?? null) : null,
    })),
    userCount: row?.user_count ?? 0,
    adminCount: row?.admin_count ?? 0,
    openTickets: row?.open_tickets ?? 0,
    lastSignInAt: row?.last_sign_in_at ?? null,
  };
}

export interface NewTenantInput {
  name: string;
  website?: string;
  industry?: string;
  country?: string;
  language?: string;
  currency?: string;
  timezone?: string;
  address_line?: string;
  city?: string;
  region?: string;
  postal_code?: string;
  staff_size?: string;
  expected_volume?: string;
  multi_region?: boolean;
  ai_allowed?: boolean;
  plan_id?: string;
  plan_override_reason?: string;
  admin: { firstName: string; lastName: string; email: string; phone?: string };
}

// Creates the tenant, then invites its first Tenant Admin. If the invite
// fails the tenant is removed again so no orphaned organization is left.
export async function createTenantWithAdmin(input: NewTenantInput) {
  const { admin, ...details } = input;
  const fullName = `${admin.firstName} ${admin.lastName}`.trim();
  const { data: tenantId, error } = await supabase.rpc("create_tenant", {
    _details: {
      ...details,
      primary_contact_name: fullName || null,
      primary_contact_email: admin.email.trim().toLowerCase(),
      primary_contact_phone: admin.phone || null,
    },
  });
  fail(error);

  try {
    await inviteUser({ email: admin.email, fullName, roles: ["tenant-admin"], tenantId });
  } catch (err) {
    await supabase.from("tenants").delete().eq("id", tenantId);
    throw err;
  }
  return tenantId;
}

export type TenantAction = "activate" | "restrict" | "suspend" | "resume" | "decommission";

export async function setTenantStatus(tenantId: string, action: TenantAction, reason: string) {
  const { data, error } = await supabase.rpc("set_tenant_status", {
    _tenant_id: tenantId,
    _action: action,
    _reason: reason,
  });
  fail(error);
  return data;
}

export async function setTenantPlan(tenantId: string, planId: string, reason = "") {
  const { error } = await supabase.rpc("set_tenant_plan", {
    _tenant_id: tenantId,
    _plan_id: planId,
    _reason: reason,
  });
  fail(error);
}

export async function setTenantAi(tenantId: string, allowed: boolean) {
  const { error } = await supabase.rpc("set_tenant_ai", {
    _tenant_id: tenantId,
    _allowed: allowed,
  });
  fail(error);
}

// ---------------------------------------------------------------------------
// Plans
// ---------------------------------------------------------------------------

export interface PlanSummary extends Plan {
  current: PlanVersion | null;
  tenantCount: number;
}

export async function listPlans(): Promise<PlanSummary[]> {
  const [plansRes, versionsRes, tenantsRes] = await Promise.all([
    supabase.from("plans").select("*").order("created_at"),
    supabase.from("plan_versions").select("*"),
    supabase.from("tenants").select("plan_version_id, status"),
  ]);
  fail(plansRes.error);
  fail(versionsRes.error);
  fail(tenantsRes.error);

  const versions = new Map(
    (versionsRes.data ?? []).map((v) => [v.id, { ...v, price_monthly: Number(v.price_monthly) }]),
  );
  const counts = new Map<string, number>();
  for (const t of tenantsRes.data ?? []) {
    if (t.status === "decommissioned" || !t.plan_version_id) continue;
    const planId = versions.get(t.plan_version_id)?.plan_id;
    if (planId) counts.set(planId, (counts.get(planId) ?? 0) + 1);
  }
  return (plansRes.data ?? []).map((p) => ({
    ...p,
    current: p.current_version_id ? (versions.get(p.current_version_id) ?? null) : null,
    tenantCount: counts.get(p.id) ?? 0,
  }));
}

export async function listPlanVersions(planId: string): Promise<PlanVersion[]> {
  const { data, error } = await supabase
    .from("plan_versions")
    .select("*")
    .eq("plan_id", planId)
    .order("version", { ascending: false });
  fail(error);
  return (data ?? []).map((v) => ({ ...v, price_monthly: Number(v.price_monthly) }));
}

export interface PlanInput {
  planId: string | null;
  name: string;
  tier: PlanTier;
  description: string;
  features: PlanFeatures;
  limits: PlanLimits;
  enforcement: PlanEnforcement;
  regions: string[];
  priceMonthly: number;
  changeNote?: string;
}

export async function savePlan(input: PlanInput) {
  const { data, error } = await supabase.rpc("save_plan", {
    _plan_id: input.planId,
    _name: input.name,
    _tier: input.tier,
    _description: input.description,
    _features: input.features,
    _limits: input.limits,
    _enforcement: input.enforcement,
    _regions: input.regions,
    _price_monthly: input.priceMonthly,
    _change_note: input.changeNote ?? "",
  });
  fail(error);
  return data;
}

export async function setPlanStatus(planId: string, status: Plan["status"]) {
  const { error } = await supabase.rpc("set_plan_status", { _plan_id: planId, _status: status });
  fail(error);
}

// ---------------------------------------------------------------------------
// Support tickets
// ---------------------------------------------------------------------------

export interface TicketRow extends SupportTicket {
  tenant_name: string;
}

export async function listTickets(): Promise<TicketRow[]> {
  const [ticketsRes, tenantsRes] = await Promise.all([
    supabase.from("support_tickets").select("*").order("created_at", { ascending: false }),
    supabase.from("tenants").select("id, name"),
  ]);
  fail(ticketsRes.error);
  fail(tenantsRes.error);
  const names = new Map((tenantsRes.data ?? []).map((t) => [t.id, t.name]));
  return (ticketsRes.data ?? []).map((t) => ({
    ...t,
    tenant_name: names.get(t.tenant_id) ?? "Unknown tenant",
  }));
}

export interface TicketDetail {
  ticket: TicketRow;
  events: (TicketEvent & { actor_email: string | null })[];
  tenant: Pick<Tenant, "id" | "name" | "status" | "ai_allowed">;
  planLabel: string | null;
  raisedBy: string | null;
  tenantTicketsLast30Days: number;
  similarTicketsLast30Days: number;
}

export async function getTicketDetail(ticketId: string): Promise<TicketDetail> {
  const { data: ticket, error } = await supabase
    .from("support_tickets")
    .select("*")
    .eq("id", ticketId)
    .single();
  fail(error);

  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const [tenantRes, eventsRes, recentRes] = await Promise.all([
    supabase
      .from("tenants")
      .select("id, name, status, ai_allowed, plan_version_id")
      .eq("id", ticket.tenant_id)
      .single(),
    supabase.from("ticket_events").select("*").eq("ticket_id", ticketId).order("created_at"),
    supabase
      .from("support_tickets")
      .select("tenant_id, category")
      .gte("created_at", since)
      .neq("id", ticketId),
  ]);
  fail(tenantRes.error);
  fail(eventsRes.error);
  fail(recentRes.error);

  let planLabel: string | null = null;
  if (tenantRes.data.plan_version_id) {
    const { data: v } = await supabase
      .from("plan_versions")
      .select("version, plan_id")
      .eq("id", tenantRes.data.plan_version_id)
      .single();
    if (v) {
      const { data: p } = await supabase.from("plans").select("name").eq("id", v.plan_id).single();
      planLabel = p ? `${p.name} (${versionLabel(v.version)})` : null;
    }
  }

  const people = [
    ...new Set(
      [ticket.created_by, ...(eventsRes.data ?? []).map((e) => e.actor_id)].filter(Boolean),
    ),
  ] as string[];
  const emails = new Map<string, string>();
  if (people.length) {
    const { data } = await supabase.from("profiles").select("id, email").in("id", people);
    for (const p of data ?? []) emails.set(p.id, p.email);
  }

  const recent = recentRes.data ?? [];
  return {
    ticket: { ...ticket, tenant_name: tenantRes.data.name },
    events: (eventsRes.data ?? []).map((e) => ({
      ...e,
      actor_email: e.actor_id ? (emails.get(e.actor_id) ?? null) : null,
    })),
    tenant: tenantRes.data,
    planLabel,
    raisedBy: ticket.created_by ? (emails.get(ticket.created_by) ?? null) : null,
    tenantTicketsLast30Days: recent.filter((r) => r.tenant_id === ticket.tenant_id).length,
    similarTicketsLast30Days: recent.filter((r) => r.category === ticket.category).length,
  };
}

export async function ticketAction(ticketId: string, action: TicketAction, reason: string) {
  const { error } = await supabase.rpc("ticket_action", {
    _ticket_id: ticketId,
    _action: action,
    _reason: reason,
  });
  fail(error);
}

// Raised from the tenant side; included here so the API surface is complete.
export async function createTicket(input: {
  tenantId: string;
  userId: string;
  subject: string;
  description: string;
  category: SupportTicket["category"];
  priority: SupportTicket["priority"];
  tags?: string[];
}) {
  const { data, error } = await supabase
    .from("support_tickets")
    .insert({
      tenant_id: input.tenantId,
      created_by: input.userId,
      subject: input.subject,
      description: input.description,
      category: input.category,
      priority: input.priority,
      tags: input.tags ?? [],
    })
    .select("*")
    .single();
  fail(error);
  return data;
}

// ---------------------------------------------------------------------------
// Platform settings & personal preferences
// ---------------------------------------------------------------------------

export async function getPlatformSettings(): Promise<PlatformSettings> {
  const { data, error } = await supabase.from("platform_settings").select("*").single();
  fail(error);
  return data;
}

export type PlatformSettingsInput = Partial<
  Omit<PlatformSettings, "id" | "updated_at" | "updated_by">
>;

export async function updatePlatformSettings(changes: PlatformSettingsInput, userId: string) {
  const { data, error } = await supabase
    .from("platform_settings")
    .update({ ...changes, updated_by: userId })
    .eq("id", true)
    .select("*")
    .single();
  fail(error);
  return data;
}

const DEFAULT_PREFERENCES: Omit<UserPreferences, "user_id" | "updated_at"> = {
  theme: "system",
  density: "comfortable",
  language: "en-US",
  email_notifications: true,
  in_app_notifications: true,
  severity_preference: "all",
};

export async function getMyPreferences(userId: string): Promise<UserPreferences> {
  const { data, error } = await supabase
    .from("user_preferences")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  fail(error);
  return data ?? { user_id: userId, updated_at: new Date().toISOString(), ...DEFAULT_PREFERENCES };
}

export async function saveMyPreferences(
  userId: string,
  changes: Partial<Omit<UserPreferences, "user_id" | "updated_at">>,
) {
  const { data, error } = await supabase
    .from("user_preferences")
    .upsert({ user_id: userId, ...changes })
    .select("*")
    .single();
  fail(error);
  return data;
}

// ---------------------------------------------------------------------------
// Aggregates for the dashboard / overview screens
// ---------------------------------------------------------------------------

export interface PlatformOverview {
  totalTenants: number;
  byStatus: Record<TenantStatus, number>;
  activeSubscriptions: number;
  openTickets: number;
  // sum of current plan list prices for active / restricted tenants. An
  // estimate from the catalogue, not billed revenue.
  estimatedMrr: number;
  growth: { month: string; tenants: number; estimatedMrr: number }[];
  planMix: { name: string; tier: PlanTier | null; count: number }[];
  atRisk: (TenantDirectoryRow & { risks: string[] })[];
  aiEnabled: number;
  aiDisabled: number;
}

export function buildOverview(
  tenants: TenantDirectoryRow[],
  tickets: Pick<SupportTicket, "status">[],
): PlatformOverview {
  const byStatus: Record<TenantStatus, number> = {
    requested: 0,
    active: 0,
    restricted: 0,
    suspended: 0,
    decommissioned: 0,
  };
  for (const t of tenants) byStatus[t.status] += 1;

  const live = tenants.filter((t) => t.status === "active" || t.status === "restricted");
  const billable = (list: TenantDirectoryRow[]) =>
    list.reduce((sum, t) => sum + (t.plan_price ?? 0), 0);

  const growth = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    const existing = tenants.filter(
      (t) => new Date(t.created_at) < end && t.status !== "decommissioned",
    );
    growth.push({
      month: new Date(end.getFullYear(), end.getMonth() - 1, 1).toLocaleString(undefined, {
        month: "short",
      }),
      tenants: existing.length,
      estimatedMrr: billable(
        existing.filter((t) => t.status === "active" || t.status === "restricted"),
      ),
    });
  }

  const mix = new Map<string, { name: string; tier: PlanTier | null; count: number }>();
  for (const t of tenants) {
    if (t.status === "decommissioned") continue;
    const key = t.plan_name ?? "No plan";
    const entry = mix.get(key) ?? { name: key, tier: t.plan_tier, count: 0 };
    entry.count += 1;
    mix.set(key, entry);
  }

  return {
    totalTenants: tenants.filter((t) => t.status !== "decommissioned").length,
    byStatus,
    activeSubscriptions: live.filter((t) => t.plan_id).length,
    openTickets: tickets.filter((t) => t.status !== "resolved").length,
    estimatedMrr: billable(live),
    growth,
    planMix: [...mix.values()].sort((a, b) => b.count - a.count),
    atRisk: tenants
      .map((t) => ({ ...t, risks: tenantRisks(t) }))
      .filter((t) => t.risks.length > 0 && t.status !== "decommissioned"),
    aiEnabled: tenants.filter((t) => t.ai_allowed && t.status !== "decommissioned").length,
    aiDisabled: tenants.filter((t) => !t.ai_allowed && t.status !== "decommissioned").length,
  };
}

// Mean hours from a ticket being raised to its first super admin action
// (acknowledge / escalate / flag / resolve). null when nothing has been handled.
export async function getAverageFirstResponseHours(): Promise<number | null> {
  const [eventsRes, ticketsRes] = await Promise.all([
    supabase.from("ticket_events").select("ticket_id, created_at").neq("action", "created"),
    supabase.from("support_tickets").select("id, created_at"),
  ]);
  fail(eventsRes.error);
  fail(ticketsRes.error);

  const firstResponse = new Map<string, number>();
  for (const e of eventsRes.data ?? []) {
    const at = new Date(e.created_at).getTime();
    const prev = firstResponse.get(e.ticket_id);
    if (prev === undefined || at < prev) firstResponse.set(e.ticket_id, at);
  }
  const waits = (ticketsRes.data ?? [])
    .filter((t) => firstResponse.has(t.id))
    .map((t) => (firstResponse.get(t.id)! - new Date(t.created_at).getTime()) / 3_600_000);
  return waits.length ? waits.reduce((a, b) => a + b, 0) / waits.length : null;
}
