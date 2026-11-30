import { useState } from 'react';
import { 
  Clock, 
  MapPin, 
  TrendingUp, 
  RefreshCw,
  Search,
  Filter,
  ArrowUpDown,
  ChevronDown
} from 'lucide-react';
import { RouteTableRow } from './RouteTableRow';
import { useOpsSnapshot } from '../api/useOpsSnapshot';
import { agoLabel, shiftLabel, todayLabel } from '../api/operations';

export interface Route {
  id: string;
  routeId: string;
  driverName: string;
  healthStatus: 'On Track' | 'At Risk' | 'Breached';
  remainingStops: number;
  worstSlaCountdown: number; // minutes
  delayMinutes: number;
  lastActivity: string;
  depotId?: string;
  riskContext?: string;
}

interface RoutesListScreenProps {
  onRouteClick: (routeId: string) => void;
}

export function RoutesListScreen({ onRouteClick }: RoutesListScreenProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDepot, setSelectedDepot] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [sortBy, setSortBy] = useState<'sla' | 'delay'>('sla');
  const { snapshot, error, refresh } = useOpsSnapshot();

  const routes: Route[] = (snapshot?.routes ?? []).map((r) => ({
    id: r.id,
    routeId: r.code,
    driverName: r.driver?.display_name ?? 'Unassigned',
    healthStatus: r.health,
    remainingStops: r.remainingStops,
    // routes without risky stops sort last
    worstSlaCountdown: r.worstSlaCountdown ?? 999,
    delayMinutes: r.delay_minutes,
    lastActivity: agoLabel(r.last_activity_at),
    depotId: r.depot_id ?? '',
    ...(r.risk_context ? { riskContext: r.risk_context } : {}),
  }));

  // Filter and sort routes
  const filteredRoutes = routes
    .filter(route => {
      // Search filter
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        if (!route.routeId.toLowerCase().includes(query) && 
            !route.driverName.toLowerCase().includes(query)) {
          return false;
        }
      }
      
      // Status filter
      if (selectedStatus !== 'all' && route.healthStatus !== selectedStatus) {
        return false;
      }

      if (selectedDepot !== 'all' && route.depotId !== selectedDepot) {
        return false;
      }
      
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'sla') {
        return a.worstSlaCountdown - b.worstSlaCountdown;
      } else {
        return b.delayMinutes - a.delayMinutes;
      }
    });

  const handleRouteClick = (route: Route) => {
    onRouteClick(route.id);
  };

  const formatTimeAgo = (date: Date) => {
    const seconds = Math.floor((new Date().getTime() - date.getTime()) / 1000);
    if (seconds < 60) return 'Just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes === 1) return '1 min ago';
    return `${minutes} min ago`;
  };

  const statusCounts = {
    total: routes.length,
    onTrack: routes.filter(r => r.healthStatus === 'On Track').length,
    atRisk: routes.filter(r => r.healthStatus === 'At Risk').length,
    breached: routes.filter(r => r.healthStatus === 'Breached').length
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200">
        <div className="px-4 sm:px-6 py-4">
          {/* Top Row */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-3">
            <div>
              <h1 className="text-slate-900 mb-1">Routes</h1>
              <p className="text-slate-600 text-sm">
                Monitor and manage all active delivery routes
              </p>
            </div>

            {/* Data Freshness */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 text-green-600">
                <div className="w-2 h-2 bg-green-600 rounded-full animate-pulse" />
                <span className="text-sm">Live data</span>
              </div>
              <span className="text-slate-400">·</span>
              <span className="text-slate-600 text-sm">Updated {snapshot ? formatTimeAgo(new Date(snapshot.loadedAt)) : '...'}</span>
              <button
                onClick={() => void refresh()}
                className="ml-2 p-1.5 hover:bg-slate-100 rounded-md transition-colors"
                title="Refresh data"
              >
                <RefreshCw className="w-4 h-4 text-slate-600" />
              </button>
            </div>
          </div>

          {/* Context Row */}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-600">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4" />
              <span>{todayLabel()}</span>
            </div>
            <div className="flex items-center gap-2 bg-slate-100 px-3 py-1 rounded-md">
              <TrendingUp className="w-4 h-4 text-blue-600" />
              <span>{shiftLabel(snapshot)}</span>
            </div>
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4" />
              <select
                value={selectedDepot}
                onChange={(e) => setSelectedDepot(e.target.value)}
                className="bg-transparent border border-slate-200 rounded px-2 py-0.5"
                aria-label="Depot"
              >
                <option value="all">All depots</option>
                {(snapshot?.depots ?? []).map((d) => (
                  <option key={d.id} value={d.id}>{d.name}{d.region ? ` · ${d.region}` : ''}</option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="px-4 sm:px-6 py-6">
        <div className="max-w-[1600px] mx-auto">
          {error && <p role="alert" className="mb-4 text-sm text-red-600">{error}</p>}
          {/* Status Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-slate-600 text-sm mb-1">Total Routes</div>
              <div className="text-slate-900 text-2xl">{statusCounts.total}</div>
            </div>
            <div className="bg-green-50 border border-green-200 rounded-lg p-4">
              <div className="text-green-700 text-sm mb-1">On Track</div>
              <div className="text-green-900 text-2xl">{statusCounts.onTrack}</div>
            </div>
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
              <div className="text-amber-700 text-sm mb-1">At Risk</div>
              <div className="text-amber-900 text-2xl">{statusCounts.atRisk}</div>
            </div>
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <div className="text-red-700 text-sm mb-1">Breached</div>
              <div className="text-red-900 text-2xl">{statusCounts.breached}</div>
            </div>
          </div>

          {/* Filters and Search */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm mb-6 p-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
              {/* Search */}
              <div className="flex-1 relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search by route ID or driver name..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                />
              </div>

              {/* Status Filter */}
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-slate-600" />
                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500 bg-white"
                >
                  <option value="all">All Statuses</option>
                  <option value="On Track">On Track</option>
                  <option value="At Risk">At Risk</option>
                  <option value="Breached">Breached</option>
                </select>
              </div>

              {/* Sort */}
              <div className="flex items-center gap-2">
                <ArrowUpDown className="w-4 h-4 text-slate-600" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'sla' | 'delay')}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500 bg-white"
                >
                  <option value="sla">Sort by SLA Urgency</option>
                  <option value="delay">Sort by Delay</option>
                </select>
              </div>
            </div>
          </div>

          {/* Routes Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <th className="px-6 py-3 text-left text-xs text-slate-600 uppercase tracking-wider">
                      Route ID
                    </th>
                    <th className="px-6 py-3 text-left text-xs text-slate-600 uppercase tracking-wider">
                      Driver
                    </th>
                    <th className="px-6 py-3 text-left text-xs text-slate-600 uppercase tracking-wider">
                      Health Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs text-slate-600 uppercase tracking-wider">
                      Remaining Stops
                    </th>
                    <th className="px-6 py-3 text-left text-xs text-slate-600 uppercase tracking-wider">
                      Worst SLA
                    </th>
                    <th className="px-6 py-3 text-left text-xs text-slate-600 uppercase tracking-wider">
                      Delay
                    </th>
                    <th className="px-6 py-3 text-left text-xs text-slate-600 uppercase tracking-wider">
                      Last Activity
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredRoutes.map((route) => (
                    <RouteTableRow
                      key={route.id}
                      route={route}
                      onClick={() => handleRouteClick(route)}
                    />
                  ))}
                </tbody>
              </table>
            </div>

            {filteredRoutes.length === 0 && (
              <div className="px-6 py-12 text-center">
                <Search className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                <p className="text-slate-600">No routes match your search or filters</p>
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedStatus('all');
                  }}
                  className="mt-4 text-blue-600 hover:text-blue-700 text-sm"
                >
                  Clear filters
                </button>
              </div>
            )}
          </div>

          {/* Results Summary */}
          {filteredRoutes.length > 0 && (
            <div className="mt-4 text-center text-sm text-slate-600">
              Showing {filteredRoutes.length} of {routes.length} routes
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
