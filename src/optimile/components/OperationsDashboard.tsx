import { useEffect, useState } from "react";
import { Clock, Package, AlertCircle, CheckCircle, ChevronRight, RefreshCw } from "lucide-react";
import { useOpsSnapshot } from "../api/useOpsSnapshot";
import {
  agoLabel,
  listAlertHistory,
  listRecoveries,
  minutesSince,
  recoveryRef,
  type AlertRow,
  type RecoverySummary,
} from "../api/operations";

interface AttentionItem {
  id: string;
  description: string;
  timeRemaining: number; // minutes
  entityId: string;
  entityRef: string;
  entityType: "route" | "delivery";
  urgency: "critical" | "urgent" | "moderate";
}

interface InProgressItem {
  id: string;
  description: string;
  status: string;
}

interface ResolvedItem {
  id: string;
  description: string;
}

interface OperationsDashboardProps {
  onNavigateToRiskFocus: () => void;
  onOpenRoute?: (routeId: string) => void;
  onOpenDelivery?: (deliveryId: string) => void;
  onNavigate?: (screen: string) => void;
  onOpenRecovery?: (recoveryId: string) => void;
}

const RECOVERY_STATUS_TEXT: Record<string, string> = {
  draft: "Recovery plan being drafted",
  escalated: "Awaiting Ops Manager response",
  approved: "Approved, ready to commit",
  rejected: "Escalation rejected, plan needs revision",
  committed: "Executing, waiting for driver confirmation",
};

export function OperationsDashboard({
  onNavigateToRiskFocus,
  onOpenRoute,
  onOpenDelivery,
  onNavigate,
  onOpenRecovery,
}: OperationsDashboardProps) {
  const { snapshot, error, refresh } = useOpsSnapshot();
  const [recoveries, setRecoveries] = useState<RecoverySummary[]>([]);
  const [resolvedAlerts, setResolvedAlerts] = useState<AlertRow[]>([]);

  useEffect(() => {
    listRecoveries()
      .then(setRecoveries)
      .catch(() => setRecoveries([]));
    listAlertHistory(1)
      .then(setResolvedAlerts)
      .catch(() => setResolvedAlerts([]));
  }, [snapshot?.loadedAt]);

  const routes = snapshot?.routes ?? [];
  const deliveries = snapshot?.deliveries ?? [];

  // Items that need attention: at-risk / breached routes and VIP deliveries, most urgent first
  const routeItems: AttentionItem[] = routes
    .filter((r) => r.health !== "On Track")
    .map((r) => ({
      id: `route-${r.id}`,
      description:
        r.health === "Breached"
          ? `Route ${r.code} has missed a delivery window (${r.stopsAtRisk} stops affected)`
          : `Route ${r.code} may miss a delivery window${r.worstSlaCountdown !== null ? ` in ${Math.max(r.worstSlaCountdown, 0)} minutes` : ""}${r.risk_context ? ` — ${r.risk_context}` : ""}`,
      timeRemaining: r.worstSlaCountdown ?? 0,
      entityId: r.id,
      entityRef: r.code,
      entityType: "route" as const,
      urgency:
        r.health === "Breached" || (r.worstSlaCountdown ?? 99) <= 15
          ? ("critical" as const)
          : (r.worstSlaCountdown ?? 99) <= 45
            ? ("urgent" as const)
            : ("moderate" as const),
    }));
  const deliveryItems: AttentionItem[] = deliveries
    .filter((d) => d.priority === "vip" && (d.stop.atRisk || d.stop.breached))
    .map((d) => ({
      id: `delivery-${d.id}`,
      description: d.stop.breached
        ? `VIP delivery ${d.code} for ${d.stop.customer_name} has breached its window`
        : `VIP delivery ${d.code} for ${d.stop.customer_name} is projected ${Math.max(d.stop.projectedLateness ?? 0, 0)} min late`,
      timeRemaining: d.stop.timeToBreach ?? 0,
      entityId: d.id,
      entityRef: d.code,
      entityType: "delivery" as const,
      urgency: "critical" as const,
    }));
  const needsAttention = [...deliveryItems, ...routeItems].sort(
    (a, b) => a.timeRemaining - b.timeRemaining,
  );

  const activeDeliveries = deliveries.filter(
    (d) => d.status !== "delivered" && d.status !== "failed",
  );
  const atRiskDeliveries = activeDeliveries.filter((d) => d.stop.atRisk);
  const delayedDeliveries = activeDeliveries.filter(
    (d) => d.stop.breached || d.status === "delayed",
  );
  const decisionsWaiting = recoveries.filter(
    (r) => r.status === "draft" || r.status === "approved" || r.status === "rejected",
  ).length;

  // KPI data
  const kpiData = [
    { label: "Active deliveries today", value: activeDeliveries.length, screen: "deliveries" },
    { label: "Deliveries needing attention", value: atRiskDeliveries.length, screen: "deliveries" },
    { label: "Already delayed", value: delayedDeliveries.length, screen: "alerts" },
    { label: "Decisions waiting on you", value: decisionsWaiting, screen: "recovery-entry" },
  ];

  const total = Math.max(activeDeliveries.length, 1);
  const workload = {
    delayed: (delayedDeliveries.length / total) * 100,
    attention: (atRiskDeliveries.length / total) * 100,
  };
  const onTrackPct = Math.max(0, 100 - workload.delayed - workload.attention);

  // Time-critical items (top 5 most urgent)
  const timeCritical = needsAttention.slice(0, 5);

  // In progress items
  const inProgress: InProgressItem[] = recoveries
    .filter((r) => r.status !== "closed")
    .map((r) => ({
      id: r.id,
      description: `${recoveryRef(r)} recovery (${r.trigger_source})`,
      status: RECOVERY_STATUS_TEXT[r.status] ?? r.status,
    }));

  // Recently resolved (closed alerts in the last hour)
  const recentlyResolved: ResolvedItem[] = resolvedAlerts
    .filter((a) => (minutesSince(a.closed_at) ?? 999) <= 60)
    .map((a) => ({ id: a.id, description: a.resolution_notes ?? a.primary_risk_driver }));

  const openItem = (item: AttentionItem) =>
    item.entityType === "route" ? onOpenRoute?.(item.entityId) : onOpenDelivery?.(item.entityId);

  const getUrgencyStyle = (urgency: string) => {
    switch (urgency) {
      case "critical":
        return "border-l-4 border-l-red-500 bg-red-50 hover:bg-red-100";
      case "urgent":
        return "border-l-4 border-l-orange-500 bg-orange-50 hover:bg-orange-100";
      default:
        return "border-l-4 border-l-yellow-500 bg-yellow-50 hover:bg-yellow-100";
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="border-b bg-card">
        <div className="px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h1 className="text-2xl font-semibold text-foreground">Dispatch Control</h1>
              <p className="text-sm text-muted-foreground mt-1">Live execution oversight</p>
            </div>
            <div className="flex items-center gap-3 text-sm text-muted-foreground">
              <Clock className="w-4 h-4" />
              <span>Last updated: {snapshot ? agoLabel(snapshot.loadedAt) : "loading..."}</span>
              <button
                onClick={() => void refresh()}
                className="p-1.5 rounded hover:bg-accent"
                aria-label="Refresh"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
              <button
                onClick={onNavigateToRiskFocus}
                className="px-3 py-1.5 border rounded-lg hover:bg-accent text-foreground"
              >
                Risk focus
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="px-4 sm:px-6 lg:px-8 py-6 space-y-8">
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}

        {/* SECTION 1: NEEDS YOUR ATTENTION RIGHT NOW */}
        <div>
          <div className="mb-4">
            <h2 className="text-lg font-semibold text-foreground">
              Needs Your Attention Right Now
            </h2>
            <p className="text-sm text-muted-foreground">
              Items requiring immediate action, ordered by urgency
            </p>
          </div>

          <div className="space-y-3">
            {needsAttention.length === 0 ? (
              <div className="bg-card border rounded-lg p-8 text-center">
                <CheckCircle className="w-12 h-12 text-green-500 mx-auto mb-3" />
                <p className="text-muted-foreground">Everything is running smoothly</p>
              </div>
            ) : (
              needsAttention.map((item) => (
                <button
                  key={item.id}
                  onClick={() => openItem(item)}
                  className={`w-full text-left ${getUrgencyStyle(item.urgency)} rounded-lg transition-all`}
                >
                  <div className="px-6 py-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1">
                        <p className="text-foreground font-medium">{item.description}</p>
                        <div className="flex items-center gap-4 mt-2 text-sm text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <Clock className="w-4 h-4" />
                            {item.timeRemaining < 0
                              ? `breached ${-item.timeRemaining} min ago`
                              : `${item.timeRemaining} min remaining`}
                          </span>
                          <span className="flex items-center gap-1">
                            <Package className="w-4 h-4" />
                            {item.entityRef}
                          </span>
                        </div>
                      </div>
                      <ChevronRight className="w-5 h-5 text-muted-foreground flex-shrink-0 mt-1" />
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* SECTION 2: TODAY AT A GLANCE */}
        <div>
          <div className="mb-4">
            <h2 className="text-lg font-semibold text-foreground">Today at a Glance</h2>
            <p className="text-sm text-muted-foreground">
              Quick orientation on how the day is going
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {kpiData.map((kpi, index) => (
              <button
                key={index}
                onClick={() => onNavigate?.(kpi.screen)}
                className="bg-card border rounded-lg p-6 text-left hover:border-primary hover:shadow-sm transition-all"
              >
                <div className="text-3xl font-semibold text-foreground mb-2">{kpi.value}</div>
                <div className="text-sm text-muted-foreground">{kpi.label}</div>
              </button>
            ))}
          </div>
        </div>

        {/* WORKLOAD HEALTH (VISUAL SUMMARY) */}
        <div>
          <div className="mb-4">
            <h2 className="text-lg font-semibold text-foreground">Workload Health</h2>
            <p className="text-sm text-muted-foreground">
              Shows the overall state of today's work at a glance
            </p>
          </div>

          <div className="bg-card border rounded-lg p-6">
            {/* Single Horizontal Bar */}
            <div className="flex h-12 rounded-lg overflow-hidden">
              {/* On Track Segment */}
              <div
                className="bg-green-100 flex items-center justify-center relative"
                style={{ width: `${onTrackPct}%` }}
              >
                {onTrackPct >= 12 && (
                  <span className="text-sm font-medium text-green-700">
                    On Track {Math.round(onTrackPct)}%
                  </span>
                )}
              </div>

              {/* Needs Attention Segment */}
              <div
                className="bg-orange-100 flex items-center justify-center relative"
                style={{ width: `${workload.attention}%` }}
              >
                {workload.attention >= 12 && (
                  <span className="text-sm font-medium text-orange-700">Needs Attention</span>
                )}
              </div>

              {/* Already Delayed Segment */}
              <div
                className="bg-red-100 flex items-center justify-center relative"
                style={{ width: `${workload.delayed}%` }}
              >
                {workload.delayed >= 8 && (
                  <span className="text-xs font-medium text-red-700">Delayed</span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* SECTION 3: TIME IS RUNNING OUT */}
        <div>
          <div className="mb-4">
            <h2 className="text-lg font-semibold text-foreground">Time is Running Out</h2>
            <p className="text-sm text-muted-foreground">Most urgent items by time remaining</p>
          </div>

          <div className="bg-card border rounded-lg overflow-hidden">
            <div className="divide-y">
              {timeCritical.length === 0 && (
                <div className="px-6 py-4 text-sm text-muted-foreground">
                  Nothing time-critical right now
                </div>
              )}
              {timeCritical.map((item) => (
                <button
                  key={item.id}
                  onClick={() => openItem(item)}
                  className="w-full px-6 py-4 flex items-center justify-between hover:bg-muted/20 transition-colors text-left"
                >
                  <div className="flex items-center gap-3">
                    <AlertCircle
                      className={`w-5 h-5 ${
                        item.timeRemaining <= 15 ? "text-red-500" : "text-orange-500"
                      }`}
                    />
                    <span className="font-medium text-foreground">{item.entityRef}</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <Clock className="w-4 h-4 text-muted-foreground" />
                    <span
                      className={`font-semibold ${
                        item.timeRemaining <= 15 ? "text-red-500" : "text-orange-500"
                      }`}
                    >
                      {item.timeRemaining < 0 ? "breached" : `${item.timeRemaining} min remaining`}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* SECTION 4: IN PROGRESS */}
        <div>
          <div className="mb-4">
            <h2 className="text-lg font-semibold text-foreground">In Progress</h2>
            <p className="text-sm text-muted-foreground">What you're already handling</p>
          </div>

          <div className="space-y-3">
            {inProgress.length === 0 ? (
              <div className="bg-card border rounded-lg p-6 text-center">
                <p className="text-muted-foreground text-sm">No actions currently in progress</p>
              </div>
            ) : (
              inProgress.map((item) => (
                <button
                  key={item.id}
                  onClick={() => onOpenRecovery?.(item.id)}
                  className="w-full text-left bg-card border rounded-lg px-6 py-4 hover:border-primary transition-colors"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex-shrink-0 mt-0.5">
                      <div className="w-2 h-2 rounded-full bg-blue-500"></div>
                    </div>
                    <div className="flex-1">
                      <p className="text-foreground font-medium">{item.description}</p>
                      <p className="text-sm text-muted-foreground mt-1">{item.status}</p>
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* SECTION 5: RECENTLY RESOLVED */}
        <div>
          <div className="mb-4">
            <h2 className="text-lg font-semibold text-foreground">Recently Resolved</h2>
            <p className="text-sm text-muted-foreground">Issues resolved in the last hour</p>
          </div>

          <div className="bg-card border rounded-lg overflow-hidden">
            <div className="divide-y">
              {recentlyResolved.length === 0 ? (
                <div className="px-6 py-4 text-center">
                  <p className="text-muted-foreground text-sm">No recent resolutions</p>
                </div>
              ) : (
                recentlyResolved.map((item) => (
                  <div key={item.id} className="px-6 py-3 flex items-center gap-3">
                    <CheckCircle className="w-4 h-4 text-green-500 flex-shrink-0" />
                    <span className="text-sm text-muted-foreground">{item.description}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
