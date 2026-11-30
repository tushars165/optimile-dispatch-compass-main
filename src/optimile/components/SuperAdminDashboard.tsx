import { useEffect, useState } from 'react';
import { Building2, CheckCircle, XCircle, AlertTriangle, Activity, TrendingUp, TrendingDown, DollarSign } from 'lucide-react';
import { PlanDonut, segmentColor } from './PlanDonut';
import {
  TENANT_STATUS_LABELS,
  buildOverview,
  getAverageFirstResponseHours,
  getTenantDirectory,
  listTickets,
  overUserLimit,
  timeAgo,
  type PlatformOverview,
  type TicketRow,
} from '../api/superAdmin';

interface SuperAdminDashboardProps {
  onNavigate?: (screen: string) => void;
  onOpenTenant?: (tenantId: string) => void;
}

const money = (n: number) =>
  n >= 10_000 ? `$${(n / 1000).toFixed(n >= 100_000 ? 0 : 1)}K` : `$${n.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;

export function SuperAdminDashboard({ onNavigate, onOpenTenant }: SuperAdminDashboardProps) {
  const [overview, setOverview] = useState<PlatformOverview | null>(null);
  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [responseHours, setResponseHours] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([getTenantDirectory(), listTickets(), getAverageFirstResponseHours()])
      .then(([tenants, ticketRows, hours]) => {
        setOverview(buildOverview(tenants, ticketRows));
        setTickets(ticketRows);
        setResponseHours(hours);
        setLoadError(null);
      })
      .catch((err) => setLoadError(err instanceof Error ? err.message : 'Could not load dashboard'));
  }, []);

  if (!overview) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p className={loadError ? 'text-red-600' : 'text-muted-foreground'}>{loadError ?? 'Loading dashboard...'}</p>
      </div>
    );
  }

  const openTickets = tickets.filter((t) => t.status !== 'resolved');
  const openEscalations = openTickets.filter((t) => t.escalated);
  const criticalOpen = openTickets.filter((t) => t.priority === 'Critical');
  const escalationsByTenant = new Map<string, number>();
  for (const t of tickets.filter((x) => x.escalated)) {
    escalationsByTenant.set(t.tenant_id, (escalationsByTenant.get(t.tenant_id) ?? 0) + 1);
  }
  const repeatedEscalations = [...escalationsByTenant.values()].filter((n) => n > 1).length;
  const lastTicketByTenant = new Map<string, string>();
  for (const t of tickets) {
    const prev = lastTicketByTenant.get(t.tenant_id);
    if (!prev || t.created_at > prev) lastTicketByTenant.set(t.tenant_id, t.created_at);
  }

  const growth = overview.growth;
  const maxMrr = Math.max(...growth.map((g) => g.estimatedMrr), 1);
  const previous = growth[growth.length - 2]?.estimatedMrr ?? 0;
  const current = growth[growth.length - 1]?.estimatedMrr ?? 0;
  const change = previous > 0 ? ((current - previous) / previous) * 100 : null;
  const anyPrice = growth.some((g) => g.estimatedMrr > 0);

  const live = overview.totalTenants;
  const aiTotal = overview.aiEnabled + overview.aiDisabled;
  const overLimitCount = overview.atRisk.filter(overUserLimit).length;

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="bg-card border-b border-border px-4 sm:px-6 py-5 shadow-sm">
        <div className="max-w-7xl mx-auto">
          <h1 className="text-foreground">Dashboard</h1>
          <p className="text-muted-foreground text-sm">Platform-level oversight and governance</p>
        </div>
      </header>

      {/* Main Content */}
      <main className="px-4 sm:px-6 py-6">
        <div className="max-w-7xl mx-auto space-y-6">

          {/* STEP 1 — KPI STRIP */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-card border border-border rounded-lg p-6 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 bg-blue-50 rounded-lg flex items-center justify-center">
                  <Building2 className="w-5 h-5 text-blue-600" />
                </div>
              </div>
              <p className="text-3xl text-foreground mb-1">{overview.totalTenants}</p>
              <p className="text-muted-foreground text-sm">Total Tenants</p>
              <p className="text-muted-foreground text-xs mt-1">Excluding decommissioned</p>
            </div>

            <div className="bg-card border border-border rounded-lg p-6 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 bg-green-50 rounded-lg flex items-center justify-center">
                  <CheckCircle className="w-5 h-5 text-green-600" />
                </div>
              </div>
              <p className="text-3xl text-foreground mb-1">{overview.byStatus.active}</p>
              <p className="text-muted-foreground text-sm">Active Tenants</p>
              <p className="text-muted-foreground text-xs mt-1">{overview.byStatus.requested} awaiting review</p>
            </div>

            <div className="bg-card border border-border rounded-lg p-6 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 bg-red-50 rounded-lg flex items-center justify-center">
                  <XCircle className="w-5 h-5 text-red-600" />
                </div>
              </div>
              <p className="text-3xl text-foreground mb-1">{overview.byStatus.suspended}</p>
              <p className="text-muted-foreground text-sm">Suspended Tenants</p>
              <p className="text-muted-foreground text-xs mt-1">{overview.byStatus.restricted} restricted</p>
            </div>

            <div className="bg-card border border-border rounded-lg p-6 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 bg-purple-50 rounded-lg flex items-center justify-center">
                  <DollarSign className="w-5 h-5 text-purple-600" />
                </div>
              </div>
              <p className="text-3xl text-foreground mb-1">{overview.activeSubscriptions}</p>
              <p className="text-muted-foreground text-sm">Active Subscriptions</p>
              <p className="text-muted-foreground text-xs mt-1">Active or restricted, on a plan</p>
            </div>

            <div className="bg-card border border-border rounded-lg p-6 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 bg-amber-50 rounded-lg flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5 text-amber-600" />
                </div>
              </div>
              <p className="text-3xl text-foreground mb-1">{overview.openTickets}</p>
              <p className="text-muted-foreground text-sm">Open Support Tickets</p>
              <p className="text-muted-foreground text-xs mt-1">{criticalOpen.length} critical</p>
            </div>
          </div>

          {/* STEP 2 — REVENUE TREND (estimated from plan list prices) */}
          <div className="bg-card rounded-lg shadow-sm border border-border p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
              <div>
                <h2 className="text-foreground mb-1">Estimated Monthly Revenue</h2>
                <p className="text-muted-foreground text-sm">
                  Plan list prices × active tenants at each month end. Not billed revenue; no billing system is connected.
                </p>
              </div>
              {change !== null && (
                <div className={`flex items-center gap-2 ${change >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  {change >= 0 ? <TrendingUp className="w-5 h-5" /> : <TrendingDown className="w-5 h-5" />}
                  <span className="text-sm">{change >= 0 ? '+' : ''}{change.toFixed(1)}% vs last month</span>
                </div>
              )}
            </div>

            {!anyPrice && (
              <p className="text-muted-foreground text-sm mb-4">
                No plan has a price yet. Set prices in Subscriptions → Manage Plans to see revenue estimates.
              </p>
            )}
            <div className="h-64 flex items-end justify-between gap-4">
              {growth.map((data) => {
                const heightPercent = (data.estimatedMrr / maxMrr) * 100;
                return (
                  <div key={data.month} className="flex-1 flex flex-col items-center gap-3 h-full justify-end">
                    <div className="w-full flex flex-col items-center gap-2 flex-1 justify-end">
                      <span className="text-xs text-muted-foreground">{money(data.estimatedMrr)}</span>
                      <div
                        className="w-full bg-blue-500 rounded-t-lg transition-all hover:bg-blue-600"
                        style={{ height: `${Math.max(heightPercent, 1)}%` }}
                      />
                    </div>
                    <div className="text-center">
                      <p className="text-sm text-foreground">{data.month}</p>
                      <p className="text-xs text-muted-foreground">{data.tenants} tenants</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* STEP 3 — SUBSCRIPTION MIX */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-card rounded-lg shadow-sm border border-border p-6">
              <h2 className="text-foreground mb-6">Subscription Mix</h2>

              <div className="flex items-center justify-center mb-6">
                <PlanDonut segments={overview.planMix} total={live} />
              </div>

              <div className="space-y-3">
                {overview.planMix.map((plan) => (
                  <div key={plan.name} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className={`w-3 h-3 ${segmentColor(plan.tier).dot} rounded-full`} />
                      <span className="text-foreground text-sm">{plan.name}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-foreground">{plan.count}</span>
                      <span className="text-muted-foreground text-sm ml-2">
                        ({live ? Math.round((plan.count / live) * 100) : 0}%)
                      </span>
                    </div>
                  </div>
                ))}
                {overview.planMix.length === 0 && <p className="text-muted-foreground text-sm">No tenants yet</p>}
              </div>
            </div>

            <div className="bg-card rounded-lg shadow-sm border border-border p-6">
              <h2 className="text-foreground mb-6">Plan Distribution Insights</h2>

              <div className="space-y-4">
                {overview.planMix.slice(0, 3).map((plan) => (
                  <div key={plan.name} className="p-4 bg-muted border border-border rounded-lg">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-foreground">{plan.name}</span>
                      <span className="text-foreground">{live ? Math.round((plan.count / live) * 100) : 0}%</span>
                    </div>
                    <p className="text-muted-foreground text-sm">
                      {plan.count} tenant{plan.count === 1 ? '' : 's'}
                    </p>
                  </div>
                ))}

                <div className={`mt-6 p-4 rounded-lg border ${overLimitCount ? 'bg-red-50 border-red-200' : 'bg-green-50 border-green-200'}`}>
                  <div className="flex items-center gap-2 mb-2">
                    <AlertTriangle className={`w-4 h-4 ${overLimitCount ? 'text-red-700' : 'text-green-700'}`} />
                    <span className={overLimitCount ? 'text-red-900' : 'text-green-900'}>Plan Limit Alert</span>
                  </div>
                  <p className={`text-sm ${overLimitCount ? 'text-red-700' : 'text-green-700'}`}>
                    {overLimitCount
                      ? `${overLimitCount} tenant${overLimitCount === 1 ? '' : 's'} exceeding plan user limits`
                      : 'No tenant is over its plan user limit'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* STEP 4 — TENANT RISK & ATTENTION GRID */}
          <div className="bg-card rounded-lg shadow-sm border border-border p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
              <div>
                <h2 className="text-foreground mb-1">Tenants Requiring Attention</h2>
                <p className="text-muted-foreground text-sm">Status, plan-limit, sign-in and SLA signals</p>
              </div>
              <button onClick={() => onNavigate?.('superadmin-tenants')} className="text-primary hover:text-blue-700 text-sm">
                View All Tenants
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-muted border-b border-border">
                  <tr>
                    <th className="px-4 py-3 text-left text-foreground text-sm">Tenant Name</th>
                    <th className="px-4 py-3 text-left text-foreground text-sm">Status</th>
                    <th className="px-4 py-3 text-left text-foreground text-sm">Subscription Plan</th>
                    <th className="px-4 py-3 text-left text-foreground text-sm">Risk Reason</th>
                    <th className="px-4 py-3 text-left text-foreground text-sm">AI Status</th>
                    <th className="px-4 py-3 text-left text-foreground text-sm">Last Ticket</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {overview.atRisk.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">No tenants need attention</td>
                    </tr>
                  )}
                  {overview.atRisk.map((tenant) => (
                    <tr
                      key={tenant.id}
                      onClick={() => onOpenTenant?.(tenant.id)}
                      className="hover:bg-accent transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3 text-foreground">{tenant.name}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-1 rounded text-xs ${
                          tenant.status === 'active'
                            ? 'bg-green-50 text-green-700 border border-green-200'
                            : tenant.status === 'suspended'
                            ? 'bg-red-50 text-red-700 border border-red-200'
                            : tenant.status === 'requested'
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}>
                          {TENANT_STATUS_LABELS[tenant.status]}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-foreground">{tenant.plan_name ?? 'No plan'}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {tenant.risks.map((risk) => (
                            <span key={risk} className="px-2 py-1 bg-slate-100 text-slate-700 border border-slate-200 rounded text-xs">
                              {risk}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-1 rounded text-xs ${
                          tenant.ai_allowed
                            ? 'bg-green-50 text-green-700 border border-green-200'
                            : 'bg-slate-50 text-slate-600 border border-slate-200'
                        }`}>
                          {tenant.ai_allowed ? 'Enabled' : 'Disabled'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground text-sm">
                        {lastTicketByTenant.has(tenant.id) ? timeAgo(lastTicketByTenant.get(tenant.id)) : 'None'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* STEP 5 — AI GOVERNANCE SNAPSHOT */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-card border border-border rounded-lg p-6 shadow-sm">
              <h3 className="text-foreground mb-4">AI Enabled vs Disabled</h3>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground text-sm">AI Enabled</span>
                  <span className="text-foreground">{overview.aiEnabled}</span>
                </div>
                <div className="w-full bg-slate-200 rounded-full h-2">
                  <div className="bg-green-500 h-2 rounded-full" style={{ width: `${aiTotal ? (overview.aiEnabled / aiTotal) * 100 : 0}%` }} />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground text-sm">AI Disabled</span>
                  <span className="text-foreground">{overview.aiDisabled}</span>
                </div>
                <div className="w-full bg-slate-200 rounded-full h-2">
                  <div className="bg-slate-400 h-2 rounded-full" style={{ width: `${aiTotal ? (overview.aiDisabled / aiTotal) * 100 : 0}%` }} />
                </div>
              </div>
            </div>

            <div className="bg-card border border-border rounded-lg p-6 shadow-sm md:col-span-2">
              <h3 className="text-foreground mb-4 flex items-center gap-2">
                <Activity className="w-4 h-4" />
                AI Overrides, Guardrails & Confidence
              </h3>
              <p className="text-muted-foreground text-sm">
                Not connected yet. These metrics need AI decision telemetry from the dispatch engine, which the platform
                does not record today.
              </p>
            </div>
          </div>

          {/* STEP 6 — SUPPORT & ESCALATION SUMMARY */}
          <div className="bg-card rounded-lg shadow-sm border border-border p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
              <div>
                <h2 className="text-foreground mb-1">Support & Escalation Summary</h2>
                <p className="text-muted-foreground text-sm">Platform-level support and escalation metrics</p>
              </div>
              <button onClick={() => onNavigate?.('superadmin-support')} className="text-primary hover:text-blue-700 text-sm">
                View Support Module
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 bg-muted rounded-lg">
                <p className="text-muted-foreground text-sm mb-2">Open Platform Escalations</p>
                <p className="text-3xl text-foreground">{openEscalations.length}</p>
              </div>

              <div className="p-4 bg-muted rounded-lg">
                <p className="text-muted-foreground text-sm mb-2">Average First Response</p>
                <p className="text-3xl text-foreground">{responseHours === null ? '—' : `${responseHours.toFixed(1)}h`}</p>
              </div>

              <div className="p-4 bg-muted rounded-lg">
                <p className="text-muted-foreground text-sm mb-2">Tenants with Repeated Escalations</p>
                <p className="text-3xl text-foreground">{repeatedEscalations}</p>
              </div>

              <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-red-700 text-sm mb-2">Open Critical Tickets</p>
                <p className="text-3xl text-red-900">{criticalOpen.length}</p>
              </div>
            </div>
          </div>

        </div>
      </main>
    </div>
  );
}
