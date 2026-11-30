// Read models for the Operations Manager: escalations with their evidence,
// execution progress, recovery outcomes and the decision log. Reads go through
// RLS; the only writes are decide_escalation (ops) and respond_to_clarification
// (dispatch), both re-checked on the server.
import { supabase } from "@/integrations/supabase/client";
import type { DecisionLogRow } from "@/integrations/supabase/types";
import { AuthApiError, ROLE_LABELS, type AppRole } from "../auth/api";
import {
  alertRef,
  commitRef,
  escalationRef,
  listCommits,
  loadOpsSnapshot,
  minutesSince,
  minutesUntil,
  profileEmails,
  recoveryRef,
  type AlertRow,
  type CommitView,
  type DeliveryView,
  type Escalation,
  type OpsSnapshot,
  type Recovery,
  type RecoveryAction,
} from "./operations";

function fail(error: { message: string } | null): asserts error is null {
  if (error) throw new AuthApiError(error.message);
}

// ---------------------------------------------------------------------------
// Time windows
// ---------------------------------------------------------------------------

export type TimeWindow = "today" | "last-7-days" | "last-30-days";
const WINDOW_DAYS: Record<TimeWindow, number> = { today: 1, "last-7-days": 7, "last-30-days": 30 };
const HISTORY_DAYS = 60; // two 30-day windows, so trends can compare against the previous one

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

/** [start, end) of the window, or of the equally long window before it */
export function windowRange(w: TimeWindow, previous = false): [Date, Date] {
  const end = new Date(startOfToday().getTime() + 86_400_000);
  const days = WINDOW_DAYS[w];
  const start = new Date(end.getTime() - days * 86_400_000);
  if (!previous) return [start, end];
  return [new Date(start.getTime() - days * 86_400_000), start];
}

export function inRange(iso: string | null | undefined, [start, end]: [Date, Date]) {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return t >= start.getTime() && t < end.getTime();
}

export type Trend = "increasing" | "decreasing" | "stable";
export function trendOf(
  current: number,
  previous: number,
): { direction: Trend; changePercent: number } {
  if (previous === 0)
    return {
      direction: current > 0 ? "increasing" : "stable",
      changePercent: current > 0 ? 100 : 0,
    };
  const change = Math.round(((current - previous) / previous) * 100);
  return {
    direction: change > 5 ? "increasing" : change < -5 ? "decreasing" : "stable",
    changePercent: change,
  };
}

export function durationLabel(minutes: number | null | undefined) {
  if (minutes === null || minutes === undefined) return "—";
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
  const d = Math.floor(h / 24);
  return h % 24 ? `${d} d ${h % 24} h` : `${d} d`;
}

export const BREACH_LABELS: Record<Escalation["breach_type"], string> = {
  cost: "Cost",
  sla: "SLA",
  "cross-zone": "Cross-Zone",
};

export const ALERT_TYPE_LABELS: Record<AlertRow["alert_type"], string> = {
  "sla-risk": "SLA risk",
  "route-delay": "Route delay",
  "driver-issue": "Driver issue",
  "data-issue": "Data / signal issue",
  "manual-exception": "Manual exception",
};

export const ACTION_LABELS: Record<RecoveryAction["action_type"], string> = {
  reassign: "Delivery reassignment",
  rescue: "Rescue driver",
  transfer: "Load transfer",
  resequence: "Stop resequence",
};

// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------

export type SlaRisk = "Critical" | "High" | "Medium" | "Low";

export interface EscalationView extends Escalation {
  ref: string;
  recovery: Recovery | null;
  recoveryRef: string;
  alert: AlertRow | null;
  actions: RecoveryAction[];
  /** today's deliveries the plan moves */
  deliveries: DeliveryView[];
  requesterName: string;
  deciderName: string | null;
  ageMinutes: number;
  /** pending only: minutes left in the response window (negative once overdue) */
  minutesLeft: number | null;
  zones: string[];
  routesAffected: number;
  driversAffected: number;
  penaltyExposure: number;
  vipCount: number;
  slaRisk: SlaRisk;
  soonestBreachMinutes: number | null;
  summary: string;
}

export interface DecisionView extends DecisionLogRow {
  ref: string;
  actorName: string;
  roleLabel: string;
  recoveryRef: string | null;
  alertRef: string | null;
}

export interface GovernanceData {
  snapshot: OpsSnapshot;
  responseMinutes: number;
  escalations: EscalationView[];
  commits: CommitView[];
  recoveries: Recovery[];
  actions: RecoveryAction[];
  /** alerts detected in the last 60 days, open or closed */
  alerts: AlertRow[];
  decisions: DecisionView[];
  names: Map<string, string>;
  loadedAt: string;
}

export function describeAction(action: RecoveryAction, snapshot: OpsSnapshot) {
  const name = (id: string | null) =>
    snapshot.drivers.find((d) => d.id === id)?.display_name ?? "another driver";
  const n = action.delivery_ids.length;
  const what = n ? `${n} ${n === 1 ? "delivery" : "deliveries"}` : "the remaining stops";
  switch (action.action_type) {
    case "reassign":
      return `Reassign ${what} from ${name(action.source_driver_id)} to ${name(action.target_driver_id)}`;
    case "rescue":
      return `Dispatch ${name(action.target_driver_id)} to take over ${what} from ${name(action.source_driver_id)}`;
    case "transfer":
      return `Transfer ${what} from ${name(action.source_driver_id)} to ${name(action.target_driver_id)}`;
    default:
      return `Resequence ${what} on ${name(action.source_driver_id)}'s route`;
  }
}

function slaRiskOf(
  deliveries: DeliveryView[],
  alert: AlertRow | null,
): { risk: SlaRisk; soonest: number | null } {
  const open = deliveries.filter((d) => !d.stop.done);
  const times = open.map((d) => d.stop.timeToBreach).filter((t): t is number => t !== null);
  const soonest = times.length ? Math.min(...times) : minutesUntil(alert?.breach_at);
  if (open.some((d) => d.stop.breached) || (soonest !== null && soonest <= 0))
    return { risk: "Critical", soonest };
  if (soonest !== null && soonest <= 30) return { risk: "High", soonest };
  if (soonest !== null && soonest <= 90) return { risk: "Medium", soonest };
  return { risk: "Low", soonest };
}

// Which of the actor's roles made this kind of decision
const DECISION_AUTHORITY: Record<string, AppRole> = {
  "escalation-approval": "operations-manager",
  "escalation-rejection": "operations-manager",
};

function roleLabelFor(type: string, actorRole: string | null) {
  const roles = (actorRole ?? "").split(",").filter(Boolean) as AppRole[];
  const wanted = DECISION_AUTHORITY[type] ?? "dispatch-manager";
  const role = roles.includes(wanted) ? wanted : roles[0];
  return role ? (ROLE_LABELS[role] ?? role) : "System";
}

export async function loadGovernance(): Promise<GovernanceData> {
  const since = new Date(startOfToday().getTime() - HISTORY_DAYS * 86_400_000).toISOString();
  const [snapshot, commits, escs, recs, alerts, decisions] = await Promise.all([
    loadOpsSnapshot(),
    listCommits(),
    supabase.from("escalations").select("*").order("requested_at", { ascending: false }),
    supabase.from("recoveries").select("*").order("created_at", { ascending: false }),
    supabase
      .from("alerts")
      .select("*")
      .gte("detected_at", since)
      .order("detected_at", { ascending: false }),
    supabase
      .from("decision_log")
      .select("*")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(1000),
  ]);
  fail(escs.error);
  fail(recs.error);
  fail(alerts.error);
  fail(decisions.error);

  const recoveries = (recs.data ?? []) as Recovery[];
  const actionsRes = recoveries.length
    ? await supabase
        .from("recovery_actions")
        .select("*")
        .in(
          "recovery_id",
          recoveries.map((r) => r.id),
        )
        .order("created_at")
    : { data: [] as RecoveryAction[], error: null };
  fail(actionsRes.error);
  const actions = (actionsRes.data ?? []) as RecoveryAction[];

  const escalationRows = (escs.data ?? []).map((e) => ({
    ...e,
    threshold_value: e.threshold_value === null ? null : Number(e.threshold_value),
    actual_value: e.actual_value === null ? null : Number(e.actual_value),
  })) as Escalation[];
  const decisionRows = (decisions.data ?? []) as DecisionLogRow[];
  const names = await profileEmails([
    ...escalationRows.flatMap((e) => [e.requested_by, e.decided_by]),
    ...decisionRows.map((d) => d.actor_id),
    ...commits.map((c) => c.committed_by),
  ]);

  const alertRows = (alerts.data ?? []) as AlertRow[];
  const allAlerts = new Map([...snapshot.alerts, ...alertRows].map((a) => [a.id, a] as const));
  const recoveryById = new Map(recoveries.map((r) => [r.id, r]));
  const responseMinutes = snapshot.policies?.escalation_response_minutes ?? 30;

  const escalations: EscalationView[] = escalationRows.map((e) => {
    const recovery = recoveryById.get(e.recovery_id) ?? null;
    const alert = recovery?.alert_id ? (allAlerts.get(recovery.alert_id) ?? null) : null;
    const recActions = actions.filter((a) => a.recovery_id === e.recovery_id);
    const ids = new Set(recActions.flatMap((a) => a.delivery_ids));
    const deliveries = snapshot.deliveries.filter((d) => ids.has(d.id));
    const routes = new Set(deliveries.map((d) => d.route.id));
    const drivers = new Set(
      recActions
        .flatMap((a) => [a.source_driver_id, a.target_driver_id])
        .filter(Boolean) as string[],
    );
    const zones = [
      ...new Set(
        [...drivers]
          .map((id) => snapshot.drivers.find((d) => d.id === id)?.depot?.name)
          .concat(deliveries.map((d) => d.route.depot?.name))
          .filter(Boolean) as string[],
      ),
    ];
    const age = minutesSince(e.requested_at) ?? 0;
    // a clarification answer restarts the response clock
    const clockFrom = minutesSince(e.responded_at ?? e.requested_at) ?? 0;
    const { risk, soonest } = slaRiskOf(deliveries, alert);
    return {
      ...e,
      ref: escalationRef(e),
      recovery,
      recoveryRef: recovery ? recoveryRef(recovery) : "—",
      alert,
      actions: recActions,
      deliveries,
      requesterName: (e.requested_by && names.get(e.requested_by)) || "Unknown user",
      deciderName: e.decided_by ? (names.get(e.decided_by) ?? "Unknown user") : null,
      ageMinutes: age,
      minutesLeft: e.status === "pending" ? responseMinutes - clockFrom : null,
      zones,
      routesAffected: routes.size,
      driversAffected: drivers.size,
      penaltyExposure: deliveries.reduce((sum, d) => sum + d.penalty_exposure, 0),
      vipCount: deliveries.filter((d) => d.priority === "vip").length,
      slaRisk: risk,
      soonestBreachMinutes: soonest,
      summary:
        recActions.length === 1 && recActions[0]
          ? describeAction(recActions[0], snapshot)
          : recActions.length
            ? `${recActions.length} recovery actions across ${routes.size || drivers.size} routes`
            : (alert?.description ?? "Recovery plan"),
    };
  });

  return {
    snapshot,
    responseMinutes,
    escalations,
    commits,
    recoveries,
    actions,
    alerts: [...allAlerts.values()],
    decisions: decisionRows.map((d) => {
      const rec = d.recovery_id ? recoveryById.get(d.recovery_id) : null;
      const alert = d.alert_id ? allAlerts.get(d.alert_id) : null;
      return {
        ...d,
        ref: `DEC-${d.number}`,
        actorName: (d.actor_id && names.get(d.actor_id)) || "System",
        roleLabel: roleLabelFor(d.decision_type, d.actor_role),
        recoveryRef: rec ? recoveryRef(rec) : null,
        alertRef: alert ? alertRef(alert) : null,
      };
    }),
    names,
    loadedAt: new Date().toISOString(),
  };
}

export { commitRef };

/** pending first (most urgent), then the rest newest first */
export function sortForTriage(list: EscalationView[]) {
  return [...list].sort((a, b) => {
    const ap = a.status === "pending" ? 0 : a.status === "clarify" ? 1 : 2;
    const bp = b.status === "pending" ? 0 : b.status === "clarify" ? 1 : 2;
    if (ap !== bp) return ap - bp;
    if (ap === 0) return (a.minutesLeft ?? 0) - (b.minutesLeft ?? 0);
    return new Date(b.requested_at).getTime() - new Date(a.requested_at).getTime();
  });
}

export async function respondToClarification(escalationId: string, response: string) {
  const { error } = await supabase.rpc("respond_to_clarification", {
    _escalation_id: escalationId,
    _response: response,
  });
  fail(error);
}

/** sidebar badges: escalations awaiting a decision, executions still running */
export async function governanceCounts() {
  const [pending, running] = await Promise.all([
    supabase
      .from("escalations")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending"),
    supabase
      .from("commits")
      .select("id", { count: "exact", head: true })
      .eq("status", "in-progress"),
  ]);
  fail(pending.error);
  fail(running.error);
  return { pending: pending.count ?? 0, running: running.count ?? 0 };
}
