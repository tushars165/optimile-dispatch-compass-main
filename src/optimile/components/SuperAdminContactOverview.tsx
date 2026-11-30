import { useEffect, useState } from 'react';
import { Ticket, AlertTriangle, Clock, Users, AlertCircle } from 'lucide-react';
import { getTenantDirectory, isSlaBreached, listTickets, type TicketRow } from '../api/superAdmin';

interface SuperAdminContactOverviewProps {
  onViewTickets: () => void;
  refreshKey?: number;
}

const CATEGORIES = [
  { name: 'Subscription', color: 'bg-blue-500' },
  { name: 'AI & Feature Access', color: 'bg-purple-500' },
  { name: 'Account & Access', color: 'bg-green-500' },
  { name: 'Platform Issue', color: 'bg-red-500' },
  { name: 'Other', color: 'bg-slate-500' },
] as const;

function overdueBy(iso: string) {
  const hours = Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000);
  const days = Math.floor(hours / 24);
  return days ? `${days} day${days === 1 ? '' : 's'} ${hours % 24} hours` : `${hours} hours`;
}

export function SuperAdminContactOverview({ onViewTickets, refreshKey = 0 }: SuperAdminContactOverviewProps) {
  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [tenantTotal, setTenantTotal] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([listTickets(), getTenantDirectory()])
      .then(([t, tenants]) => {
        setTickets(t);
        setTenantTotal(tenants.filter((row) => row.status !== 'decommissioned').length);
        setLoadError(null);
      })
      .catch((err) => setLoadError(err instanceof Error ? err.message : 'Could not load tickets'));
  }, [refreshKey]);

  const open = tickets.filter((t) => t.status !== 'resolved');
  const critical = open.filter((t) => t.priority === 'Critical');
  const awaitingAck = open.filter((t) => t.status === 'open');
  const breached = open.filter(isSlaBreached);
  const openByTenant = new Map<string, number>();
  for (const t of open) openByTenant.set(t.tenant_name, (openByTenant.get(t.tenant_name) ?? 0) + 1);
  const multiOpen = [...openByTenant.entries()].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]);
  const byCategory = CATEGORIES.map((c) => ({ ...c, count: open.filter((t) => t.category === c.name).length }));
  const criticalByCategory = CATEGORIES.map((c) => ({ name: c.name, count: critical.filter((t) => t.category === c.name).length }))
    .filter((c) => c.count > 0);
  const longestOverdue = breached.reduce<string | null>(
    (oldest, t) => (!oldest || t.sla_due_at < oldest ? t.sla_due_at : oldest),
    null,
  );

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="bg-card border-b border-border px-4 sm:px-6 py-5 shadow-sm">
        <div className="max-w-7xl mx-auto">
          <h1 className="text-foreground">Contact & Support</h1>
          <p className="text-muted-foreground text-sm">Platform-level visibility into tenant-raised tickets</p>
        </div>
      </header>

      <main className="px-4 sm:px-6 py-6">
        <div className="max-w-7xl mx-auto space-y-6">

          {/* SECTION 1 — KPI STRIP */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {/* Open Tickets */}
            <div className="bg-card border border-border rounded-lg p-6 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 bg-blue-50 rounded-lg flex items-center justify-center">
                  <Ticket className="w-5 h-5 text-blue-600" />
                </div>
              </div>
              <p className="text-3xl text-foreground mb-1">{open.length}</p>
              <p className="text-muted-foreground text-sm">Open Tickets</p>
              <p className="text-muted-foreground text-xs mt-1">All active tickets</p>
            </div>

            {/* Critical Tickets */}
            <div className="bg-card border border-border rounded-lg p-6 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 bg-red-50 rounded-lg flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5 text-red-600" />
                </div>
              </div>
              <p className="text-3xl text-foreground mb-1">{critical.length}</p>
              <p className="text-muted-foreground text-sm">Critical Tickets</p>
              <p className="text-muted-foreground text-xs mt-1">Highest priority</p>
            </div>

            {/* Awaiting Acknowledgement */}
            <div className="bg-card border border-border rounded-lg p-6 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 bg-amber-50 rounded-lg flex items-center justify-center">
                  <AlertCircle className="w-5 h-5 text-amber-600" />
                </div>
              </div>
              <p className="text-3xl text-foreground mb-1">{awaitingAck.length}</p>
              <p className="text-muted-foreground text-sm">Awaiting Acknowledgement</p>
              <p className="text-muted-foreground text-xs mt-1">Not yet acknowledged</p>
            </div>

            {/* Tenants with Multiple Open */}
            <div className="bg-card border border-border rounded-lg p-6 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 bg-purple-50 rounded-lg flex items-center justify-center">
                  <Users className="w-5 h-5 text-purple-600" />
                </div>
              </div>
              <p className="text-3xl text-foreground mb-1">{multiOpen.length}</p>
              <p className="text-muted-foreground text-sm">Tenants w/ Multiple Open</p>
              <p className="text-muted-foreground text-xs mt-1">Pattern detection</p>
            </div>

            {/* Overdue Tickets */}
            <div className="bg-card border border-border rounded-lg p-6 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 bg-orange-50 rounded-lg flex items-center justify-center">
                  <Clock className="w-5 h-5 text-orange-600" />
                </div>
              </div>
              <p className="text-3xl text-foreground mb-1">{breached.length}</p>
              <p className="text-muted-foreground text-sm">Overdue (SLA Breached)</p>
              <p className="text-muted-foreground text-xs mt-1">Requires attention</p>
            </div>
          </div>

          {loadError && <p role="alert" className="text-red-600 text-sm">{loadError}</p>}

          {/* SECTION 2 — TICKET INSIGHTS */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Category Breakdown */}
            <div className="bg-card rounded-lg shadow-sm border border-border p-6">
              <h2 className="text-foreground mb-6">Open Tickets by Category</h2>
              
              <div className="space-y-4">
                {byCategory.map((c) => (
                  <div key={c.name}>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-foreground text-sm">{c.name}</span>
                      <span className="text-foreground">{c.count}</span>
                    </div>
                    <div className="w-full bg-muted rounded-full h-2">
                      <div className={`${c.color} h-2 rounded-full`} style={{ width: `${open.length ? Math.round((c.count / open.length) * 100) : 0}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Priority & Risk Analysis */}
            <div className="bg-card rounded-lg shadow-sm border border-border p-6">
              <h2 className="text-foreground mb-6">Risk & Priority Analysis</h2>
              
              <div className="space-y-4">
                <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
                  <div className="flex items-center gap-2 mb-2">
                    <AlertTriangle className="w-4 h-4 text-red-700" />
                    <span className="text-red-900">Critical Priority</span>
                  </div>
                  <p className="text-red-700 text-sm mb-2">
                    {critical.length ? `${critical.length} ticket${critical.length === 1 ? '' : 's'} require immediate attention` : 'No open critical tickets'}
                  </p>
                  {criticalByCategory.length > 0 && (
                    <div className="text-xs text-red-600">
                      {criticalByCategory.map((c) => `${c.count} ${c.name}`).join(', ')}
                    </div>
                  )}
                </div>

                <div className="p-4 bg-orange-50 border border-orange-200 rounded-lg">
                  <div className="flex items-center gap-2 mb-2">
                    <Clock className="w-4 h-4 text-orange-700" />
                    <span className="text-orange-900">SLA Breach Alert</span>
                  </div>
                  <p className="text-orange-700 text-sm mb-2">
                    {breached.length ? `${breached.length} ticket${breached.length === 1 ? ' has' : 's have'} breached SLA deadline` : 'No tickets past their SLA deadline'}
                  </p>
                  {longestOverdue && (
                    <div className="text-xs text-orange-600">
                      Longest overdue: {overdueBy(longestOverdue)}
                    </div>
                  )}
                </div>

                <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg">
                  <div className="flex items-center gap-2 mb-2">
                    <AlertCircle className="w-4 h-4 text-amber-700" />
                    <span className="text-amber-900">Pattern Detected</span>
                  </div>
                  <p className="text-amber-700 text-sm mb-2">
                    {multiOpen.length ? `${multiOpen.length} tenant${multiOpen.length === 1 ? '' : 's'} with multiple open tickets` : 'No tenant has more than one open ticket'}
                  </p>
                  {multiOpen[0] && (
                    <div className="text-xs text-amber-600">
                      Highest: {multiOpen[0][0]} ({multiOpen[0][1]} open tickets)
                    </div>
                  )}
                </div>

                <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                  <div className="flex items-center gap-2 mb-2">
                    <Users className="w-4 h-4 text-blue-700" />
                    <span className="text-blue-900">Tenant Health</span>
                  </div>
                  <p className="text-blue-700 text-sm">
                    {openByTenant.size} of {tenantTotal} tenants have active tickets ({tenantTotal ? Math.round((openByTenant.size / tenantTotal) * 100) : 0}%)
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="bg-card rounded-lg shadow-sm border border-border p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-foreground mb-1">Ticket Management</h2>
                <p className="text-muted-foreground text-sm">View and manage all tenant-raised tickets</p>
              </div>
              <button
                onClick={onViewTickets}
                className="px-6 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-blue-700 shadow-sm transition-colors"
              >
                View All Tickets
              </button>
            </div>
          </div>

        </div>
      </main>
    </div>
  );
}
