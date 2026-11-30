import {
  CheckCircle,
  XCircle,
  AlertCircle,
  Clock,
  Calendar,
  Shield,
  Filter,
  ChevronDown,
  FileText,
  Eye,
  DollarSign,
  Info,
  MapPin,
  TrendingUp,
  TrendingDown,
  Lightbulb,
} from "lucide-react";
import { useState } from "react";
import {
  agoLabel,
  clockTime,
  commitRef,
  money,
  recoveryRef,
  shiftLabel,
  todayLabel,
} from "../api/operations";
import {
  ACTION_LABELS,
  ALERT_TYPE_LABELS,
  durationLabel,
  inRange,
  windowRange,
  type GovernanceData,
  type TimeWindow,
} from "../api/governance";
import { useGovernance } from "../api/useGovernance";

type OutcomeStatus = "successful" | "partial" | "failed";

const CLASSIFICATION: Record<OutcomeStatus, string> = {
  successful: "Full success - all objectives achieved",
  partial: "Partial success - some deliveries protected, others missed or at risk",
  failed: "Failed - objectives not achieved",
};

const FAILURE_TYPES: Record<string, string> = {
  technical: "System / integration failure",
  human: "Driver did not acknowledge in time",
  external: "External constraint (site, customer, traffic)",
};

function whenLabel(iso: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString()
    ? clockTime(iso)
    : `${d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}, ${clockTime(iso)}`;
}

const tally = <T,>(items: T[], key: (item: T) => string | null) => {
  const map = new Map<string, T[]>();
  items.forEach((item) => {
    const k = key(item);
    if (k) map.set(k, [...(map.get(k) ?? []), item]);
  });
  return [...map.entries()];
};

function buildOutcomes(data: GovernanceData, window: TimeWindow) {
  const range = windowRange(window);
  const closed = data.recoveries.filter(
    (r) => r.status === "closed" && r.closure_outcome && inRange(r.closed_at, range),
  );
  const rows = closed.map((r) => {
    const outcome = r.closure_outcome as OutcomeStatus;
    const commit = data.commits.find((c) => c.recovery_id === r.id) ?? null;
    const alert = data.alerts.find((a) => a.id === r.alert_id) ?? null;
    const escalation = data.escalations.find((e) => e.recovery_id === r.id) ?? null;
    const ev = (commit?.evidence ?? {}) as Record<string, number | undefined>;
    const moved = Number(ev["deliveriesMoved"] ?? 0);
    const vip = Number(ev["vipMoved"] ?? 0);
    const protectedPenalty = Number(ev["penaltyProtected"] ?? 0);
    const incurred = Number(alert?.cost_impact ?? 0);
    const failedSteps = commit?.steps.filter((st) => st.status === "failed") ?? [];
    const okSteps = commit?.steps.filter((st) => st.status === "success") ?? [];
    return {
      id: r.id,
      recoveryId: recoveryRef(r),
      commitId: commit ? commitRef(commit) : "No commit",
      outcomeStatus: outcome,
      completionTime: whenLabel(r.closed_at),
      totalDuration: durationLabel(
        (new Date(r.closed_at!).getTime() - new Date(r.created_at).getTime()) / 60_000,
      ),
      slaImpact:
        outcome === "failed"
          ? alert?.sla_outcome === "breached"
            ? "SLA breached"
            : "Deliveries not protected"
          : `${outcome === "partial" ? "Moved" : "Protected"} ${moved} ${moved === 1 ? "delivery" : "deliveries"}${vip ? ` (${vip} VIP)` : ""}`,
      costImpact: incurred
        ? `${money(incurred)} penalty incurred`
        : protectedPenalty
          ? `${money(protectedPenalty)} exposure protected`
          : "No penalty recorded",
      actionType: data.actions.find((a) => a.recovery_id === r.id)?.action_type ?? null,
      alertType: alert?.alert_type ?? null,
      constraints: failedSteps.map(
        (st) =>
          (st.failure_type ? FAILURE_TYPES[st.failure_type] : null) ?? "Execution step failed",
      ),
      outcomeDetail: {
        classification: CLASSIFICATION[outcome],
        rootCauseSummary: alert
          ? `${ALERT_TYPE_LABELS[alert.alert_type]}: ${alert.primary_risk_driver}`
          : `Recovery started from a ${r.trigger_source}`,
        whatWorked:
          outcome === "failed"
            ? okSteps.length
              ? `${okSteps.length} of ${commit?.steps.length} execution steps completed`
              : "None recorded"
            : (r.closure_notes ?? `${okSteps.length} execution steps completed`),
        whatConstrained: failedSteps.length
          ? failedSteps
              .map(
                (st) =>
                  `${st.description}${st.technical_details ? ` (${st.technical_details})` : ""}`,
              )
              .join("; ")
          : outcome === "successful"
            ? "None recorded"
            : (r.closure_notes ?? "Not recorded"),
        slaDelta:
          ev["atRiskBefore"] !== undefined
            ? `At-risk deliveries ${ev["atRiskBefore"]} → ${ev["atRiskAfter"] ?? "?"} at commit`
            : alert?.sla_outcome
              ? `SLA outcome: ${alert.sla_outcome}`
              : "Not recorded",
        costDelta: incurred
          ? `${money(incurred)} penalty incurred`
          : protectedPenalty
            ? `${money(protectedPenalty)} penalty exposure moved off at-risk stops; intervention cost not modeled`
            : "No penalty recorded; intervention cost not modeled",
        policyAlignment: escalation
          ? `${escalation.status === "approved" ? "Approved" : escalation.status === "rejected" ? "Rejected" : "Requested"} exception to ${escalation.policy_name ?? "policy"} (${escalation.ref})`
          : "Within policy limits - no escalation needed",
      },
      auditRefs: data.decisions.filter((d) => d.recovery_id === r.id).map((d) => d.ref),
    };
  });

  const count = (o: OutcomeStatus) => rows.filter((r) => r.outcomeStatus === o).length;
  const rate = (list: typeof rows, o: OutcomeStatus) =>
    Math.round((list.filter((r) => r.outcomeStatus === o).length / list.length) * 100);
  const escalationsInWindow = data.escalations.filter((e) => inRange(e.requested_at, range));

  return {
    summary: {
      totalReviewed: rows.length,
      successful: count("successful"),
      partial: count("partial"),
      failed: count("failed"),
      effectivenessRate: rows.length ? Math.round((count("successful") / rows.length) * 100) : 0,
    },
    completedRecoveries: rows,
    learningSignals: {
      successPatterns: tally(rows, (r) => (r.actionType ? ACTION_LABELS[r.actionType] : null))
        .map(([pattern, list]) => ({
          pattern,
          frequency: list.length,
          successRate: rate(list, "successful"),
        }))
        .sort((a, b) => b.successRate - a.successRate || b.frequency - a.frequency)
        .slice(0, 4),
      failurePatterns: tally(rows, (r) => (r.alertType ? ALERT_TYPE_LABELS[r.alertType] : null))
        .map(([pattern, list]) => ({
          pattern,
          frequency: list.length,
          failureRate: rate(list, "failed"),
        }))
        .filter((p) => p.failureRate > 0)
        .sort((a, b) => b.failureRate - a.failureRate),
      partialSuccessConstraints: tally(
        rows.filter((r) => r.outcomeStatus !== "successful").flatMap((r) => r.constraints),
        (c) => c,
      ).map(([constraint, list]) => ({ constraint, occurrences: list.length })),
      policyFriction: tally(escalationsInWindow, (e) => e.policy_name ?? "Unnamed policy")
        .map(([policy, list]) => {
          const rejected = list.filter((e) => e.status === "rejected").length;
          const clarified = list.filter(
            (e) => e.status === "clarify" || e.clarification_response,
          ).length;
          return {
            policy,
            severity: rejected >= 2 || rejected / list.length >= 0.5 ? "high" : "medium",
            frictionIndicator: `${list.length} escalated · ${rejected} rejected · ${clarified} needed clarification`,
            friction: rejected + clarified,
          };
        })
        .filter((p) => p.friction > 0)
        .sort((a, b) => b.friction - a.friction),
    },
  };
}

export function OperationsOutcomes() {
  const [timeWindow, setTimeWindow] = useState<TimeWindow>("last-7-days");
  const [outcomeFilter, setOutcomeFilter] = useState<"all" | OutcomeStatus>("all");
  const [selectedRecoveryId, setSelectedRecoveryId] = useState<string | null>(null);

  const { data, error } = useGovernance();
  const contextData = {
    currentDate: todayLabel(),
    activeShift: shiftLabel(data?.snapshot ?? null),
    region: data?.snapshot.depots.map((d) => d.name).join(" · ") || "—",
    dataFreshness: data ? `Updated ${agoLabel(data.loadedAt)}` : "Loading…",
  };
  const outcomesData = data
    ? buildOutcomes(data, timeWindow)
    : buildOutcomes(
        {
          recoveries: [],
          commits: [],
          alerts: [],
          escalations: [],
          decisions: [],
          actions: [],
        } as unknown as GovernanceData,
        timeWindow,
      );

  const getOutcomeBadge = (status: OutcomeStatus) => {
    switch (status) {
      case "successful":
        return (
          <span className="px-3 py-1.5 bg-green-50 text-green-700 rounded-lg border border-green-200 uppercase text-xs font-medium flex items-center gap-2">
            <CheckCircle className="w-3 h-3" />
            Successful
          </span>
        );
      case "partial":
        return (
          <span className="px-3 py-1.5 bg-slate-100 text-slate-700 rounded-lg border border-slate-300 uppercase text-xs font-medium flex items-center gap-2">
            <AlertCircle className="w-3 h-3" />
            Partial
          </span>
        );
      case "failed":
        return (
          <span className="px-3 py-1.5 bg-slate-200 text-slate-700 rounded-lg border border-slate-300 uppercase text-xs font-medium flex items-center gap-2">
            <XCircle className="w-3 h-3" />
            Failed
          </span>
        );
    }
  };

  const filteredRecoveries = outcomesData.completedRecoveries.filter((recovery) => {
    return outcomeFilter === "all" || recovery.outcomeStatus === outcomeFilter;
  });

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b-2 border-slate-300 sticky top-0 z-10 shadow-sm">
        <div className="px-6 py-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-3">
            <div>
              <div className="flex items-center gap-3 mb-1">
                <h1 className="text-slate-900 font-medium">Outcomes</h1>
                <span className="px-2 py-1 bg-slate-100 text-slate-700 text-xs rounded border border-slate-300 uppercase font-medium">
                  Governance Review
                </span>
              </div>
              <p className="text-slate-600 text-sm">
                Completed recoveries — learning and governance only
              </p>
            </div>

            <div className="flex items-center gap-3">
              <div className="px-3 py-2 bg-slate-50 rounded-lg border border-slate-200">
                <div className="text-xs text-slate-600">Data Freshness</div>
                <div className="text-slate-900 text-sm">{contextData.dataFreshness}</div>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="px-6 py-6">
        <div className="max-w-[1400px] mx-auto space-y-6">
          {/* LAYER 0 — REVIEW CONTEXT */}
          <div className="bg-white rounded-lg border border-slate-300 shadow-sm p-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <div className="flex items-center gap-2 mb-1">
                  <Calendar className="w-4 h-4 text-slate-600" />
                  <span className="text-xs text-slate-600">Date</span>
                </div>
                <div className="text-sm text-slate-900">{contextData.currentDate}</div>
              </div>

              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <div className="flex items-center gap-2 mb-1">
                  <Clock className="w-4 h-4 text-slate-600" />
                  <span className="text-xs text-slate-600">Shift</span>
                </div>
                <div className="text-sm text-slate-900">{contextData.activeShift}</div>
              </div>

              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <div className="flex items-center gap-2 mb-1">
                  <MapPin className="w-4 h-4 text-slate-600" />
                  <span className="text-xs text-slate-600">Depots</span>
                </div>
                <div className="text-sm text-slate-900">{contextData.region}</div>
              </div>

              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <div className="flex items-center gap-2 mb-1">
                  <FileText className="w-4 h-4 text-slate-600" />
                  <span className="text-xs text-slate-600">Review Status</span>
                </div>
                <div className="text-sm text-slate-900">Post-Execution</div>
              </div>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-slate-600" />
                <span className="text-sm text-slate-700 font-medium">Filters:</span>
              </div>

              <div className="relative">
                <select
                  value={timeWindow}
                  onChange={(e) => setTimeWindow(e.target.value as any)}
                  className="pl-3 pr-8 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-700 appearance-none cursor-pointer hover:bg-slate-100 transition-colors"
                >
                  <option value="today">Today</option>
                  <option value="last-7-days">Last 7 Days</option>
                  <option value="last-30-days">Last 30 Days</option>
                </select>
                <ChevronDown className="w-4 h-4 text-slate-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              <div className="relative">
                <select
                  value={outcomeFilter}
                  onChange={(e) => setOutcomeFilter(e.target.value as any)}
                  className="pl-3 pr-8 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-700 appearance-none cursor-pointer hover:bg-slate-100 transition-colors"
                >
                  <option value="all">All Outcomes</option>
                  <option value="successful">Successful</option>
                  <option value="partial">Partial</option>
                  <option value="failed">Failed</option>
                </select>
                <ChevronDown className="w-4 h-4 text-slate-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          </div>

          {/* LAYER 1 — OUTCOME SUMMARY (Decision-Level) */}
          <div className="bg-white rounded-lg border border-slate-300 shadow-sm p-6">
            <h2 className="text-slate-900 font-medium mb-4">Outcome Summary</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              <div className="p-4 bg-slate-50 rounded-lg border border-slate-300">
                <div className="text-xs text-slate-600 mb-2">Total Reviewed</div>
                <div className="text-3xl text-slate-900 font-medium">
                  {outcomesData.summary.totalReviewed}
                </div>
              </div>

              <div className="p-4 bg-slate-50 rounded-lg border border-slate-300">
                <div className="text-xs text-slate-600 mb-2">Successful</div>
                <div className="text-3xl text-slate-900 font-medium">
                  {outcomesData.summary.successful}
                </div>
              </div>

              <div className="p-4 bg-slate-50 rounded-lg border border-slate-300">
                <div className="text-xs text-slate-600 mb-2">Partial</div>
                <div className="text-3xl text-slate-900 font-medium">
                  {outcomesData.summary.partial}
                </div>
              </div>

              <div className="p-4 bg-slate-50 rounded-lg border border-slate-300">
                <div className="text-xs text-slate-600 mb-2">Failed</div>
                <div className="text-3xl text-slate-900 font-medium">
                  {outcomesData.summary.failed}
                </div>
              </div>

              <div className="p-4 bg-blue-50 rounded-lg border border-blue-200">
                <div className="text-xs text-blue-700 mb-2">Effectiveness Rate</div>
                <div className="text-3xl text-blue-700 font-medium">
                  {outcomesData.summary.effectivenessRate}%
                </div>
              </div>
            </div>
          </div>

          {/* LAYER 2 — COMPLETED RECOVERY LIST */}
          <div className="space-y-4">
            {filteredRecoveries.length === 0 ? (
              <div className="bg-white rounded-lg border border-slate-300 p-12 text-center">
                <FileText className="w-12 h-12 text-slate-400 mx-auto mb-3" />
                <p className="text-slate-600">
                  {error
                    ? error
                    : data
                      ? "No closed recoveries in this window match the filter"
                      : "Loading outcomes…"}
                </p>
              </div>
            ) : (
              filteredRecoveries.map((recovery) => (
                <div
                  key={recovery.id}
                  className="bg-white rounded-lg border-2 border-slate-300 shadow-sm"
                >
                  <div className="p-5">
                    {/* Header Row */}
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-4">
                      <div className="flex-1">
                        <div className="flex flex-wrap items-center gap-3 mb-2">
                          <h3 className="text-slate-900 font-medium font-mono">
                            {recovery.recoveryId}
                          </h3>
                          {getOutcomeBadge(recovery.outcomeStatus)}
                        </div>
                        <div className="text-xs text-slate-600 mb-1">
                          Commit ID: {recovery.commitId}
                        </div>
                      </div>

                      <button
                        onClick={() =>
                          setSelectedRecoveryId(
                            selectedRecoveryId === recovery.id ? null : recovery.id,
                          )
                        }
                        className="flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-colors border border-slate-300"
                      >
                        <Eye className="w-4 h-4" />
                        <span className="text-sm">
                          {selectedRecoveryId === recovery.id ? "Hide Details" : "View Details"}
                        </span>
                      </button>
                    </div>

                    {/* Metrics Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                        <div className="flex items-center gap-2 mb-2">
                          <Clock className="w-4 h-4 text-slate-600" />
                          <span className="text-xs text-slate-700">Completion Time</span>
                        </div>
                        <div className="text-sm text-slate-900 font-medium">
                          {recovery.completionTime}
                        </div>
                      </div>

                      <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                        <div className="flex items-center gap-2 mb-2">
                          <Clock className="w-4 h-4 text-slate-600" />
                          <span className="text-xs text-slate-700">Total Duration</span>
                        </div>
                        <div className="text-sm text-slate-900 font-medium">
                          {recovery.totalDuration}
                        </div>
                      </div>

                      <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                        <div className="flex items-center gap-2 mb-2">
                          <Shield className="w-4 h-4 text-slate-600" />
                          <span className="text-xs text-slate-700">SLA Impact</span>
                        </div>
                        <div className="text-sm text-slate-900 font-medium">
                          {recovery.slaImpact}
                        </div>
                      </div>

                      <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                        <div className="flex items-center gap-2 mb-2">
                          <DollarSign className="w-4 h-4 text-slate-600" />
                          <span className="text-xs text-slate-700">Cost Impact</span>
                        </div>
                        <div className="text-sm text-slate-900 font-medium">
                          {recovery.costImpact}
                        </div>
                      </div>
                    </div>

                    {/* LAYER 3 — OUTCOME DETAIL (READ-ONLY GOVERNANCE VIEW) */}
                    {selectedRecoveryId === recovery.id && recovery.outcomeDetail && (
                      <div className="mt-5 pt-5 border-t-2 border-slate-200 space-y-4">
                        <h4 className="text-sm text-slate-900 font-medium mb-3 flex items-center gap-2">
                          <FileText className="w-4 h-4" />
                          Outcome Detail (Read-Only Governance View)
                        </h4>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                            <div className="text-xs text-slate-600 mb-2">
                              Outcome Classification
                            </div>
                            <div className="text-sm text-slate-900">
                              {recovery.outcomeDetail.classification}
                            </div>
                          </div>

                          <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                            <div className="text-xs text-slate-600 mb-2">Root Cause Summary</div>
                            <div className="text-sm text-slate-900">
                              {recovery.outcomeDetail.rootCauseSummary}
                            </div>
                          </div>

                          <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                            <div className="text-xs text-slate-600 mb-2">What Worked</div>
                            <div className="text-sm text-slate-900">
                              {recovery.outcomeDetail.whatWorked}
                            </div>
                          </div>

                          <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                            <div className="text-xs text-slate-600 mb-2">
                              What Constrained Success
                            </div>
                            <div className="text-sm text-slate-900">
                              {recovery.outcomeDetail.whatConstrained}
                            </div>
                          </div>

                          <div className="p-4 bg-blue-50 rounded-lg border border-blue-200">
                            <div className="text-xs text-blue-700 mb-2">SLA Delta vs Baseline</div>
                            <div className="text-sm text-blue-800 font-medium">
                              {recovery.outcomeDetail.slaDelta}
                            </div>
                          </div>

                          <div className="p-4 bg-blue-50 rounded-lg border border-blue-200">
                            <div className="text-xs text-blue-700 mb-2">Cost Delta vs Baseline</div>
                            <div className="text-sm text-blue-800 font-medium">
                              {recovery.outcomeDetail.costDelta}
                            </div>
                          </div>
                        </div>

                        <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                          <div className="text-xs text-slate-600 mb-2">Policy Alignment Notes</div>
                          <div className="text-sm text-slate-900">
                            {recovery.outcomeDetail.policyAlignment}
                          </div>
                        </div>

                        {/* LAYER 5 — AUDIT LINKAGE */}
                        <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                          <div className="flex items-start gap-2 text-xs">
                            <Shield className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
                            <div className="flex-1">
                              <div className="text-blue-900 font-medium mb-1">Audit Linkage</div>
                              <div className="text-blue-800">
                                Decision records:{" "}
                                <strong>
                                  {recovery.auditRefs.join(", ") || "none in the last 60 days"}
                                </strong>{" "}
                                • Execution record: <strong>{recovery.commitId}</strong>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* LAYER 4 — LEARNING SIGNALS */}
          <div className="bg-white rounded-lg border border-slate-300 shadow-sm p-6">
            <div className="flex items-center gap-2 mb-5">
              <Lightbulb className="w-5 h-5 text-slate-700" />
              <h2 className="text-slate-900 font-medium">Learning Signals</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {/* Success Patterns */}
              <div>
                <h3 className="text-xs text-slate-600 font-medium mb-3 uppercase flex items-center gap-2">
                  <TrendingUp className="w-4 h-4" />
                  Common Success Patterns
                </h3>
                <div className="space-y-2">
                  {outcomesData.learningSignals.successPatterns.length === 0 && (
                    <div className="text-sm text-slate-600">
                      No closed recoveries in this window
                    </div>
                  )}
                  {outcomesData.learningSignals.successPatterns.map((item, index) => (
                    <div key={index} className="p-3 bg-green-50 border border-green-200 rounded">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm text-slate-900">{item.pattern}</span>
                        <span className="text-xs text-green-700 font-medium">
                          {item.successRate}%
                        </span>
                      </div>
                      <div className="text-xs text-slate-600">
                        Frequency: {item.frequency} occurrences
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Failure Patterns */}
              <div>
                <h3 className="text-xs text-slate-600 font-medium mb-3 uppercase flex items-center gap-2">
                  <TrendingDown className="w-4 h-4" />
                  Common Failure Patterns
                </h3>
                <div className="space-y-2">
                  {outcomesData.learningSignals.failurePatterns.length === 0 && (
                    <div className="text-sm text-slate-600">
                      No failed recoveries in this window
                    </div>
                  )}
                  {outcomesData.learningSignals.failurePatterns.map((item, index) => (
                    <div key={index} className="p-3 bg-slate-100 border border-slate-300 rounded">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm text-slate-900">{item.pattern}</span>
                        <span className="text-xs text-slate-700 font-medium">
                          {item.failureRate}% failure
                        </span>
                      </div>
                      <div className="text-xs text-slate-600">
                        Frequency: {item.frequency} occurrences
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Partial Success Constraints */}
              <div>
                <h3 className="text-xs text-slate-600 font-medium mb-3 uppercase">
                  Partial Success Constraints
                </h3>
                <div className="space-y-2">
                  {outcomesData.learningSignals.partialSuccessConstraints.length === 0 && (
                    <div className="text-sm text-slate-600">No failed execution steps recorded</div>
                  )}
                  {outcomesData.learningSignals.partialSuccessConstraints.map((item, index) => (
                    <div
                      key={index}
                      className="p-3 bg-slate-50 border border-slate-200 rounded flex items-center justify-between"
                    >
                      <span className="text-sm text-slate-700">{item.constraint}</span>
                      <span className="text-sm text-slate-900 font-medium">
                        {item.occurrences}x
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Policy Friction Indicators */}
              <div>
                <h3 className="text-xs text-slate-600 font-medium mb-3 uppercase">
                  Policy Friction Indicators
                </h3>
                <div className="space-y-2">
                  {outcomesData.learningSignals.policyFriction.length === 0 && (
                    <div className="text-sm text-slate-600">
                      No rejected or clarified escalations in this window
                    </div>
                  )}
                  {outcomesData.learningSignals.policyFriction.map((item, index) => (
                    <div key={index} className="p-3 bg-slate-50 border border-slate-200 rounded">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm text-slate-900">{item.policy}</span>
                        <span
                          className={`px-2 py-0.5 rounded text-xs ${
                            item.severity === "high"
                              ? "bg-slate-200 text-slate-700"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {item.severity}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600">{item.frictionIndicator}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
              <div className="flex items-start gap-2 text-xs">
                <Info className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
                <span className="text-blue-800">
                  Learning signals are advisory only and feed policy and threshold review processes.
                  No configuration controls are available from this screen.
                </span>
              </div>
            </div>
          </div>

          {/* Governance Notice */}
          <div className="bg-slate-100 border border-slate-300 rounded-lg p-5">
            <div className="flex items-start gap-3">
              <Shield className="w-5 h-5 text-slate-700 flex-shrink-0 mt-0.5" />
              <div>
                <div className="text-slate-900 text-sm font-medium mb-1">
                  Post-Execution Governance Review
                </div>
                <p className="text-slate-700 text-sm">
                  This module provides read-only visibility into completed recovery outcomes for
                  governance learning. All records are finalized and immutable. Use this view to
                  assess decision effectiveness, understand SLA and cost impact, and extract
                  patterns for policy improvement. This module does not monitor execution, evaluate
                  individual performance, or enable interventions.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
