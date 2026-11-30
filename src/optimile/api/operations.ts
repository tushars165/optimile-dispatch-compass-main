// Data access for the operational roles (Dispatch Manager first). Reads go
// through RLS (tenant members see their tenant); every write is an RPC that
// re-checks the caller's role. Live values that change with the clock (time
// to breach, route health) are derived here from stored timestamps.
import { supabase } from "@/integrations/supabase/client";
import type {
  AlertEvent,
  AlertRow,
  CommitRow,
  Delivery,
  Depot,
  Driver,
  Escalation,
  ExecutionStep,
  PolicyCheck,
  Recovery,
  RecoveryAction,
  RecoveryActionType,
  RouteRow,
  Severity,
  Stop,
  TenantPolicies,
  Vehicle,
} from "@/integrations/supabase/types";
import { AuthApiError } from "../auth/api";

export type {
  AlertEvent,
  AlertRow,
  CommitRow,
  Delivery,
  Depot,
  Driver,
  Escalation,
  ExecutionStep,
  PolicyCheck,
  Recovery,
  RecoveryAction,
  RecoveryActionType,
  RouteRow,
  Severity,
  Stop,
  Vehicle,
};

function fail(error: { message: string } | null): asserts error is null {
  if (error) throw new AuthApiError(error.message);
}

// delivery columns readable by every tenant member (contact details excluded)
const DELIVERY_COLUMNS =
  "id, tenant_id, stop_id, code, priority, priority_reason, package_count, package_weight_kg, status, penalty_exposure, contract_value, created_at, updated_at";

const MIN = 60_000;
export const minutesUntil = (iso: string | null | undefined) =>
  iso ? Math.round((new Date(iso).getTime() - Date.now()) / MIN) : null;
export const minutesSince = (iso: string | null | undefined) =>
  iso ? Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / MIN)) : null;

export function clockTime(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

export function agoLabel(iso: string | null | undefined) {
  const m = minutesSince(iso);
  if (m === null) return "—";
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h ${m % 60}m ago` : `${Math.floor(h / 24)}d ago`;
}

export const alertRef = (a: Pick<AlertRow, "number">) => `ALT-${a.number}`;
export const recoveryRef = (r: Pick<Recovery, "number">) => `REC-${r.number}`;
export const escalationRef = (e: Pick<Escalation, "number">) => `ESC-${e.number}`;
export const commitRef = (c: Pick<CommitRow, "number">) => `CMT-${c.number}`;
export const money = (n: number | null | undefined) =>
  n === null || n === undefined ? "—" : `$${Math.round(n).toLocaleString()}`;

// ---------------------------------------------------------------------------
// Snapshot of today's operation with derived fields
// ---------------------------------------------------------------------------

export interface StopView extends Stop {
  delivery: Delivery | null;
  eta: string | null;
  /** minutes until the SLA window closes (negative once closed) */
  timeToBreach: number | null;
  /** projected minutes late against the window end (positive = late) */
  projectedLateness: number | null;
  done: boolean;
  atRisk: boolean;
  breached: boolean;
  riskLevel: "Critical" | "High" | "Medium" | null;
}

export type RouteHealth = "On Track" | "At Risk" | "Breached";

export interface RouteView extends RouteRow {
  driver: Driver | null;
  vehicle: Vehicle | null;
  depot: Depot | null;
  stops: StopView[];
  totalStops: number;
  completedStops: number;
  failedStops: number;
  remainingStops: number;
  stopsAtRisk: number;
  health: RouteHealth;
  /** minutes to the soonest at-risk window close among open stops */
  worstSlaCountdown: number | null;
  shiftRemainingMinutes: number | null;
  remainingPackages: number;
}

export interface DriverView extends Driver {
  depot: Depot | null;
  route: RouteView | null;
  remainingStops: number;
  shiftRemainingMinutes: number | null;
  loadPackages: number;
  capacityStatus: "Available" | "Near Limit" | "Exceeded";
  executionRisk: "Critical" | "High" | "Medium" | null;
  signalActive: boolean;
  feasibility: {
    canReassign: boolean;
    canRescue: boolean;
    canLoadTransfer: boolean;
    reasons: { reassign: string | null; rescue: string | null; loadTransfer: string | null };
  };
}

export interface DeliveryView extends Delivery {
  stop: StopView;
  route: RouteView;
  driver: Driver | null;
}

export interface OpsSnapshot {
  depots: Depot[];
  routes: RouteView[];
  drivers: DriverView[];
  deliveries: DeliveryView[];
  alerts: AlertRow[];
  vehicles: Vehicle[];
  policies: TenantPolicies | null;
  loadedAt: string;
}

function deriveStop(stop: Stop, delivery: Delivery | null): StopView {
  const done = stop.status === "completed" || stop.status === "failed";
  const eta = done ? stop.completed_at : (stop.current_eta ?? stop.planned_eta);
  const timeToBreach = done ? null : minutesUntil(stop.sla_end);
  const projectedLateness =
    done || !eta
      ? null
      : Math.round((new Date(eta).getTime() - new Date(stop.sla_end).getTime()) / MIN);
  const breached = !done && timeToBreach !== null && timeToBreach < 0;
  const atRisk = !done && !breached && projectedLateness !== null && projectedLateness > -10;
  const riskLevel = breached
    ? "Critical"
    : atRisk && (delivery?.priority === "vip" || (timeToBreach ?? 999) <= 30)
      ? "Critical"
      : atRisk
        ? "High"
        : !done && (timeToBreach ?? 999) <= 45
          ? "Medium"
          : null;
  return {
    ...stop,
    delivery,
    eta,
    timeToBreach,
    projectedLateness,
    done,
    atRisk,
    breached,
    riskLevel,
  };
}

function routeHealth(stops: StopView[], delay: number): RouteHealth {
  if (stops.some((s) => s.breached)) return "Breached";
  if (stops.some((s) => s.atRisk) || delay > 15) return "At Risk";
  return "On Track";
}

export async function loadOpsSnapshot(): Promise<OpsSnapshot> {
  const today = new Date().toISOString().slice(0, 10);
  const [depots, drivers, vehicles, routes, alerts, policies] = await Promise.all([
    supabase.from("depots").select("*").order("code"),
    supabase.from("drivers").select("*").order("code"),
    supabase.from("vehicles").select("*").order("code"),
    supabase.from("routes").select("*").gte("service_date", today).order("code"),
    supabase
      .from("alerts")
      .select("*")
      .neq("status", "closed")
      .order("detected_at", { ascending: false }),
    supabase.from("tenant_policies").select("*").maybeSingle(),
  ]);
  fail(depots.error);
  fail(drivers.error);
  fail(vehicles.error);
  fail(routes.error);
  fail(alerts.error);
  fail(policies.error);

  const routeIds = (routes.data ?? []).map((r) => r.id);
  const stopsRes = routeIds.length
    ? await supabase.from("stops").select("*").in("route_id", routeIds).order("sequence")
    : { data: [] as Stop[], error: null };
  fail(stopsRes.error);
  const stopIds = (stopsRes.data ?? []).map((s) => s.id);
  const deliveriesRes = stopIds.length
    ? await supabase.from("deliveries").select(DELIVERY_COLUMNS).in("stop_id", stopIds)
    : { data: [] as Delivery[], error: null };
  fail(deliveriesRes.error);

  const depotById = new Map((depots.data ?? []).map((d) => [d.id, d]));
  const driverById = new Map((drivers.data ?? []).map((d) => [d.id, d]));
  const vehicleById = new Map((vehicles.data ?? []).map((v) => [v.id, v]));
  const deliveryByStop = new Map(
    ((deliveriesRes.data ?? []) as Delivery[]).map((d) => [
      d.stop_id,
      {
        ...d,
        penalty_exposure: Number(d.penalty_exposure),
        contract_value: d.contract_value === null ? null : Number(d.contract_value),
      },
    ]),
  );

  const routeViews: RouteView[] = (routes.data ?? []).map((r) => {
    const stops = (stopsRes.data ?? [])
      .filter((s) => s.route_id === r.id)
      .map((s) => deriveStop(s, deliveryByStop.get(s.id) ?? null));
    const open = stops.filter((s) => !s.done);
    const risky = open.filter((s) => s.atRisk || s.breached);
    const driver = r.driver_id ? (driverById.get(r.driver_id) ?? null) : null;
    return {
      ...r,
      driver,
      vehicle: r.vehicle_id ? (vehicleById.get(r.vehicle_id) ?? null) : null,
      depot: r.depot_id ? (depotById.get(r.depot_id) ?? null) : null,
      stops,
      totalStops: stops.length,
      completedStops: stops.filter((s) => s.status === "completed").length,
      failedStops: stops.filter((s) => s.status === "failed").length,
      remainingStops: open.length,
      stopsAtRisk: risky.length,
      health: routeHealth(stops, r.delay_minutes),
      worstSlaCountdown: risky.length ? Math.min(...risky.map((s) => s.timeToBreach ?? 0)) : null,
      shiftRemainingMinutes: minutesUntil(driver?.shift_end),
      remainingPackages: open.reduce((sum, s) => sum + (s.delivery?.package_count ?? 0), 0),
    };
  });

  const driverViews: DriverView[] = (drivers.data ?? []).map((d) => {
    const route = routeViews.find((r) => r.driver_id === d.id) ?? null;
    const load = route?.remainingPackages ?? 0;
    const shiftRemaining = minutesUntil(d.shift_end);
    const capacityStatus =
      load > d.package_capacity
        ? "Exceeded"
        : load > d.package_capacity * 0.85
          ? "Near Limit"
          : "Available";
    const signalActive = (minutesSince(d.last_signal_at) ?? 999) <= 10;
    const executionRisk =
      route?.health === "Breached"
        ? "Critical"
        : route?.health === "At Risk"
          ? route.stopsAtRisk > 2
            ? "High"
            : "Medium"
          : null;

    const blocker = (forRescue: boolean): string | null => {
      if (d.execution_state === "Offline" || !signalActive)
        return "Driver offline / no recent signal";
      if (d.hos_status === "BLOCKED") return "Blocked by hours-of-service rules";
      if (shiftRemaining !== null && shiftRemaining < 90)
        return "Less than 90 minutes of shift left";
      if (capacityStatus === "Exceeded") return "Vehicle capacity exceeded";
      if (forRescue && route && route.health !== "On Track") return "Own route is at risk";
      return null;
    };
    const reassign = blocker(false);
    const rescue = blocker(true);
    const transfer = capacityStatus !== "Available" ? "Not enough spare capacity" : reassign;
    return {
      ...d,
      depot: d.depot_id ? (depotById.get(d.depot_id) ?? null) : null,
      route,
      remainingStops: route?.remainingStops ?? 0,
      shiftRemainingMinutes: shiftRemaining,
      loadPackages: load,
      capacityStatus,
      executionRisk,
      signalActive,
      feasibility: {
        canReassign: !reassign,
        canRescue: !rescue,
        canLoadTransfer: !transfer,
        reasons: { reassign, rescue, loadTransfer: transfer },
      },
    };
  });

  const deliveryViews: DeliveryView[] = routeViews.flatMap((route) =>
    route.stops
      .filter((s) => s.delivery)
      .map((stop) => ({ ...(stop.delivery as Delivery), stop, route, driver: route.driver })),
  );

  return {
    depots: depots.data ?? [],
    routes: routeViews,
    drivers: driverViews,
    deliveries: deliveryViews,
    alerts: (alerts.data ?? []) as AlertRow[],
    vehicles: vehicles.data ?? [],
    policies: policies.data
      ? {
          ...policies.data,
          vip_penalty_limit: Number(policies.data.vip_penalty_limit),
          cost_authorization_limit: Number(policies.data.cost_authorization_limit),
        }
      : null,
    loadedAt: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Alerts
// ---------------------------------------------------------------------------

export async function listAlertHistory(sinceDays: number | null): Promise<AlertRow[]> {
  let query = supabase
    .from("alerts")
    .select("*")
    .eq("status", "closed")
    .order("closed_at", { ascending: false });
  if (sinceDays !== null)
    query = query.gte("detected_at", new Date(Date.now() - sinceDays * 86_400_000).toISOString());
  const { data, error } = await query;
  fail(error);
  return (data ?? []) as AlertRow[];
}

export async function getAlert(alertId: string) {
  const [alert, events] = await Promise.all([
    supabase.from("alerts").select("*").eq("id", alertId).single(),
    supabase.from("alert_events").select("*").eq("alert_id", alertId).order("created_at"),
  ]);
  fail(alert.error);
  fail(events.error);
  return { alert: alert.data as AlertRow, events: events.data ?? [] };
}

export async function createManualAlert(input: {
  entityType: AlertRow["entity_type"];
  entityId: string;
  severity: Severity;
  risk: string;
  description: string;
}) {
  const { data, error } = await supabase.rpc("create_manual_alert", {
    _entity_type: input.entityType,
    _entity_id: input.entityId,
    _severity: input.severity,
    _risk: input.risk,
    _description: input.description,
  });
  fail(error);
  return data;
}

export async function getDeliveryContact(deliveryId: string) {
  const { data, error } = await supabase.rpc("delivery_contact", { _delivery_id: deliveryId });
  fail(error);
  return data?.[0] ?? null;
}

export async function vipDecision(
  deliveryId: string,
  decision: "accept-delay" | "reroute" | "escalate",
  notes: string,
) {
  const { data, error } = await supabase.rpc("vip_delivery_decision", {
    _delivery_id: deliveryId,
    _decision: decision,
    _notes: notes,
  });
  fail(error);
  return data;
}

// ---------------------------------------------------------------------------
// Recovery workflow
// ---------------------------------------------------------------------------

export async function startRecovery(source: Recovery["trigger_source"], sourceId: string) {
  const { data, error } = await supabase.rpc("start_recovery", {
    _source: source,
    _source_id: sourceId,
  });
  fail(error);
  return data;
}

export interface RecoveryBundle {
  recovery: Recovery;
  actions: RecoveryAction[];
  escalations: Escalation[];
  commit: CommitRow | null;
  steps: ExecutionStep[];
  alert: AlertRow | null;
  policy: PolicyCheck | null;
}

export async function getRecovery(recoveryId: string): Promise<RecoveryBundle> {
  const [rec, actions, escalations, commits, policy] = await Promise.all([
    supabase.from("recoveries").select("*").eq("id", recoveryId).single(),
    supabase.from("recovery_actions").select("*").eq("recovery_id", recoveryId).order("created_at"),
    supabase
      .from("escalations")
      .select("*")
      .eq("recovery_id", recoveryId)
      .order("requested_at", { ascending: false }),
    supabase
      .from("commits")
      .select("*")
      .eq("recovery_id", recoveryId)
      .order("committed_at", { ascending: false })
      .limit(1),
    supabase.rpc("recovery_policy_check", { _recovery_id: recoveryId }),
  ]);
  fail(rec.error);
  fail(actions.error);
  fail(escalations.error);
  fail(commits.error);
  fail(policy.error);
  const commit = (commits.data?.[0] as CommitRow | undefined) ?? null;
  let steps: ExecutionStep[] = [];
  if (commit) {
    const s = await supabase
      .from("execution_steps")
      .select("*")
      .eq("commit_id", commit.id)
      .order("sequence");
    fail(s.error);
    steps = s.data ?? [];
  }
  let alert: AlertRow | null = null;
  if (rec.data.alert_id) {
    const a = await supabase.from("alerts").select("*").eq("id", rec.data.alert_id).maybeSingle();
    alert = (a.data as AlertRow | null) ?? null;
  }
  const p = policy.data?.[0];
  return {
    recovery: rec.data,
    actions: (actions.data ?? []) as RecoveryAction[],
    escalations: (escalations.data ?? []).map((e) => ({
      ...e,
      threshold_value: e.threshold_value === null ? null : Number(e.threshold_value),
      actual_value: e.actual_value === null ? null : Number(e.actual_value),
    })),
    commit,
    steps,
    alert,
    policy: p
      ? {
          vip_exposure: Number(p.vip_exposure),
          vip_limit: Number(p.vip_limit),
          cost_limit: Number(p.cost_limit),
          requires_escalation: p.requires_escalation,
        }
      : null,
  };
}

/** most recent recovery that is still open (draft → committed), if any */
export async function getActiveRecoveryId(): Promise<string | null> {
  const { data, error } = await supabase
    .from("recoveries")
    .select("id")
    .neq("status", "closed")
    .order("updated_at", { ascending: false })
    .limit(1);
  fail(error);
  return data?.[0]?.id ?? null;
}

export async function addRecoveryAction(input: {
  recoveryId: string;
  type: RecoveryActionType;
  sourceDriverId: string | null;
  targetDriverId: string | null;
  deliveryIds: string[];
  note?: string;
}) {
  const { data, error } = await supabase.rpc("add_recovery_action", {
    _recovery_id: input.recoveryId,
    _type: input.type,
    _source_driver: input.sourceDriverId,
    _target_driver: input.targetDriverId,
    _delivery_ids: input.deliveryIds,
    _note: input.note ?? "",
  });
  fail(error);
  return data;
}

export async function removeRecoveryAction(actionId: string) {
  const { error } = await supabase.rpc("remove_recovery_action", { _action_id: actionId });
  fail(error);
}

export async function requestEscalation(input: {
  recoveryId: string;
  justification: string;
  breachType: Escalation["breach_type"];
  policyName: string;
  threshold: number;
  actual: number;
}) {
  const { data, error } = await supabase.rpc("request_escalation", {
    _recovery_id: input.recoveryId,
    _justification: input.justification,
    _breach_type: input.breachType,
    _policy_name: input.policyName,
    _threshold: input.threshold,
    _actual: input.actual,
  });
  fail(error);
  return data;
}

export async function decideEscalation(
  escalationId: string,
  decision: "approved" | "rejected" | "clarify",
  notes: string,
  conditions: string[] = [],
) {
  const { error } = await supabase.rpc("decide_escalation", {
    _escalation_id: escalationId,
    _decision: decision,
    _notes: notes,
    _conditions: conditions,
  });
  fail(error);
}

export async function commitRecovery(
  recoveryId: string,
  justification: string,
  acknowledgments: Record<string, boolean>,
  evidence: Record<string, unknown>,
) {
  const { data, error } = await supabase.rpc("commit_recovery", {
    _recovery_id: recoveryId,
    _justification: justification,
    _acknowledgments: acknowledgments,
    _evidence: evidence,
  });
  fail(error);
  return data;
}

export async function closeRecovery(
  recoveryId: string,
  outcome: "successful" | "partial" | "failed",
  notes: string,
) {
  const { error } = await supabase.rpc("close_recovery", {
    _recovery_id: recoveryId,
    _outcome: outcome,
    _notes: notes,
  });
  fail(error);
}

// ---------------------------------------------------------------------------
// Execution
// ---------------------------------------------------------------------------

export interface CommitView extends CommitRow {
  recovery: Recovery | null;
  steps: ExecutionStep[];
}

export async function listCommits(): Promise<CommitView[]> {
  const { data, error } = await supabase
    .from("commits")
    .select("*")
    .order("committed_at", { ascending: false });
  fail(error);
  const commits = (data ?? []) as CommitRow[];
  if (!commits.length) return [];
  const [steps, recs] = await Promise.all([
    supabase
      .from("execution_steps")
      .select("*")
      .in(
        "commit_id",
        commits.map((c) => c.id),
      )
      .order("sequence"),
    supabase
      .from("recoveries")
      .select("*")
      .in(
        "id",
        commits.map((c) => c.recovery_id),
      ),
  ]);
  fail(steps.error);
  fail(recs.error);
  return commits.map((c) => ({
    ...c,
    recovery: recs.data?.find((r) => r.id === c.recovery_id) ?? null,
    steps: (steps.data ?? []).filter((s) => s.commit_id === c.id),
  }));
}

export async function getCommit(commitId: string): Promise<CommitView> {
  const all = await listCommits();
  const found = all.find((c) => c.id === commitId);
  if (!found) throw new AuthApiError("Execution record not found");
  return found;
}

// ---------------------------------------------------------------------------
// Impact projection (client-side, from the drafted actions)
// ---------------------------------------------------------------------------

export interface ImpactProjection {
  deliveriesMoved: number;
  vipMoved: number;
  penaltyProtected: number;
  deliveriesAtRiskBefore: number;
  deliveriesAtRiskAfter: number;
  driverLoad: { driver: DriverView; before: number; after: number; capacity: number }[];
  policy: PolicyCheck | null;
  escalationRequired: boolean;
}

// Assumes moved deliveries arrive on time with the receiving driver; a
// projection for the dispatcher, not a routing-engine prediction.
export function projectImpact(
  snapshot: OpsSnapshot,
  actions: RecoveryAction[],
  policy: PolicyCheck | null,
): ImpactProjection {
  const moved = new Set(actions.flatMap((a) => a.delivery_ids));
  const movedDeliveries = snapshot.deliveries.filter((d) => moved.has(d.id));
  const atRisk = (d: DeliveryView) => d.stop.atRisk || d.stop.breached;
  const before = snapshot.deliveries.filter(atRisk).length;
  const after = snapshot.deliveries.filter((d) => atRisk(d) && !moved.has(d.id)).length;

  const touched = new Set(
    actions.flatMap((a) => [a.source_driver_id, a.target_driver_id]).filter(Boolean) as string[],
  );
  const driverLoad = snapshot.drivers
    .filter((d) => touched.has(d.id))
    .map((driver) => {
      const incoming = actions
        .filter((a) => a.target_driver_id === driver.id)
        .flatMap((a) => a.delivery_ids)
        .reduce(
          (sum, id) => sum + (snapshot.deliveries.find((d) => d.id === id)?.package_count ?? 0),
          0,
        );
      const outgoing = movedDeliveries
        .filter((d) => d.route.driver_id === driver.id)
        .reduce((sum, d) => sum + d.package_count, 0);
      return {
        driver,
        before: driver.loadPackages,
        after: driver.loadPackages + incoming - outgoing,
        capacity: driver.package_capacity,
      };
    });

  return {
    deliveriesMoved: movedDeliveries.length,
    vipMoved: movedDeliveries.filter((d) => d.priority === "vip").length,
    penaltyProtected: movedDeliveries
      .filter(atRisk)
      .reduce((sum, d) => sum + d.penalty_exposure, 0),
    deliveriesAtRiskBefore: before,
    deliveriesAtRiskAfter: after,
    driverLoad,
    policy,
    escalationRequired: policy?.requires_escalation ?? false,
  };
}

export interface RecoverySummary extends Recovery {
  escalation: Escalation | null;
}

export async function listRecoveries(): Promise<RecoverySummary[]> {
  const [recs, escs] = await Promise.all([
    supabase.from("recoveries").select("*").order("updated_at", { ascending: false }),
    supabase.from("escalations").select("*").order("requested_at", { ascending: false }),
  ]);
  fail(recs.error);
  fail(escs.error);
  return (recs.data ?? []).map((r) => ({
    ...r,
    escalation: (escs.data ?? []).find((e) => e.recovery_id === r.id) ?? null,
  }));
}

// Header context shared by the dispatch screens
export function todayLabel() {
  return new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function shiftLabel(snapshot: OpsSnapshot | null) {
  const starts = (snapshot?.drivers ?? []).map((d) => d.shift_start).filter(Boolean) as string[];
  const ends = (snapshot?.drivers ?? []).map((d) => d.shift_end).filter(Boolean) as string[];
  if (!starts.length || !ends.length) return "No shift scheduled";
  const first = starts.reduce((a, b) => (a < b ? a : b));
  const last = ends.reduce((a, b) => (a > b ? a : b));
  return `Today's shift (${clockTime(first)} - ${clockTime(last)})`;
}

export async function profileEmails(userIds: (string | null)[]): Promise<Map<string, string>> {
  const ids = [...new Set(userIds.filter(Boolean) as string[])];
  if (!ids.length) return new Map();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, email, full_name")
    .in("id", ids);
  fail(error);
  return new Map((data ?? []).map((p) => [p.id, p.full_name || p.email]));
}
