import {
  Shield,
  Lock,
  Filter,
  ChevronDown,
  Calendar,
  Clock,
  MapPin,
  X,
  CheckCircle,
  AlertCircle,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import { clockTime, commitRef, money, shiftLabel, todayLabel } from "../api/operations";
import {
  inRange,
  windowRange,
  type DecisionView,
  type GovernanceData,
  type TimeWindow,
} from "../api/governance";
import { useGovernance } from "../api/useGovernance";

type DecisionType =
  | "recovery-commit"
  | "escalation-request"
  | "escalation-approval"
  | "escalation-rejection"
  | "policy-override"
  | "threshold-breach"
  | "recovery-closed"
  | "vip-decision"
  | "alert-closed";

type PolicyStatus = "compliant" | "breach";
type DecisionOutcome = string;

interface DecisionRecord {
  recordId: string;
  timestamp: string;
  systemTime: string;
  decisionType: DecisionType;
  decisionOwner: string;
  decisionOwnerRole: string;
  policyName: string;
  policyVersion: string;
  policyStatus: PolicyStatus;
  decisionOutcome: DecisionOutcome;
  linkedEntityId: string;
  // Detail view data
  triggerSource: string;
  policyThreshold: string;
  actualValue: string;
  approvalRequired: boolean;
  approvalStatus: string;
  justification: string;
  slaExposure: string;
  costThreshold: string;
  executionRef?: string | undefined;
  outcomeRef?: string | undefined;
}

const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));

function toRecord(d: DecisionView, data: GovernanceData): DecisionRecord {
  const details = d.details ?? {};
  const policy = typeof details["policy"] === "string" ? (details["policy"] as string) : null;
  const threshold = num(details["threshold"]);
  const actual = num(details["actual"]);
  const escalation = d.recovery_id
    ? (data.escalations.find((e) => e.recovery_id === d.recovery_id) ?? null)
    : null;
  const commit = d.recovery_id
    ? (data.commits.find((c) => c.recovery_id === d.recovery_id) ?? null)
    : null;
  const recovery = d.recovery_id
    ? (data.recoveries.find((r) => r.id === d.recovery_id) ?? null)
    : null;
  const alert = d.alert_id ? (data.alerts.find((a) => a.id === d.alert_id) ?? null) : null;
  const isEscalation = d.decision_type.startsWith("escalation");
  const breach =
    isEscalation ||
    d.decision_type === "policy-override" ||
    d.decision_type === "threshold-breach" ||
    Boolean(details["escalationRequired"]);
  const penalty = num(details["penaltyProtected"]);
  return {
    recordId: d.ref,
    timestamp: new Date(d.created_at).toLocaleTimeString(undefined, { hour12: false }),
    systemTime: d.created_at,
    decisionType: d.decision_type as DecisionType,
    decisionOwner: d.actorName,
    decisionOwnerRole: d.roleLabel,
    policyName:
      policy ??
      escalation?.policy_name ??
      (breach ? "Policy exception" : "Standard recovery policy"),
    policyVersion: data.snapshot.policies?.policy_version ?? "v1",
    policyStatus: breach ? "breach" : "compliant",
    decisionOutcome: d.outcome ?? "recorded",
    linkedEntityId: (isEscalation && escalation?.ref) || d.recoveryRef || d.alertRef || "—",
    triggerSource: alert
      ? `${d.alertRef} — ${alert.primary_risk_driver}`
      : recovery
        ? `Recovery started from a ${recovery.trigger_source}`
        : "Direct decision",
    policyThreshold: threshold === null ? "Not applicable" : money(threshold),
    actualValue: actual === null ? "Not applicable" : money(actual),
    approvalRequired: Boolean(escalation) || breach,
    approvalStatus: escalation
      ? `${escalation.ref}: ${escalation.status}${escalation.deciderName ? ` by ${escalation.deciderName}` : ""}`
      : "Not required - within policy limits",
    justification: d.justification ?? "No justification recorded",
    slaExposure:
      penalty !== null
        ? `${money(penalty)} exposure protected`
        : escalation
          ? `${money(escalation.penaltyExposure)} on today's manifest`
          : "Not recorded",
    costThreshold:
      threshold !== null && actual !== null
        ? actual > threshold
          ? `Exceeded by ${money(actual - threshold)}`
          : "Within limit"
        : "Not applicable",
    executionRef: commit ? `${commitRef(commit)} (${commit.status})` : undefined,
    outcomeRef: recovery?.closure_outcome
      ? `Closed ${recovery.closure_outcome} at ${clockTime(recovery.closed_at)}`
      : undefined,
  };
}

export function OperationsAudit() {
  const [dateRange, setDateRange] = useState<TimeWindow>("today");
  const [recordScope, setRecordScope] = useState<"all" | DecisionType>("all");
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);

  const { data, error } = useGovernance();
  const contextData = {
    currentDate: todayLabel(),
    activeShift: shiftLabel(data?.snapshot ?? null),
    region: data?.snapshot.depots[0]?.region ?? "—",
    hub: data?.snapshot.depots.map((d) => d.name).join(" · ") || "—",
  };

  const decisionRecords: DecisionRecord[] = data
    ? data.decisions
        .filter((d) => inRange(d.created_at, windowRange(dateRange)))
        .map((d) => toRecord(d, data))
    : [];

  const filteredRecords = decisionRecords.filter((record) => {
    return recordScope === "all" || record.decisionType === recordScope;
  });

  const selectedRecord = decisionRecords.find((r) => r.recordId === selectedRecordId);

  const getPolicyStatusBadge = (status: PolicyStatus) => {
    if (status === "compliant") {
      return (
        <span className="px-2 py-0.5 bg-slate-100 text-slate-700 text-xs rounded uppercase font-medium">
          Compliant
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 bg-slate-200 text-slate-700 text-xs rounded uppercase font-medium">
        Breach
      </span>
    );
  };

  const getOutcomeIcon = (outcome: DecisionOutcome) => {
    switch (outcome) {
      case "approved":
      case "completed":
        return <CheckCircle className="w-3.5 h-3.5 text-slate-600" />;
      case "rejected":
      case "failed":
        return <XCircle className="w-3.5 h-3.5 text-slate-600" />;
      case "partial":
        return <AlertCircle className="w-3.5 h-3.5 text-slate-600" />;
      default:
        return <CheckCircle className="w-3.5 h-3.5 text-slate-600" />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b-2 border-slate-300 sticky top-0 z-10 shadow-sm">
        <div className="px-6 py-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-3">
            <div>
              <div className="flex items-center gap-3 mb-1">
                <h1 className="text-slate-900 font-medium">Audit & Compliance</h1>
                <span className="px-2 py-1 bg-slate-100 text-slate-700 text-xs rounded border border-slate-300 uppercase font-medium">
                  Decision Ledger
                </span>
              </div>
              <p className="text-slate-600 text-sm">
                Immutable system of record for all decisions and approvals
              </p>
            </div>

            <div className="flex items-center gap-2 px-3 py-2 bg-slate-100 rounded-lg border border-slate-300 self-start sm:self-auto">
              <Lock className="w-4 h-4 text-slate-700" />
              <span className="text-sm text-slate-700 font-medium">Records cannot be modified</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="px-6 py-6">
        <div className="max-w-[1600px] mx-auto space-y-6">
          {/* STEP 2 — LEDGER CONTEXT */}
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
                  <span className="text-xs text-slate-600">Region / Hub</span>
                </div>
                <div className="text-sm text-slate-900">
                  {contextData.region} • {contextData.hub}
                </div>
              </div>

              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <div className="flex items-center gap-2 mb-1">
                  <Lock className="w-4 h-4 text-slate-600" />
                  <span className="text-xs text-slate-600">Record Status</span>
                </div>
                <div className="text-sm text-slate-900">Immutable</div>
              </div>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-slate-600" />
                <span className="text-sm text-slate-700 font-medium">Scope:</span>
              </div>

              <div className="relative">
                <select
                  value={dateRange}
                  onChange={(e) => setDateRange(e.target.value as any)}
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
                  value={recordScope}
                  onChange={(e) => setRecordScope(e.target.value as any)}
                  className="pl-3 pr-8 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-700 appearance-none cursor-pointer hover:bg-slate-100 transition-colors"
                >
                  <option value="all">All Decision Types</option>
                  <option value="recovery-commit">Recovery Commits</option>
                  <option value="escalation-request">Escalation Requests</option>
                  <option value="escalation-approval">Escalation Approvals</option>
                  <option value="escalation-rejection">Escalation Rejections</option>
                  <option value="recovery-closed">Recovery Closures</option>
                  <option value="vip-decision">VIP Decisions</option>
                </select>
                <ChevronDown className="w-4 h-4 text-slate-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          </div>

          {/* STEP 3 — DECISION LEDGER TABLE */}
          <div className="bg-white rounded-lg border-2 border-slate-300 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-100 border-b-2 border-slate-300">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-700 uppercase tracking-wider">
                      Timestamp
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-700 uppercase tracking-wider">
                      Record ID
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-700 uppercase tracking-wider">
                      Decision Type
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-700 uppercase tracking-wider">
                      Decision Owner
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-700 uppercase tracking-wider">
                      Policy Name
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-700 uppercase tracking-wider">
                      Policy Status
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-700 uppercase tracking-wider">
                      Outcome
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-700 uppercase tracking-wider">
                      Linked Entity
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-700 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredRecords.length === 0 && (
                    <tr>
                      <td colSpan={9} className="px-4 py-10 text-center text-sm text-slate-600">
                        {error
                          ? error
                          : data
                            ? "No decisions recorded in this window"
                            : "Loading decision ledger…"}
                      </td>
                    </tr>
                  )}
                  {filteredRecords.map((record) => (
                    <tr key={record.recordId} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3 text-xs text-slate-900 font-mono whitespace-nowrap">
                        {record.timestamp}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-900 font-mono whitespace-nowrap">
                        {record.recordId}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">
                        {record.decisionType
                          .split("-")
                          .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
                          .join(" ")}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">
                        <div>{record.decisionOwner}</div>
                        <div className="text-slate-600">{record.decisionOwnerRole}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">
                        <div>{record.policyName}</div>
                        <div className="text-slate-600">{record.policyVersion}</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {getPolicyStatusBadge(record.policyStatus)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          {getOutcomeIcon(record.decisionOutcome)}
                          <span className="text-xs text-slate-700 capitalize">
                            {record.decisionOutcome}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-900 font-mono whitespace-nowrap">
                        {record.linkedEntityId}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <button
                          onClick={() => setSelectedRecordId(record.recordId)}
                          className="text-xs text-blue-700 hover:text-blue-900 font-medium"
                        >
                          View Record
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Immutability Notice */}
          <div className="bg-slate-100 border border-slate-300 rounded-lg p-5">
            <div className="flex items-start gap-3">
              <Shield className="w-5 h-5 text-slate-700 flex-shrink-0 mt-0.5" />
              <div>
                <div className="text-slate-900 text-sm font-medium mb-1">
                  Immutable Audit Ledger
                </div>
                <p className="text-slate-700 text-sm">
                  All decision records are immutable and cryptographically secured. This ledger
                  provides legal and regulatory defensibility with complete decision traceability.
                  Records are retained in perpetuity for compliance purposes and cannot be modified,
                  annotated, or deleted.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* STEP 4 — DECISION RECORD VIEW (READ-ONLY) */}
      {selectedRecord && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-6">
          <div className="bg-white rounded-lg shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="sticky top-0 bg-white border-b-2 border-slate-300 px-6 py-4 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-3 mb-1">
                  <h2 className="text-slate-900 font-medium">Decision Record</h2>
                  <span className="px-2 py-1 bg-slate-100 text-slate-700 text-xs rounded border border-slate-300 uppercase font-medium font-mono">
                    {selectedRecord.recordId}
                  </span>
                </div>
                <p className="text-slate-600 text-sm">Immutable audit record</p>
              </div>
              <button
                onClick={() => setSelectedRecordId(null)}
                className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-slate-700" />
              </button>
            </div>

            {/* Content */}
            <div className="p-6 space-y-6">
              {/* Decision Metadata */}
              <div>
                <h3 className="text-sm text-slate-900 font-medium mb-3 uppercase text-xs">
                  Decision Metadata
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                    <div className="text-xs text-slate-600 mb-1">System Timestamp</div>
                    <div className="text-sm text-slate-900 font-mono">
                      {selectedRecord.systemTime}
                    </div>
                  </div>
                  <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                    <div className="text-xs text-slate-600 mb-1">Decision Type</div>
                    <div className="text-sm text-slate-900">
                      {selectedRecord.decisionType
                        .split("-")
                        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
                        .join(" ")}
                    </div>
                  </div>
                  <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                    <div className="text-xs text-slate-600 mb-1">Decision Owner</div>
                    <div className="text-sm text-slate-900">{selectedRecord.decisionOwner}</div>
                    <div className="text-xs text-slate-600 mt-1">
                      {selectedRecord.decisionOwnerRole}
                    </div>
                  </div>
                  <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                    <div className="text-xs text-slate-600 mb-1">Linked Entity</div>
                    <div className="text-sm text-slate-900 font-mono">
                      {selectedRecord.linkedEntityId}
                    </div>
                  </div>
                </div>
              </div>

              {/* Trigger Source */}
              <div>
                <h3 className="text-sm text-slate-900 font-medium mb-3 uppercase text-xs">
                  Trigger Source
                </h3>
                <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                  <div className="text-sm text-slate-900">{selectedRecord.triggerSource}</div>
                </div>
              </div>

              {/* Policy Context */}
              <div>
                <h3 className="text-sm text-slate-900 font-medium mb-3 uppercase text-xs">
                  Policy Thresholds vs Actuals
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                    <div className="text-xs text-slate-600 mb-1">Policy Name</div>
                    <div className="text-sm text-slate-900">{selectedRecord.policyName}</div>
                    <div className="text-xs text-slate-600 mt-1">
                      Version: {selectedRecord.policyVersion}
                    </div>
                  </div>
                  <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                    <div className="text-xs text-slate-600 mb-1">Policy Status</div>
                    <div className="mt-1">{getPolicyStatusBadge(selectedRecord.policyStatus)}</div>
                  </div>
                  <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                    <div className="text-xs text-slate-600 mb-1">Policy Threshold</div>
                    <div className="text-sm text-slate-900">{selectedRecord.policyThreshold}</div>
                  </div>
                  <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                    <div className="text-xs text-slate-600 mb-1">Actual Value</div>
                    <div className="text-sm text-slate-900">{selectedRecord.actualValue}</div>
                  </div>
                </div>
              </div>

              {/* Approval Context */}
              <div>
                <h3 className="text-sm text-slate-900 font-medium mb-3 uppercase text-xs">
                  Approval Requirement & Status
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                    <div className="text-xs text-slate-600 mb-1">Approval Required</div>
                    <div className="text-sm text-slate-900">
                      {selectedRecord.approvalRequired ? "Yes" : "No"}
                    </div>
                  </div>
                  <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                    <div className="text-xs text-slate-600 mb-1">Approval Status</div>
                    <div className="text-sm text-slate-900">{selectedRecord.approvalStatus}</div>
                  </div>
                </div>
              </div>

              {/* Original Justification */}
              <div>
                <h3 className="text-sm text-slate-900 font-medium mb-3 uppercase text-xs">
                  Original Justification (Immutable)
                </h3>
                <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                  <div className="text-sm text-slate-900">{selectedRecord.justification}</div>
                </div>
              </div>

              {/* STEP 6 — COMPLIANCE ASSERTIONS */}
              <div>
                <h3 className="text-sm text-slate-900 font-medium mb-3 uppercase text-xs">
                  Compliance Assertions
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                    <div className="text-xs text-slate-600 mb-1">SLA Exposure</div>
                    <div className="text-sm text-slate-900">{selectedRecord.slaExposure}</div>
                  </div>
                  <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                    <div className="text-xs text-slate-600 mb-1">Cost Threshold Status</div>
                    <div className="text-sm text-slate-900">{selectedRecord.costThreshold}</div>
                  </div>
                </div>
              </div>

              {/* STEP 5 — EXECUTION & OUTCOME REFERENCES */}
              {(selectedRecord.executionRef || selectedRecord.outcomeRef) && (
                <div>
                  <h3 className="text-sm text-slate-900 font-medium mb-3 uppercase text-xs">
                    Execution & Outcome References
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {selectedRecord.executionRef && (
                      <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                        <div className="text-xs text-slate-600 mb-1">Execution Reference</div>
                        <div className="text-sm text-slate-900 font-mono">
                          {selectedRecord.executionRef}
                        </div>
                      </div>
                    )}
                    {selectedRecord.outcomeRef && (
                      <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                        <div className="text-xs text-slate-600 mb-1">Outcome Reference</div>
                        <div className="text-sm text-slate-900 font-mono">
                          {selectedRecord.outcomeRef}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Irreversibility Statement */}
              <div className="p-5 bg-slate-100 border-2 border-slate-300 rounded-lg">
                <div className="flex items-start gap-3">
                  <Lock className="w-5 h-5 text-slate-700 flex-shrink-0 mt-0.5" />
                  <div>
                    <div className="text-slate-900 text-sm font-medium mb-1">
                      Irreversibility Statement
                    </div>
                    <p className="text-slate-700 text-sm">
                      This decision record is immutable and cryptographically secured. The record
                      cannot be edited, annotated, retried, or overridden. It forms part of the
                      permanent audit trail and is legally binding for compliance and regulatory
                      purposes.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
