import { Route, User, Building2, AlertTriangle } from 'lucide-react';
import { RiskFilters, HighRiskEntity } from './RiskFocusView';

interface RiskDistributionProps {
  filters: RiskFilters;
  entities: HighRiskEntity[];
  depots: { id: string; name: string }[];
}

interface RiskCluster {
  id: string;
  name: string;
  riskCount: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
}

export function RiskDistribution({ entities, depots }: RiskDistributionProps) {
  // Group the (already filtered) at-risk entities three ways
  const cluster = (key: (e: HighRiskEntity) => string): RiskCluster[] => {
    const groups = new Map<string, HighRiskEntity[]>();
    for (const e of entities) groups.set(key(e), [...(groups.get(key(e)) ?? []), e]);
    return [...groups.entries()]
      .map(([name, list]) => ({
        id: name,
        name,
        riskCount: list.reduce((n, e) => n + e.riskCount, 0),
        criticalCount: list.filter((e) => e.severity === 'critical').length,
        highCount: list.filter((e) => e.severity === 'high').length,
        mediumCount: list.filter((e) => e.severity === 'medium').length,
      }))
      .sort((x, y) => y.riskCount - x.riskCount)
      .slice(0, 4);
  };
  const depotName = (id: string | null | undefined) => depots.find((d) => d.id === id)?.name ?? 'Unassigned';

  const routeClusters: RiskCluster[] = cluster((e) => (e.entityType === 'Route' ? e.entityId : `Route of ${e.driverName ?? '—'}`));
  const driverClusters: RiskCluster[] = cluster((e) => e.driverName ?? 'Unassigned');
  const depotClusters: RiskCluster[] = cluster((e) => depotName(e.depotId));

  const renderCluster = (cluster: RiskCluster, icon: React.ReactNode, bgColor: string) => {
    const hasHighRisk = cluster.criticalCount > 0 || cluster.highCount > 1;
    
    return (
      <button
        key={cluster.id}
        className={`${bgColor} border rounded-lg p-4 text-left hover:shadow-md transition-all duration-200 ${
          hasHighRisk ? 'border-amber-300' : 'border-slate-200'
        }`}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            {icon}
            <span className="text-slate-900 text-sm">{cluster.name}</span>
          </div>
          {hasHighRisk && (
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-600">Total Risks</span>
            <span className="text-slate-900">{cluster.riskCount}</span>
          </div>

          {/* Risk Severity Breakdown */}
          <div className="flex gap-1 h-2 rounded-full overflow-hidden bg-slate-200">
            {cluster.criticalCount > 0 && (
              <div
                className="bg-red-500"
                style={{ width: `${(cluster.criticalCount / cluster.riskCount) * 100}%` }}
                title={`${cluster.criticalCount} critical`}
              />
            )}
            {cluster.highCount > 0 && (
              <div
                className="bg-amber-500"
                style={{ width: `${(cluster.highCount / cluster.riskCount) * 100}%` }}
                title={`${cluster.highCount} high`}
              />
            )}
            {cluster.mediumCount > 0 && (
              <div
                className="bg-yellow-500"
                style={{ width: `${(cluster.mediumCount / cluster.riskCount) * 100}%` }}
                title={`${cluster.mediumCount} medium`}
              />
            )}
          </div>

          <div className="flex gap-3 text-xs">
            {cluster.criticalCount > 0 && (
              <span className="text-red-600">{cluster.criticalCount} critical</span>
            )}
            {cluster.highCount > 0 && (
              <span className="text-amber-600">{cluster.highCount} high</span>
            )}
            {cluster.mediumCount > 0 && (
              <span className="text-yellow-600">{cluster.mediumCount} medium</span>
            )}
          </div>
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-6">
      {/* Routes Distribution */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
        <div className="flex items-center gap-2 mb-4">
          <Route className="w-5 h-5 text-blue-600" />
          <h3 className="text-slate-900">Risk Distribution by Route</h3>
          <span className="text-xs text-slate-600 bg-slate-100 px-2 py-1 rounded">
            {routeClusters.length} routes with multiple risks
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {routeClusters.map(cluster => 
            renderCluster(cluster, <Route className="w-4 h-4 text-blue-600" />, 'bg-blue-50')
          )}
        </div>
      </div>

      {/* Drivers Distribution */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
        <div className="flex items-center gap-2 mb-4">
          <User className="w-5 h-5 text-purple-600" />
          <h3 className="text-slate-900">Risk Distribution by Driver</h3>
          <span className="text-xs text-slate-600 bg-slate-100 px-2 py-1 rounded">
            {driverClusters.length} drivers with multiple risks
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {driverClusters.map(cluster => 
            renderCluster(cluster, <User className="w-4 h-4 text-purple-600" />, 'bg-purple-50')
          )}
        </div>
      </div>

      {/* Depots Distribution */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
        <div className="flex items-center gap-2 mb-4">
          <Building2 className="w-5 h-5 text-green-600" />
          <h3 className="text-slate-900">Risk Distribution by Depot</h3>
          <span className="text-xs text-slate-600 bg-slate-100 px-2 py-1 rounded">
            {depotClusters.length} depots with active risks
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {depotClusters.map(cluster => 
            renderCluster(cluster, <Building2 className="w-4 h-4 text-green-600" />, 'bg-green-50')
          )}
        </div>
      </div>
    </div>
  );
}
