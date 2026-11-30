import {
  ArrowLeft,
  Shield,
  Lock,
  Clock,
  DollarSign,
  CheckCircle,
  XCircle,
  FileText,
  User,
  Calendar,
  TrendingUp,
  Info,
  Package,
  Route as RouteIcon,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { useState } from "react";
import { useAuth } from "../auth/AuthProvider";
import { clockTime, decideEscalation, money } from "../api/operations";
import { ACTION_LABELS, describeAction, durationLabel } from "../api/governance";
import { useGovernance } from "../api/useGovernance";

interface EscalationReviewProps {
  escalationId: string;
  onBack: () => void;
  onDecided: (decision: "approved" | "rejected" | "clarify") => void;
}

const STATUS_LABELS = {
  pending: "Awaiting decision",
  clarify: "Awaiting dispatcher clarification",
  approved: "Approved",
  rejected: "Rejected",
} as const;

export function EscalationReview({ escalationId, onBack, onDecided }: EscalationReviewProps) {
  const [decision, setDecision] = useState<"approve" | "reject" | "clarify" | null>(null);
  const [justification, setJustification] = useState("");
  const [showEvidence, setShowEvidence] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [conditions, setConditions] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const { session } = useAuth();
  const { data, error } = useGovernance();
  const esc = data?.escalations.find((e) => e.id === escalationId) ?? null;

  if (!data || !esc) {
    return (
      <div className="min-h-screen bg-slate-50 p-6">
        <button onClick={onBack} className="mb-4 text-sm text-blue-700 underline">
          Back to escalations
        </button>
        {error ? (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        ) : (
          <p className="text-sm text-slate-600">
            {data ? "Escalation not found." : "Loading escalation…"}
          </p>
        )}
      </div>
    );
  }

  const snapshot = data.snapshot;
  const ownRequest = esc.requested_by === session?.user.id;
  const decidable = esc.status === "pending" && !ownRequest;
  const threshold = esc.threshold_value ?? 0;
  const actual = esc.actual_value ?? 0;
  const deliveryCode = (id: string) => {
    const d = snapshot.deliveries.find((x) => x.id === id);
    return d ? `${d.code}${d.priority === "vip" ? " (VIP)" : ""}` : null;
  };

  const escalationData = {
    escalationId: esc.ref,
    recoveryId: esc.recoveryRef,
    submittedAt: clockTime(esc.requested_at),
    submittedDate: new Date(esc.requested_at).toLocaleDateString(undefined, {
      month: "long",
      day: "numeric",
      year: "numeric",
    }),
    submittedBy: esc.requesterName,
    currentStatus: STATUS_LABELS[esc.status],

    governance: {
      policyName: esc.policy_name ?? "Policy exception",
      policyThreshold: money(threshold),
      actualValue: money(actual),
      exceedanceAmount: money(Math.max(0, actual - threshold)),
      exceedancePercent:
        threshold > 0 ? `${Math.round(((actual - threshold) / threshold) * 100)}%` : "n/a",
    },

    requestedActions: esc.actions.map((a) => {
      const codes = a.delivery_ids.map(deliveryCode).filter(Boolean);
      return {
        id: a.id,
        type: ACTION_LABELS[a.action_type],
        description: describeAction(a, snapshot),
        scope: codes.length
          ? codes.join(", ")
          : `${a.delivery_ids.length} deliveries (no longer on today's manifest)`,
      };
    }),

    impactScope: {
      routes: esc.routesAffected,
      drivers: esc.driversAffected,
      deliveries: {
        total: esc.deliveries.length,
        vip: esc.vipCount,
      },
    },

    businessTradeoff: {
      penaltiesAvoided: money(esc.penaltyExposure),
      deliveriesProtected: esc.deliveries.length,
      vipDeliveriesProtected: esc.vipCount,
      soonestBreach:
        esc.soonestBreachMinutes === null
          ? "No SLA window open"
          : esc.soonestBreachMinutes <= 0
            ? `Breached ${durationLabel(-esc.soonestBreachMinutes)} ago`
            : `${durationLabel(esc.soonestBreachMinutes)} (${esc.slaRisk} risk)`,
    },

    supportingEvidence: {
      slaWindows: esc.deliveries.map((d) => ({
        deliveryId: d.code,
        customer: d.stop.customer_name,
        window: `${clockTime(d.stop.sla_start)} - ${clockTime(d.stop.sla_end)}`,
        penalty: money(d.penalty_exposure),
      })),
      riskFactors: esc.actions.flatMap((a) =>
        Object.entries(a.validations ?? {}).map(
          ([check, v]) =>
            `${check}: ${v?.status ?? "unknown"}${v?.message ? ` — ${v.message}` : ""}`,
        ),
      ),
      alternativesConsidered: "Not recorded on the recovery plan",
      assumptions: esc.alert
        ? `${esc.alert.primary_risk_driver}${esc.alert.description ? ` — ${esc.alert.description}` : ""}`
        : "No alert linked to this recovery",
    },

    dispatcherJustification: esc.justification,
  };

  const canSubmit = justification.trim().length >= 10;

  const handleDecision = () => {
    if (canSubmit) {
      setShowConfirmation(true);
    }
  };

  const confirmDecision = async () => {
    if (!decision) return;
    const outcome =
      decision === "approve" ? "approved" : decision === "reject" ? "rejected" : "clarify";
    setSubmitting(true);
    setSubmitError(null);
    try {
      await decideEscalation(
        esc.id,
        outcome,
        justification.trim(),
        decision === "approve"
          ? conditions
              .split("\n")
              .map((c) => c.trim())
              .filter(Boolean)
          : [],
      );
      onDecided(outcome);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Decision failed");
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* LAYER 0 — ENTRY CONTEXT (Neutral Orientation) */}
      <header className="bg-white border-b-2 border-slate-300 sticky top-0 z-10 shadow-sm">
        <div className="px-6 py-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="flex items-center gap-4">
              <button
                onClick={onBack}
                className="p-2 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                <ArrowLeft className="w-5 h-5 text-slate-700" />
              </button>
              <div>
                <h1 className="text-slate-900 font-medium">Escalation Review</h1>
                <p className="text-slate-600 text-sm">Operations Manager governance decision</p>
              </div>
            </div>

            {/* Context Info */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="px-3 py-2 bg-slate-50 rounded-lg border border-slate-200">
                <div className="text-xs text-slate-600 mb-1">Escalation ID</div>
                <div className="text-slate-900 font-mono text-sm">
                  {escalationData.escalationId}
                </div>
              </div>
              <div className="px-3 py-2 bg-slate-50 rounded-lg border border-slate-200">
                <div className="text-xs text-slate-600 mb-1">Recovery ID</div>
                <div className="text-slate-900 font-mono text-sm">{escalationData.recoveryId}</div>
              </div>
              <div className="px-3 py-2 bg-slate-50 rounded-lg border border-slate-200">
                <div className="text-xs text-slate-600 mb-1">Submitted By</div>
                <div className="text-slate-900 text-sm">{escalationData.submittedBy}</div>
              </div>
              <div className="px-3 py-2 bg-blue-50 rounded-lg border border-blue-300">
                <div className="text-xs text-blue-700 mb-1">Status</div>
                <div className="text-blue-900 text-sm font-medium">
                  {escalationData.currentStatus}
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="px-6 py-6">
        <div className="max-w-[1400px] mx-auto space-y-6">
          {/* LAYER 1 — GOVERNANCE VERDICT (Primary Focus - Why Approval Required) */}
          <div className="bg-white rounded-lg border-2 border-slate-400 shadow-md p-8">
            <div className="flex items-center gap-2 mb-6">
              <Shield className="w-6 h-6 text-slate-700" />
              <h2 className="text-slate-900 text-lg font-medium">Policy Exception Required</h2>
            </div>

            <div className="p-6 bg-slate-50 border-2 border-slate-300 rounded-lg">
              <div className="mb-5">
                <div className="text-xs text-slate-600 mb-2 uppercase font-medium">
                  Policy Breached
                </div>
                <div className="text-slate-900 font-medium text-lg mb-1">
                  {escalationData.governance.policyName}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
                <div className="p-4 bg-white border border-slate-300 rounded-lg">
                  <div className="text-xs text-slate-600 mb-1">Policy Threshold</div>
                  <div className="text-slate-900 font-medium text-lg">
                    {escalationData.governance.policyThreshold}
                  </div>
                </div>
                <div className="p-4 bg-white border border-slate-300 rounded-lg">
                  <div className="text-xs text-slate-600 mb-1">Actual Value</div>
                  <div className="text-slate-900 font-medium text-lg">
                    {escalationData.governance.actualValue}
                  </div>
                </div>
                <div className="p-4 bg-white border border-slate-300 rounded-lg">
                  <div className="text-xs text-slate-600 mb-1">Exceeds By</div>
                  <div className="text-slate-900 font-medium text-lg">
                    {escalationData.governance.exceedanceAmount}
                    <span className="text-sm text-slate-600 ml-1">
                      ({escalationData.governance.exceedancePercent})
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-4 bg-blue-50 border-2 border-blue-300 rounded-lg">
                <div className="flex items-center gap-2 text-blue-900 font-medium">
                  <Lock className="w-5 h-5 text-blue-700" />
                  <span>Approval is required before execution</span>
                </div>
              </div>
            </div>
          </div>

          {/* LAYER 2 — REQUESTED ACTION (What is Being Approved) */}
          <div className="bg-white rounded-lg border-2 border-slate-300 shadow-sm p-6">
            <div className="flex items-center gap-2 mb-5">
              <FileText className="w-5 h-5 text-slate-700" />
              <h2 className="text-slate-900 font-medium">Requested Actions</h2>
            </div>

            <div className="space-y-3 mb-5">
              {escalationData.requestedActions.map((action, index) => (
                <div key={action.id} className="p-5 bg-slate-50 border border-slate-300 rounded-lg">
                  <div className="flex items-start gap-3">
                    <div className="flex items-center justify-center w-8 h-8 bg-slate-700 text-white rounded-lg text-sm font-medium flex-shrink-0">
                      {index + 1}
                    </div>
                    <div className="flex-1">
                      <div className="text-sm font-medium text-slate-900 mb-2">{action.type}</div>
                      <p className="text-sm text-slate-700 mb-2">{action.description}</p>
                      <div className="text-xs text-slate-600">Scope: {action.scope}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Impact Scope Summary */}
            <div className="pt-4 border-t border-slate-200">
              <h3 className="text-xs text-slate-600 font-medium mb-3 uppercase">Impact Scope</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                  <div className="flex items-center gap-2 mb-2">
                    <RouteIcon className="w-3 h-3 text-blue-700" />
                    <span className="text-xs text-slate-600">Routes</span>
                  </div>
                  <div className="text-lg text-slate-900 font-medium">
                    {escalationData.impactScope.routes}
                  </div>
                </div>
                <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
                  <div className="flex items-center gap-2 mb-2">
                    <User className="w-3 h-3 text-green-700" />
                    <span className="text-xs text-slate-600">Drivers</span>
                  </div>
                  <div className="text-lg text-slate-900 font-medium">
                    {escalationData.impactScope.drivers}
                  </div>
                </div>
                <div className="p-3 bg-purple-50 border border-purple-200 rounded-lg">
                  <div className="flex items-center gap-2 mb-2">
                    <Package className="w-3 h-3 text-purple-700" />
                    <span className="text-xs text-slate-600">Deliveries</span>
                  </div>
                  <div className="text-lg text-slate-900 font-medium">
                    {escalationData.impactScope.deliveries.total}
                    {escalationData.impactScope.deliveries.vip > 0 && (
                      <span className="text-xs text-purple-700 ml-1">
                        ({escalationData.impactScope.deliveries.vip} VIP)
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* LAYER 3 — BUSINESS TRADE-OFF (Rationale) */}
          <div className="bg-white rounded-lg border-2 border-slate-300 shadow-sm p-6">
            <div className="flex items-center gap-2 mb-5">
              <TrendingUp className="w-5 h-5 text-slate-700" />
              <h2 className="text-slate-900 font-medium">Business Impact Analysis</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {/* Benefits */}
              <div>
                <h3 className="text-xs text-slate-600 font-medium mb-3 uppercase">If Approved</h3>
                <div className="space-y-3">
                  <div className="p-4 bg-green-50 border border-green-300 rounded-lg">
                    <div className="text-xs text-slate-600 mb-1">Penalty Exposure Protected</div>
                    <div className="text-2xl text-green-700 font-medium">
                      {escalationData.businessTradeoff.penaltiesAvoided}
                    </div>
                  </div>
                  <div className="p-4 bg-green-50 border border-green-300 rounded-lg">
                    <div className="text-xs text-slate-600 mb-1">Deliveries Protected</div>
                    <div className="text-2xl text-green-700 font-medium">
                      {escalationData.businessTradeoff.deliveriesProtected}
                      <span className="text-sm text-green-600 ml-2">
                        ({escalationData.businessTradeoff.vipDeliveriesProtected} VIP)
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Costs */}
              <div>
                <h3 className="text-xs text-slate-600 font-medium mb-3 uppercase">
                  Cost of Recovery
                </h3>
                <div className="space-y-3">
                  <div className="p-4 bg-slate-50 border border-slate-300 rounded-lg">
                    <div className="text-xs text-slate-600 mb-1">Intervention Cost</div>
                    <div className="text-base text-slate-700 font-medium">Not modeled</div>
                    <div className="text-xs text-slate-500 mt-1">
                      No recovery cost model is configured, so net benefit isn't calculated
                    </div>
                  </div>
                  <div className="p-4 bg-blue-50 border border-blue-300 rounded-lg">
                    <div className="text-xs text-slate-600 mb-1">Soonest SLA Window Close</div>
                    <div className="text-2xl text-blue-700 font-medium">
                      {escalationData.businessTradeoff.soonestBreach}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* LAYER 4 — SUPPORTING EVIDENCE (Secondary, Collapsible) */}
          <div className="bg-white rounded-lg border border-slate-300 shadow-sm">
            <button
              onClick={() => setShowEvidence(!showEvidence)}
              className="w-full p-5 flex items-center justify-between hover:bg-slate-50 transition-colors"
            >
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-slate-600" />
                <h2 className="text-slate-900 font-medium">Supporting Evidence</h2>
                <span className="text-xs text-slate-600">(Optional - Click to expand)</span>
              </div>
              {showEvidence ? (
                <ChevronUp className="w-5 h-5 text-slate-600" />
              ) : (
                <ChevronDown className="w-5 h-5 text-slate-600" />
              )}
            </button>

            {showEvidence && (
              <div className="px-5 pb-5 pt-2 border-t border-slate-200 space-y-4">
                {/* SLA Windows */}
                <div>
                  <h3 className="text-xs text-slate-600 font-medium mb-3 uppercase">SLA Windows</h3>
                  <div className="space-y-2">
                    {escalationData.supportingEvidence.slaWindows.length === 0 && (
                      <div className="text-sm text-slate-600">
                        No deliveries from today's manifest in this plan
                      </div>
                    )}
                    {escalationData.supportingEvidence.slaWindows.map((sla) => (
                      <div
                        key={sla.deliveryId}
                        className="p-3 bg-slate-50 border border-slate-200 rounded text-sm"
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-mono text-slate-900">{sla.deliveryId}</span>
                          <span className="text-slate-600">{sla.penalty}</span>
                        </div>
                        <div className="text-xs text-slate-600">
                          {sla.customer} • {sla.window}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Risk Factors */}
                <div>
                  <h3 className="text-xs text-slate-600 font-medium mb-2 uppercase">
                    Plan Validations
                  </h3>
                  <ul className="space-y-1">
                    {escalationData.supportingEvidence.riskFactors.length === 0 && (
                      <li className="text-sm text-slate-600">No validation results recorded</li>
                    )}
                    {escalationData.supportingEvidence.riskFactors.map((risk, index) => (
                      <li key={index} className="text-sm text-slate-700 flex items-start gap-2">
                        <span className="text-slate-400">•</span>
                        <span>{risk}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Alternatives */}
                <div>
                  <h3 className="text-xs text-slate-600 font-medium mb-2 uppercase">
                    Alternatives Considered
                  </h3>
                  <p className="text-sm text-slate-700">
                    {escalationData.supportingEvidence.alternativesConsidered}
                  </p>
                </div>

                {/* Assumptions */}
                <div>
                  <h3 className="text-xs text-slate-600 font-medium mb-2 uppercase">Assumptions</h3>
                  <p className="text-sm text-slate-700">
                    {escalationData.supportingEvidence.assumptions}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* LAYER 5 — DISPATCHER JUSTIFICATION (Human Context) */}
          <div className="bg-white rounded-lg border-2 border-slate-300 shadow-sm p-6">
            <div className="flex items-center gap-2 mb-4">
              <User className="w-5 h-5 text-slate-700" />
              <h2 className="text-slate-900 font-medium">Dispatcher Justification</h2>
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
              <p className="text-sm text-slate-700 leading-relaxed">
                {escalationData.dispatcherJustification}
              </p>
            </div>

            <div className="mt-3 flex items-center gap-2 text-xs text-slate-600">
              <Calendar className="w-3 h-3" />
              <span>
                Submitted: {escalationData.submittedAt} on {escalationData.submittedDate}
              </span>
            </div>

            {esc.clarification_response && (
              <div className="mt-4 space-y-2">
                <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-sm">
                  <div className="text-xs text-blue-700 mb-1 uppercase font-medium">
                    Clarification requested
                  </div>
                  <div className="text-slate-800">{esc.decision_notes ?? "See decision log"}</div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-sm">
                  <div className="text-xs text-slate-600 mb-1 uppercase font-medium">
                    Dispatcher answer · {clockTime(esc.responded_at)}
                  </div>
                  <div className="text-slate-800">{esc.clarification_response}</div>
                </div>
              </div>
            )}
          </div>

          {/* LAYER 6 — AUTHORITY & IRREVERSIBILITY STATEMENT */}
          <div className="bg-white rounded-lg border-2 border-slate-300 shadow-sm p-6">
            <div className="flex items-center gap-2 mb-5">
              <Shield className="w-5 h-5 text-slate-700" />
              <h2 className="text-slate-900 font-medium">
                Decision Authority & Execution Behavior
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
              <div className="p-4 bg-blue-50 border border-blue-300 rounded-lg">
                <div className="text-xs text-slate-600 mb-2">Approval Authority</div>
                <div className="text-slate-900 font-medium">Operations Manager</div>
              </div>
              <div className="p-4 bg-green-50 border border-green-300 rounded-lg">
                <div className="text-xs text-slate-600 mb-2">If Approved</div>
                <div className="text-slate-900 font-medium">Recovery executes</div>
              </div>
              <div className="p-4 bg-amber-50 border border-amber-300 rounded-lg">
                <div className="text-xs text-slate-600 mb-2">If Rejected</div>
                <div className="text-slate-900 font-medium">Returns to dispatcher</div>
              </div>
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="flex items-start gap-2 text-sm">
                <Info className="w-4 h-4 text-slate-600 flex-shrink-0 mt-0.5" />
                <span className="text-slate-700">
                  This decision will be permanently recorded in the audit log with your identity and
                  timestamp.
                </span>
              </div>
            </div>
          </div>

          {/* LAYER 7 — DECISION ACTION (Commitment) */}
          {!decidable && (
            <div className="bg-white rounded-lg border-2 border-slate-300 shadow-sm p-6">
              <div className="flex items-center gap-2 mb-4">
                <Lock className="w-5 h-5 text-slate-700" />
                <h2 className="text-slate-900 font-medium">
                  {esc.status === "pending"
                    ? "You cannot decide this escalation"
                    : `Decision: ${STATUS_LABELS[esc.status]}`}
                </h2>
              </div>
              {esc.status === "pending" ? (
                <p className="text-sm text-slate-700">
                  You submitted this escalation. Another Operations Manager must approve or reject
                  it.
                </p>
              ) : (
                <div className="space-y-2 text-sm text-slate-700">
                  <div>
                    {esc.status === "clarify" ? "Clarification requested" : "Decided"} by{" "}
                    <strong>{esc.deciderName}</strong> at {clockTime(esc.decided_at)}
                  </div>
                  {esc.decision_notes && (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                      {esc.decision_notes}
                    </div>
                  )}
                  {esc.conditions.length > 0 && (
                    <div>
                      Conditions:
                      <ul className="list-disc ml-5">
                        {esc.conditions.map((c) => (
                          <li key={c}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          {decidable && (
            <div className="bg-white rounded-lg border-2 border-blue-400 shadow-lg p-6">
              <div className="flex items-center gap-2 mb-5">
                <Shield className="w-6 h-6 text-blue-700" />
                <h2 className="text-slate-900 font-medium text-lg">Make Governance Decision</h2>
              </div>

              {/* Decision Options */}
              <div className="space-y-3 mb-6">
                <label
                  onClick={() => setDecision("approve")}
                  className={`flex items-start gap-3 p-4 rounded-lg border-2 cursor-pointer transition-all ${
                    decision === "approve"
                      ? "bg-green-50 border-green-400 shadow-md"
                      : "bg-white border-slate-300 hover:border-green-300"
                  }`}
                >
                  <div className="pt-0.5">
                    {decision === "approve" ? (
                      <CheckCircle className="w-5 h-5 text-green-600" />
                    ) : (
                      <div className="w-5 h-5 border-2 border-slate-300 rounded-full"></div>
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="text-sm text-slate-900 font-medium mb-1">
                      Approve Escalation
                    </div>
                    <p className="text-xs text-slate-600">
                      Authorize execution of this policy-breaching recovery plan
                    </p>
                  </div>
                </label>

                <label
                  onClick={() => setDecision("reject")}
                  className={`flex items-start gap-3 p-4 rounded-lg border-2 cursor-pointer transition-all ${
                    decision === "reject"
                      ? "bg-red-50 border-red-400 shadow-md"
                      : "bg-white border-slate-300 hover:border-red-300"
                  }`}
                >
                  <div className="pt-0.5">
                    {decision === "reject" ? (
                      <XCircle className="w-5 h-5 text-red-600" />
                    ) : (
                      <div className="w-5 h-5 border-2 border-slate-300 rounded-full"></div>
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="text-sm text-slate-900 font-medium mb-1">Reject Escalation</div>
                    <p className="text-xs text-slate-600">
                      Deny approval and return to Dispatch Manager for revision
                    </p>
                  </div>
                </label>

                <label
                  onClick={() => setDecision("clarify")}
                  className={`flex items-start gap-3 p-4 rounded-lg border-2 cursor-pointer transition-all ${
                    decision === "clarify"
                      ? "bg-blue-50 border-blue-400 shadow-md"
                      : "bg-white border-slate-300 hover:border-blue-300"
                  }`}
                >
                  <div className="pt-0.5">
                    {decision === "clarify" ? (
                      <Info className="w-5 h-5 text-blue-600" />
                    ) : (
                      <div className="w-5 h-5 border-2 border-slate-300 rounded-full"></div>
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="text-sm text-slate-900 font-medium mb-1">
                      Request Clarification
                    </div>
                    <p className="text-xs text-slate-600">
                      Ask Dispatch Manager to provide additional information
                    </p>
                  </div>
                </label>
              </div>

              {/* Justification Input */}
              <div className="mb-6">
                <label className="text-sm text-slate-900 font-medium mb-2 block flex items-center gap-2">
                  Decision Justification
                  <span className="px-2 py-0.5 bg-blue-100 text-blue-700 text-xs rounded border border-blue-300 uppercase font-medium">
                    Required
                  </span>
                </label>
                <textarea
                  value={justification}
                  onChange={(e) => setJustification(e.target.value)}
                  placeholder={
                    decision === "approve"
                      ? "Explain why you are approving this escalation despite policy breach..."
                      : decision === "reject"
                        ? "Explain why you are rejecting this escalation and what needs to change..."
                        : decision === "clarify"
                          ? "Specify what additional information you need before making a decision..."
                          : "Select a decision option above to provide justification..."
                  }
                  disabled={!decision}
                  className="w-full h-32 p-4 border-2 border-slate-300 rounded-lg text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-slate-100 disabled:cursor-not-allowed"
                />
                <div className="flex items-center justify-between mt-2">
                  <span className="text-xs text-slate-600">
                    This justification will be permanently recorded in the audit log.
                  </span>
                  <span
                    className={`text-xs ${justification.length >= 10 ? "text-green-600" : "text-slate-600"}`}
                  >
                    {justification.length} / 10 minimum
                  </span>
                </div>
              </div>

              {decision === "approve" && (
                <div className="mb-6">
                  <label
                    htmlFor="approval-conditions"
                    className="text-sm text-slate-900 font-medium mb-2 block"
                  >
                    Conditions{" "}
                    <span className="text-xs text-slate-500 font-normal">
                      (optional, one per line)
                    </span>
                  </label>
                  <textarea
                    id="approval-conditions"
                    value={conditions}
                    onChange={(e) => setConditions(e.target.value)}
                    placeholder="e.g. Notify the customer before reassignment"
                    className="w-full h-20 p-3 border-2 border-slate-300 rounded-lg text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              )}

              {/* Submit Button */}
              <button
                onClick={handleDecision}
                disabled={!decision || !canSubmit}
                className={`w-full py-4 rounded-lg font-medium transition-all ${
                  decision && canSubmit
                    ? decision === "approve"
                      ? "bg-green-600 hover:bg-green-700 text-white shadow-lg"
                      : decision === "reject"
                        ? "bg-red-600 hover:bg-red-700 text-white shadow-lg"
                        : "bg-blue-600 hover:bg-blue-700 text-white shadow-lg"
                    : "bg-slate-200 text-slate-400 cursor-not-allowed"
                }`}
              >
                {!decision
                  ? "Select Decision First"
                  : !canSubmit
                    ? "Add Justification (min 10 chars)"
                    : decision === "approve"
                      ? "Submit Approval"
                      : decision === "reject"
                        ? "Submit Rejection"
                        : "Submit Request for Clarification"}
              </button>
            </div>
          )}
        </div>
      </main>

      {/* Confirmation Modal */}
      {showConfirmation && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-6">
          <div className="bg-white rounded-lg shadow-2xl max-w-lg w-full p-6">
            <div className="flex items-center gap-3 mb-4">
              <div
                className={`p-3 rounded-lg ${
                  decision === "approve"
                    ? "bg-green-100"
                    : decision === "reject"
                      ? "bg-red-100"
                      : "bg-blue-100"
                }`}
              >
                {decision === "approve" ? (
                  <CheckCircle className="w-6 h-6 text-green-600" />
                ) : decision === "reject" ? (
                  <XCircle className="w-6 h-6 text-red-600" />
                ) : (
                  <Info className="w-6 h-6 text-blue-600" />
                )}
              </div>
              <h3 className="text-lg text-slate-900 font-medium">
                Confirm{" "}
                {decision === "approve"
                  ? "Approval"
                  : decision === "reject"
                    ? "Rejection"
                    : "Clarification Request"}
              </h3>
            </div>

            <p className="text-sm text-slate-700 mb-6">
              {decision === "approve"
                ? `You are about to approve escalation ${escalationData.escalationId}. This decision is permanent and will authorize the Dispatch Manager to proceed with execution.`
                : decision === "reject"
                  ? `You are about to reject escalation ${escalationData.escalationId}. The Dispatch Manager will need to revise their recovery plan.`
                  : `You are requesting clarification on escalation ${escalationData.escalationId}. The Dispatch Manager will be asked to provide additional information.`}
            </p>

            <div className="p-4 bg-slate-50 rounded-lg border border-slate-300 mb-6">
              <div className="text-xs text-slate-600 mb-1">Your Justification</div>
              <div className="text-sm text-slate-900">{justification}</div>
            </div>
            {submitError && (
              <p role="alert" className="mb-4 text-sm text-red-600">
                {submitError}
              </p>
            )}

            <div className="flex items-center gap-3">
              <button
                onClick={() => {
                  setShowConfirmation(false);
                  setSubmitError(null);
                }}
                disabled={submitting}
                className="flex-1 px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-colors border border-slate-300"
              >
                Go Back
              </button>
              <button
                onClick={() => void confirmDecision()}
                disabled={submitting}
                className={`flex-1 disabled:opacity-60 px-4 py-3 rounded-lg transition-colors font-medium ${
                  decision === "approve"
                    ? "bg-green-600 hover:bg-green-700 text-white"
                    : decision === "reject"
                      ? "bg-red-600 hover:bg-red-700 text-white"
                      : "bg-blue-600 hover:bg-blue-700 text-white"
                }`}
              >
                {submitting
                  ? "Saving…"
                  : `Confirm ${decision === "approve" ? "Approval" : decision === "reject" ? "Rejection" : "Request"}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
