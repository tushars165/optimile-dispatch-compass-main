import {
  ArrowLeft,
  TrendingUp,
  TrendingDown,
  Minus,
  Clock,
  Calendar,
  Shield,
  AlertTriangle,
  DollarSign,
  BarChart3,
  Info,
  FileText,
  Activity,
  MapPin,
} from "lucide-react";
import { useState } from "react";
import { agoLabel } from "../api/operations";
import {
  ALERT_TYPE_LABELS,
  durationLabel,
  inRange,
  trendOf,
  windowRange,
  type GovernanceData,
  type TimeWindow,
} from "../api/governance";
import { useGovernance } from "../api/useGovernance";

interface SLARiskOversightProps {
  onBack: () => void;
}

type RegionScope = string; // 'all' or a depot id

const pct = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);

const windowName: Record<TimeWindow, string> = {
  today: "today",
  "last-7-days": "in the last 7 days",
  "last-30-days": "in the last 30 days",
};

function buildOversight(data: GovernanceData, window: TimeWindow, scope: RegionScope) {
  const { snapshot } = data;
  const range = windowRange(window);
  const previous = windowRange(window, true);
  const routeDepot = new Map(snapshot.routes.map((r) => [r.id, r.depot_id]));
  const inScope = (depotId: string | null | undefined) => scope === "all" || depotId === scope;

  // live: today's deliveries
  const deliveries = snapshot.deliveries.filter((d) => inScope(d.route.depot_id));
  const breached = deliveries.filter((d) => d.stop.breached || d.stop.status === "failed");
  const atRisk = deliveries.filter((d) => !d.stop.done && d.stop.atRisk && !d.stop.breached);
  const late = (d: (typeof deliveries)[number]) =>
    d.stop.breached || d.stop.status === "failed" || (d.stop.atRisk && !d.stop.done);

  // history: alerts and escalations in the window
  const alertDepot = (a: GovernanceData["alerts"][number]) =>
    a.route_id
      ? routeDepot.get(a.route_id)
      : a.driver_id
        ? snapshot.drivers.find((d) => d.id === a.driver_id)?.depot_id
        : null;
  const alertsIn = (r: [Date, Date]) =>
    data.alerts.filter((a) => inRange(a.detected_at, r) && inScope(alertDepot(a)));
  const alerts = alertsIn(range);
  const prevAlerts = alertsIn(previous);
  const escIn = (r: [Date, Date]) =>
    data.escalations.filter(
      (e) =>
        inRange(e.requested_at, r) &&
        (scope === "all" ||
          e.deliveries.some((d) => d.route.depot_id === scope) ||
          (e.alert && inScope(alertDepot(e.alert)))),
    );
  const escalations = escIn(range);
  const prevEscalations = escIn(previous);

  const byDepot = snapshot.depots
    .filter((dp) => inScope(dp.id))
    .map((dp) => ({
      region: dp.name,
      atRisk: deliveries.filter((d) => d.route.depot_id === dp.id && late(d)).length,
    }));
  const lateTotal = deliveries.filter(late).length;
  const hourOf = (d: (typeof deliveries)[number]) => new Date(d.stop.sla_end).getHours();
  const shiftBuckets: [string, (h: number) => boolean][] = [
    ["Windows closing before noon", (h) => h < 12],
    ["Windows closing 12 PM - 5 PM", (h) => h >= 12 && h < 17],
    ["Windows closing after 5 PM", (h) => h >= 17],
  ];
  const types: [string, string][] = [
    ["vip", "VIP"],
    ["high", "High Priority"],
    ["standard", "Standard"],
  ];

  const policyGroups = new Map<string, { now: number; before: number }>();
  escalations.forEach((e) => {
    const k = e.policy_name ?? "Unnamed policy";
    const g = policyGroups.get(k) ?? { now: 0, before: 0 };
    g.now++;
    policyGroups.set(k, g);
  });
  prevEscalations.forEach((e) => {
    const k = e.policy_name ?? "Unnamed policy";
    const g = policyGroups.get(k) ?? { now: 0, before: 0 };
    g.before++;
    policyGroups.set(k, g);
  });

  const causeGroups = new Map<string, { now: number; before: number }>();
  alerts.forEach((a) => {
    const k = ALERT_TYPE_LABELS[a.alert_type];
    const g = causeGroups.get(k) ?? { now: 0, before: 0 };
    g.now++;
    causeGroups.set(k, g);
  });
  prevAlerts.forEach((a) => {
    const k = ALERT_TYPE_LABELS[a.alert_type];
    const g = causeGroups.get(k) ?? { now: 0, before: 0 };
    g.before++;
    causeGroups.set(k, g);
  });
  const topCauses = [...causeGroups.entries()]
    .filter(([, g]) => g.now > 0)
    .sort((a, b) => b[1].now - a[1].now)
    .map(([cause, g]) => ({
      cause,
      frequency: g.now,
      trend: trendOf(g.now, g.before).direction,
      percentage: pct(g.now, alerts.length),
    }));

  // where each of the two most common causes concentrates
  const correlations = topCauses.slice(0, 2).flatMap((c) => {
    const list = alerts.filter((a) => ALERT_TYPE_LABELS[a.alert_type] === c.cause);
    const perDepot = snapshot.depots
      .map((dp) => ({ name: dp.name, n: list.filter((a) => alertDepot(a) === dp.id).length }))
      .sort((a, b) => b.n - a.n)[0];
    if (!perDepot || perDepot.n === 0 || list.length < 2) return [];
    const share = perDepot.n / list.length;
    return [
      {
        correlation: `${c.cause} concentrated at ${perDepot.name} (${perDepot.n} of ${list.length} ${windowName[window]})`,
        strength: share >= 0.6 ? "high" : "medium",
      },
    ];
  });

  const vipLate = deliveries.filter((d) => d.priority === "vip" && late(d));
  const vipCauses = new Map<string, number>();
  vipLate.forEach((d) => {
    const cause =
      snapshot.alerts.find((a) => a.route_id === d.route.id)?.primary_risk_driver ??
      "No alert raised yet";
    vipCauses.set(cause, (vipCauses.get(cause) ?? 0) + 1);
  });

  const leadTimes = escalations
    .map((e) =>
      e.alert
        ? (new Date(e.requested_at).getTime() - new Date(e.alert.detected_at).getTime()) / 60_000
        : null,
    )
    .filter((m): m is number => m !== null && m >= 0);
  const volume = trendOf(escalations.length, prevEscalations.length);
  const breachTrend = trendOf(escalations.length, prevEscalations.length);

  const insights: { type: string; insight: string; recommendation: string }[] = [];
  const topPolicy = [...policyGroups.entries()].sort((a, b) => b[1].now - a[1].now)[0];
  if (topPolicy && topPolicy[1].now > 0) {
    insights.push({
      type: "Policy Review",
      insight: `${topPolicy[0]} was escalated ${topPolicy[1].now} time${topPolicy[1].now === 1 ? "" : "s"} ${windowName[window]}`,
      recommendation:
        topPolicy[1].now >= 3
          ? "Review whether the limit matches current operating conditions"
          : "No change suggested yet; keep monitoring",
    });
  }
  const hotDepot = [...byDepot].sort((a, b) => b.atRisk - a.atRisk)[0];
  if (hotDepot && hotDepot.atRisk > 0) {
    insights.push({
      type: "Depot Assessment",
      insight: `${hotDepot.region} holds ${hotDepot.atRisk} of ${lateTotal} late or at-risk deliveries right now`,
      recommendation: "Check driver capacity and route load at this depot",
    });
  }
  const overdue = data.escalations.filter(
    (e) => e.status === "pending" && (e.minutesLeft ?? 1) <= 0,
  ).length;
  if (overdue) {
    insights.push({
      type: "Approval Latency",
      insight: `${overdue} escalation${overdue === 1 ? " is" : "s are"} past the ${data.responseMinutes}-minute response window`,
      recommendation: "Decide or delegate the overdue escalations first",
    });
  }

  return {
    dataFreshness: `Updated ${agoLabel(data.loadedAt)}`,
    slaHealthSignal: {
      overallCompliance: deliveries.length
        ? Math.round(((deliveries.length - breached.length) / deliveries.length) * 1000) / 10
        : 100,
      complianceTrend: "live",
      atRiskDeliveries: atRisk.length,
      breachedDeliveries: breached.length,
      total: deliveries.length,
    },
    riskConcentration: {
      byRegion: byDepot.map((r) => ({ ...r, percentage: pct(r.atRisk, lateTotal) })),
      byShift: shiftBuckets.map(([shift, test]) => {
        const n = deliveries.filter((d) => late(d) && test(hourOf(d))).length;
        return { shift, atRisk: n, percentage: pct(n, lateTotal) };
      }),
      byDeliveryType: types.map(([key, type]) => {
        const all = deliveries.filter((d) => d.priority === key);
        const n = all.filter(late).length;
        return { type, atRisk: n, total: all.length, percentage: pct(n, all.length) };
      }),
    },
    policyStress: {
      escalationsPerPolicy: [...policyGroups.entries()]
        .filter(([, g]) => g.now > 0)
        .sort((a, b) => b[1].now - a[1].now)
        .map(([policy, g]) => ({
          policy,
          triggered: g.now,
          trend: trendOf(g.now, g.before).direction,
        })),
      breachFrequency: {
        total: escalations.length,
        trend: breachTrend.direction,
        changePercent: breachTrend.changePercent,
      },
    },
    vipRisk: {
      currentlyAtRisk: vipLate.length,
      breachTrend: vipLate.some((d) => d.stop.breached) ? "breaches today" : "no breaches today",
      repeatExposurePatterns: [...vipCauses.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([pattern, frequency]) => ({ pattern, frequency })),
    },
    rootCausePatterns: { topCauses, correlations },
    escalationContext: {
      volumeTrend: {
        current: escalations.length,
        previous: prevEscalations.length,
        direction: volume.direction,
        changePercent: volume.changePercent,
      },
      escalationRatio: {
        escalations: escalations.length,
        totalAlerts: alerts.length,
        percentage: pct(escalations.length, alerts.length),
      },
      avgTimeToEscalation: leadTimes.length
        ? durationLabel(leadTimes.reduce((a, b) => a + b, 0) / leadTimes.length)
        : "—",
    },
    governanceInsights: insights,
  };
}

export function SLARiskOversight({ onBack }: SLARiskOversightProps) {
  const [timeWindow, setTimeWindow] = useState<TimeWindow>("today");
  const [regionScope, setRegionScope] = useState<RegionScope>("all");
  const { data, error, refresh } = useGovernance();

  if (!data) {
    return (
      <div className="min-h-screen bg-slate-50 p-6">
        {error ? (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        ) : (
          <p className="text-sm text-slate-600">Loading risk data…</p>
        )}
      </div>
    );
  }
  const oversightData = buildOversight(data, timeWindow, regionScope);

  const getTrendIcon = (trend: string) => {
    switch (trend) {
      case "increasing":
        return <TrendingUp className="w-4 h-4 text-slate-700" />;
      case "decreasing":
        return <TrendingDown className="w-4 h-4 text-slate-700" />;
      default:
        return <Minus className="w-4 h-4 text-slate-700" />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b-2 border-slate-300 sticky top-0 z-10 shadow-sm">
        <div className="px-6 py-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-4">
              <button
                onClick={onBack}
                className="p-2 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                <ArrowLeft className="w-5 h-5 text-slate-700" />
              </button>
              <div>
                <h1 className="text-slate-900 font-medium">SLA & Risk Oversight</h1>
                <p className="text-slate-600 text-sm">Pattern analysis and governance insights</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="px-3 py-2 bg-slate-50 rounded-lg border border-slate-200">
                <div className="text-xs text-slate-600">Data Freshness</div>
                <div className="text-slate-900 text-sm">{oversightData.dataFreshness}</div>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="px-6 py-6">
        <div className="max-w-[1400px] mx-auto space-y-6">
          {/* LAYER 0 — CONTEXT & SCOPE (Orientation) */}
          <div className="bg-white rounded-lg border border-slate-300 shadow-sm p-5">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div className="flex flex-wrap items-center gap-4">
                <div>
                  <label className="text-xs text-slate-600 mb-1 block">Time Window</label>
                  <select
                    value={timeWindow}
                    onChange={(e) => setTimeWindow(e.target.value as TimeWindow)}
                    className="px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="today">Today</option>
                    <option value="last-7-days">Last 7 Days</option>
                    <option value="last-30-days">Last 30 Days</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs text-slate-600 mb-1 block">Operational Scope</label>
                  <select
                    value={regionScope}
                    onChange={(e) => setRegionScope(e.target.value as RegionScope)}
                    className="px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="all">All Depots</option>
                    {data.snapshot.depots.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2 text-sm text-slate-600">
                <Clock className="w-4 h-4" />
                <span>{oversightData.dataFreshness}</span>
                <button
                  onClick={() => void refresh()}
                  className="ml-2 px-2 py-1 text-xs bg-slate-100 hover:bg-slate-200 rounded border border-slate-300"
                >
                  Refresh
                </button>
              </div>
            </div>
          </div>

          {/* LAYER 1 — SLA HEALTH SIGNAL (Top-Level Status) */}
          <div className="bg-white rounded-lg border-2 border-slate-300 shadow-sm p-6">
            <div className="flex items-center gap-2 mb-5">
              <Activity className="w-5 h-5 text-slate-700" />
              <h2 className="text-slate-900 font-medium">SLA Health Signal</h2>
              <span className="text-xs text-slate-500">
                Live · today's {oversightData.slaHealthSignal.total} deliveries
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              <div className="p-5 bg-slate-50 border border-slate-300 rounded-lg">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs text-slate-600">Overall SLA Compliance</span>
                  {getTrendIcon(oversightData.slaHealthSignal.complianceTrend)}
                </div>
                <div className="text-3xl text-slate-900 font-medium mb-2">
                  {oversightData.slaHealthSignal.overallCompliance}%
                </div>
                <div className="text-xs text-slate-600">Deliveries not breached or failed</div>
              </div>

              <div className="p-5 bg-slate-50 border border-slate-300 rounded-lg">
                <div className="text-xs text-slate-600 mb-3">At-Risk Deliveries</div>
                <div className="text-3xl text-slate-900 font-medium mb-2">
                  {oversightData.slaHealthSignal.atRiskDeliveries}
                </div>
                <div className="text-xs text-slate-600">Aggregate count</div>
              </div>

              <div className="p-5 bg-slate-50 border border-slate-300 rounded-lg">
                <div className="text-xs text-slate-600 mb-3">Breached Deliveries</div>
                <div className="text-3xl text-slate-900 font-medium mb-2">
                  {oversightData.slaHealthSignal.breachedDeliveries}
                </div>
                <div className="text-xs text-slate-600">Aggregate count</div>
              </div>
            </div>
          </div>

          {/* LAYER 2 — RISK CONCENTRATION (Where Problems Cluster) */}
          <div className="bg-white rounded-lg border border-slate-300 shadow-sm p-6">
            <div className="flex items-center gap-2 mb-5">
              <MapPin className="w-5 h-5 text-slate-700" />
              <h2 className="text-slate-900 font-medium">Risk Concentration</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {/* By Region */}
              <div>
                <h3 className="text-xs text-slate-600 font-medium mb-3 uppercase">By Depot</h3>
                <div className="space-y-2">
                  {oversightData.riskConcentration.byRegion.map((item, index) => (
                    <div key={index} className="p-3 bg-slate-50 border border-slate-200 rounded">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-slate-700">{item.region}</span>
                        <span className="text-sm text-slate-900 font-medium">{item.atRisk}</span>
                      </div>
                      <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-slate-600"
                          style={{ width: `${item.percentage}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* By Shift */}
              <div>
                <h3 className="text-xs text-slate-600 font-medium mb-3 uppercase">By SLA Window</h3>
                <div className="space-y-2">
                  {oversightData.riskConcentration.byShift.map((item, index) => (
                    <div key={index} className="p-3 bg-slate-50 border border-slate-200 rounded">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-slate-700">{item.shift}</span>
                        <span className="text-sm text-slate-900 font-medium">{item.atRisk}</span>
                      </div>
                      <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-slate-600"
                          style={{ width: `${item.percentage}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* By Delivery Type */}
              <div>
                <h3 className="text-xs text-slate-600 font-medium mb-3 uppercase">
                  By Delivery Type
                </h3>
                <div className="space-y-2">
                  {oversightData.riskConcentration.byDeliveryType.map((item, index) => (
                    <div key={index} className="p-3 bg-slate-50 border border-slate-200 rounded">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm text-slate-700">{item.type}</span>
                        <span className="text-sm text-slate-900 font-medium">
                          {item.atRisk}/{item.total}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 mb-2">{item.percentage}% at risk</div>
                      <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-slate-600"
                          style={{ width: `${item.percentage}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* LAYER 3 — POLICY STRESS INDICATORS */}
          <div className="bg-white rounded-lg border border-slate-300 shadow-sm p-6">
            <div className="flex items-center gap-2 mb-5">
              <Shield className="w-5 h-5 text-slate-700" />
              <h2 className="text-slate-900 font-medium">Policy Stress Indicators</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <h3 className="text-xs text-slate-600 font-medium mb-3 uppercase">
                  Escalations per Policy
                </h3>
                <div className="space-y-2">
                  {oversightData.policyStress.escalationsPerPolicy.length === 0 && (
                    <div className="text-sm text-slate-600">No escalations in this window</div>
                  )}
                  {oversightData.policyStress.escalationsPerPolicy.map((item, index) => (
                    <div
                      key={index}
                      className="p-3 bg-slate-50 border border-slate-200 rounded flex items-center justify-between"
                    >
                      <div className="flex-1">
                        <div className="text-sm text-slate-900 mb-1">{item.policy}</div>
                        <div className="flex items-center gap-2">
                          {getTrendIcon(item.trend)}
                          <span className="text-xs text-slate-600">{item.trend}</span>
                        </div>
                      </div>
                      <div className="text-xl text-slate-900 font-medium">{item.triggered}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-xs text-slate-600 font-medium mb-3 uppercase">
                  Breach Frequency Trend
                </h3>
                <div className="p-5 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="text-xs text-slate-600 mb-2">Policy Exceptions Requested</div>
                  <div className="text-4xl text-slate-900 font-medium mb-3">
                    {oversightData.policyStress.breachFrequency.total}
                  </div>
                  <div className="flex items-center gap-2">
                    {getTrendIcon(oversightData.policyStress.breachFrequency.trend)}
                    <span className="text-sm text-slate-700">
                      {oversightData.policyStress.breachFrequency.trend} (
                      {oversightData.policyStress.breachFrequency.changePercent > 0 ? "+" : ""}
                      {oversightData.policyStress.breachFrequency.changePercent}% vs previous
                      period)
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* LAYER 4 — VIP RISK EXPOSURE (Business View) */}
          <div className="bg-white rounded-lg border border-slate-300 shadow-sm p-6">
            <div className="flex items-center gap-2 mb-5">
              <DollarSign className="w-5 h-5 text-slate-700" />
              <h2 className="text-slate-900 font-medium">VIP Risk Exposure</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <h3 className="text-xs text-slate-600 font-medium mb-3 uppercase">
                  Current Status
                </h3>
                <div className="space-y-3">
                  <div className="p-4 bg-slate-50 border border-slate-300 rounded-lg">
                    <div className="text-xs text-slate-600 mb-2">VIP Deliveries at Risk</div>
                    <div className="text-3xl text-slate-900 font-medium">
                      {oversightData.vipRisk.currentlyAtRisk}
                    </div>
                  </div>
                  <div className="p-4 bg-slate-50 border border-slate-300 rounded-lg">
                    <div className="text-xs text-slate-600 mb-2">VIP Breaches</div>
                    <div className="flex items-center gap-2">
                      {getTrendIcon(oversightData.vipRisk.breachTrend)}
                      <span className="text-lg text-slate-900 font-medium capitalize">
                        {oversightData.vipRisk.breachTrend}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xs text-slate-600 font-medium mb-3 uppercase">
                  What Is Driving VIP Risk
                </h3>
                <div className="space-y-2">
                  {oversightData.vipRisk.repeatExposurePatterns.length === 0 && (
                    <div className="text-sm text-slate-600">No VIP deliveries at risk</div>
                  )}
                  {oversightData.vipRisk.repeatExposurePatterns.map((item, index) => (
                    <div
                      key={index}
                      className="p-3 bg-slate-50 border border-slate-200 rounded flex items-center justify-between"
                    >
                      <span className="text-sm text-slate-700">{item.pattern}</span>
                      <span className="text-sm text-slate-900 font-medium">{item.frequency}x</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* LAYER 5 — ROOT CAUSE PATTERNS (Systemic Causes) */}
          <div className="bg-white rounded-lg border border-slate-300 shadow-sm p-6">
            <div className="flex items-center gap-2 mb-5">
              <BarChart3 className="w-5 h-5 text-slate-700" />
              <h2 className="text-slate-900 font-medium">Root Cause Patterns</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <h3 className="text-xs text-slate-600 font-medium mb-3 uppercase">
                  Alerts by Cause
                </h3>
                <div className="space-y-2">
                  {oversightData.rootCausePatterns.topCauses.length === 0 && (
                    <div className="text-sm text-slate-600">No alerts in this window</div>
                  )}
                  {oversightData.rootCausePatterns.topCauses.map((item, index) => (
                    <div key={index} className="p-3 bg-slate-50 border border-slate-200 rounded">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-slate-700">{item.cause}</span>
                        <div className="flex items-center gap-2">
                          {getTrendIcon(item.trend)}
                          <span className="text-sm text-slate-900 font-medium">
                            {item.frequency}
                          </span>
                        </div>
                      </div>
                      <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-slate-600"
                          style={{ width: `${item.percentage}%` }}
                        />
                      </div>
                      <div className="text-xs text-slate-600 mt-1">{item.percentage}% of total</div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-xs text-slate-600 font-medium mb-3 uppercase">
                  Pattern Correlations
                </h3>
                <div className="space-y-3">
                  {oversightData.rootCausePatterns.correlations.length === 0 && (
                    <div className="text-sm text-slate-600">
                      Not enough alerts to show a pattern
                    </div>
                  )}
                  {oversightData.rootCausePatterns.correlations.map((item, index) => (
                    <div key={index} className="p-4 bg-slate-50 border border-slate-200 rounded">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs text-slate-600 uppercase">
                          Correlation Strength
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-xs ${
                            item.strength === "high"
                              ? "bg-slate-700 text-white"
                              : "bg-slate-300 text-slate-700"
                          }`}
                        >
                          {item.strength}
                        </span>
                      </div>
                      <p className="text-sm text-slate-900">{item.correlation}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* LAYER 6 — ESCALATION CONTEXT (Governance Bridge) */}
          <div className="bg-white rounded-lg border border-slate-300 shadow-sm p-6">
            <div className="flex items-center gap-2 mb-5">
              <AlertTriangle className="w-5 h-5 text-slate-700" />
              <h2 className="text-slate-900 font-medium">Escalation Context</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 bg-slate-50 border border-slate-300 rounded-lg">
                <div className="text-xs text-slate-600 mb-3">Escalation Volume Trend</div>
                <div className="flex items-center gap-2 mb-2">
                  {getTrendIcon(oversightData.escalationContext.volumeTrend.direction)}
                  <span className="text-2xl text-slate-900 font-medium">
                    {oversightData.escalationContext.volumeTrend.changePercent > 0 ? "+" : ""}
                    {oversightData.escalationContext.volumeTrend.changePercent}%
                  </span>
                </div>
                <div className="text-xs text-slate-600">
                  {oversightData.escalationContext.volumeTrend.current} this period vs{" "}
                  {oversightData.escalationContext.volumeTrend.previous} the period before
                </div>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-300 rounded-lg">
                <div className="text-xs text-slate-600 mb-3">Escalation Ratio</div>
                <div className="text-2xl text-slate-900 font-medium mb-2">
                  {oversightData.escalationContext.escalationRatio.percentage}%
                </div>
                <div className="text-xs text-slate-600">
                  {oversightData.escalationContext.escalationRatio.escalations} escalations for{" "}
                  {oversightData.escalationContext.escalationRatio.totalAlerts} alerts
                </div>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-300 rounded-lg">
                <div className="text-xs text-slate-600 mb-3">Avg Time to Escalation</div>
                <div className="text-2xl text-slate-900 font-medium mb-2">
                  {oversightData.escalationContext.avgTimeToEscalation}
                </div>
                <div className="text-xs text-slate-600">
                  From alert detection to escalation request
                </div>
              </div>
            </div>
          </div>

          {/* LAYER 7 — GOVERNANCE INSIGHTS (Secondary) */}
          <div className="bg-white rounded-lg border border-slate-300 shadow-sm p-6">
            <div className="flex items-center gap-2 mb-5">
              <FileText className="w-5 h-5 text-slate-700" />
              <h2 className="text-slate-900 font-medium">Governance Insights</h2>
            </div>

            <div className="space-y-3">
              {oversightData.governanceInsights.length === 0 && (
                <div className="text-sm text-slate-600">Nothing stands out in this window.</div>
              )}
              {oversightData.governanceInsights.map((item, index) => (
                <div key={index} className="p-5 bg-blue-50 border border-blue-200 rounded-lg">
                  <div className="flex items-start gap-3">
                    <Info className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="px-2 py-0.5 bg-blue-100 text-blue-700 text-xs rounded uppercase font-medium">
                          {item.type}
                        </span>
                      </div>
                      <div className="text-sm text-slate-900 mb-2">
                        <strong>Insight:</strong> {item.insight}
                      </div>
                      <div className="text-sm text-blue-800">
                        <strong>Recommendation:</strong> {item.recommendation}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-5 p-4 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="flex items-start gap-2 text-xs">
                <Info className="w-4 h-4 text-slate-600 flex-shrink-0 mt-0.5" />
                <span className="text-slate-700">
                  These insights are advisory only. No direct configuration changes can be made from
                  this screen. Use these patterns to inform policy reviews and resource planning.
                </span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
