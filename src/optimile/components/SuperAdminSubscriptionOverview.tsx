import { useEffect, useState } from 'react';
import { Package, Users, AlertTriangle, Settings } from 'lucide-react';
import { PlanDonut, segmentColor } from './PlanDonut';
import {
  getTenantDirectory,
  listPlans,
  overUserLimit,
  type PlanSummary,
  type TenantDirectoryRow,
} from '../api/superAdmin';

interface SuperAdminSubscriptionOverviewProps {
  onViewPlans: () => void;
  refreshKey?: number;
}

export function SuperAdminSubscriptionOverview({ onViewPlans, refreshKey = 0 }: SuperAdminSubscriptionOverviewProps) {
  const [plans, setPlans] = useState<PlanSummary[]>([]);
  const [tenants, setTenants] = useState<TenantDirectoryRow[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([listPlans(), getTenantDirectory()])
      .then(([p, t]) => {
        setPlans(p);
        setTenants(t.filter((row) => row.status !== 'decommissioned'));
        setLoadError(null);
      })
      .catch((err) => setLoadError(err instanceof Error ? err.message : 'Could not load subscriptions'));
  }, [refreshKey]);

  const totalTenants = tenants.length;
  const planDistribution = plans
    .map((plan) => ({
      name: plan.name,
      tier: plan.tier,
      count: plan.tenantCount,
      percentage: totalTenants ? Math.round((plan.tenantCount / totalTenants) * 100) : 0,
      color: segmentColor(plan.tier).dot,
    }))
    .sort((a, b) => b.count - a.count);

  const usedPlans = plans.filter((p) => p.tenantCount > 0).length;
  const customPlans = plans.filter((p) => p.tier === 'Custom').length;
  const overLimit = tenants.filter(overUserLimit);
  const overLimitByPlan = [...new Set(overLimit.map((t) => t.plan_name ?? 'No plan'))].map((name) => ({
    name,
    count: overLimit.filter((t) => (t.plan_name ?? 'No plan') === name).length,
  }));
  const leader = planDistribution[0];

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="bg-card border-b border-border px-4 sm:px-6 py-5 shadow-sm">
        <div className="max-w-7xl mx-auto">
          <h1 className="text-foreground">Subscription Management</h1>
          <p className="text-muted-foreground text-sm">Platform-level subscription governance and plan control</p>
        </div>
      </header>

      <main className="px-4 sm:px-6 py-6">
        <div className="max-w-7xl mx-auto space-y-6">

          {/* SECTION 1 — KPI STRIP */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {/* Total Subscription Plans */}
            <div className="bg-card border border-border rounded-lg p-6 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 bg-blue-50 rounded-lg flex items-center justify-center">
                  <Package className="w-5 h-5 text-blue-600" />
                </div>
              </div>
              <p className="text-3xl text-foreground mb-1">{plans.length}</p>
              <p className="text-muted-foreground text-sm">Total Subscription Plans</p>
              <p className="text-muted-foreground text-xs mt-1">All plan templates</p>
            </div>

            {/* Active Plans */}
            <div className="bg-card border border-border rounded-lg p-6 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 bg-green-50 rounded-lg flex items-center justify-center">
                  <Package className="w-5 h-5 text-green-600" />
                </div>
              </div>
              <p className="text-3xl text-foreground mb-1">{usedPlans}</p>
              <p className="text-muted-foreground text-sm">Active Plans</p>
              <p className="text-muted-foreground text-xs mt-1">Used by ≥1 tenant</p>
            </div>

            {/* Inactive Plans */}
            <div className="bg-card border border-border rounded-lg p-6 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 bg-slate-50 rounded-lg flex items-center justify-center">
                  <Package className="w-5 h-5 text-slate-600" />
                </div>
              </div>
              <p className="text-3xl text-foreground mb-1">{plans.length - usedPlans}</p>
              <p className="text-muted-foreground text-sm">Inactive Plans</p>
              <p className="text-muted-foreground text-xs mt-1">Defined but not assigned</p>
            </div>

            {/* Custom Plans */}
            <div className="bg-card border border-border rounded-lg p-6 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 bg-purple-50 rounded-lg flex items-center justify-center">
                  <Settings className="w-5 h-5 text-purple-600" />
                </div>
              </div>
              <p className="text-3xl text-foreground mb-1">{customPlans}</p>
              <p className="text-muted-foreground text-sm">Custom Plans</p>
              <p className="text-muted-foreground text-xs mt-1">Tenant-specific</p>
            </div>

            {/* Tenants Over Limits */}
            <div className="bg-card border border-border rounded-lg p-6 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 bg-red-50 rounded-lg flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5 text-red-600" />
                </div>
              </div>
              <p className="text-3xl text-foreground mb-1">{overLimit.length}</p>
              <p className="text-muted-foreground text-sm">Over Subscription Limits</p>
              <p className="text-muted-foreground text-xs mt-1">Exceeding plan limits</p>
            </div>
          </div>

          {loadError && <p role="alert" className="text-red-600 text-sm">{loadError}</p>}

          {/* SECTION 2 — PLAN DISTRIBUTION SNAPSHOT */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Donut Chart */}
            <div className="bg-card rounded-lg shadow-sm border border-border p-6">
              <h2 className="text-foreground mb-6">Plan Distribution</h2>
              
              <div className="flex items-center justify-center mb-6">
                <PlanDonut segments={planDistribution} total={totalTenants} />
              </div>

              {/* Legend */}
              <div className="space-y-3">
                {planDistribution.filter(p => p.count > 0).map((plan, index) => (
                  <div key={index} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className={`w-3 h-3 ${plan.color} rounded-full`} />
                      <span className="text-foreground text-sm">{plan.name}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-foreground">{plan.count}</span>
                      <span className="text-muted-foreground text-sm ml-2">({plan.percentage}%)</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Plan Insights */}
            <div className="bg-card rounded-lg shadow-sm border border-border p-6">
              <h2 className="text-foreground mb-6">Plan Insights & Risks</h2>
              
              <div className="space-y-4">
                {leader && leader.count > 0 ? (
                  <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-green-900">Most Adopted Plan</span>
                      <span className="text-green-900">{leader.percentage}%</span>
                    </div>
                    <p className="text-green-700 text-sm">{leader.name} has {leader.count} of {totalTenants} tenants</p>
                  </div>
                ) : (
                  <div className="p-4 bg-muted rounded-lg">
                    <p className="text-muted-foreground text-sm">No tenants are on a plan yet</p>
                  </div>
                )}

                {planDistribution.filter((p) => p.count === 0).length > 0 && (
                  <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-blue-900">Unassigned Plans</span>
                      <span className="text-blue-900">{planDistribution.filter((p) => p.count === 0).length}</span>
                    </div>
                    <p className="text-blue-700 text-sm">
                      {planDistribution.filter((p) => p.count === 0).map((p) => p.name).join(', ')} not used by any tenant
                    </p>
                  </div>
                )}

                <div className={`p-4 rounded-lg border ${overLimit.length ? 'bg-red-50 border-red-200' : 'bg-green-50 border-green-200'}`}>
                  <div className="flex items-center gap-2 mb-2">
                    <AlertTriangle className={`w-4 h-4 ${overLimit.length ? 'text-red-700' : 'text-green-700'}`} />
                    <span className={overLimit.length ? 'text-red-900' : 'text-green-900'}>Over-Limit Tenants</span>
                  </div>
                  <p className={`text-sm mb-2 ${overLimit.length ? 'text-red-700' : 'text-green-700'}`}>
                    {overLimit.length
                      ? `${overLimit.length} tenant${overLimit.length === 1 ? '' : 's'} above their plan's user limit`
                      : 'All tenants are within their plan user limits'}
                  </p>
                  {overLimitByPlan.length > 0 && (
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      {overLimitByPlan.map((p) => (
                        <div key={p.name}>
                          <p className="text-red-600">{p.name}: {p.count}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-4 bg-purple-50 border border-purple-200 rounded-lg">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-purple-900">Custom Plans</span>
                    <span className="text-purple-900">{customPlans}</span>
                  </div>
                  <p className="text-purple-700 text-sm">
                    {customPlans ? 'Tenant-specific plans add maintenance overhead' : 'No custom plans (low complexity risk)'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="bg-card rounded-lg shadow-sm border border-border p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-foreground mb-1">Plan Management</h2>
                <p className="text-muted-foreground text-sm">View and manage all subscription plan templates</p>
              </div>
              <button
                onClick={onViewPlans}
                className="px-6 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-blue-700 shadow-sm transition-colors"
              >
                Manage Plans
              </button>
            </div>
          </div>

        </div>
      </main>
    </div>
  );
}
