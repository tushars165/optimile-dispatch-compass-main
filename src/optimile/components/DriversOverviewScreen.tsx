// @ts-nocheck -- imported prototype code; strict-mode fixes pending
import { useState } from 'react';
import { 
  Clock, 
  RefreshCw,
  Search,
  Filter,
  ArrowUpDown,
  ChevronDown,
  MapPin,
  Radio
} from 'lucide-react';
import { DriverTableRow, Driver } from './DriverTableRow';
import { useOpsSnapshot } from '../api/useOpsSnapshot';
import { agoLabel, shiftLabel, todayLabel } from '../api/operations';

interface DriversOverviewScreenProps {
  onDriverClick: (driverId: string) => void;
}

export function DriversOverviewScreen({ onDriverClick }: DriversOverviewScreenProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDepot, setSelectedDepot] = useState('all');
  const [selectedState, setSelectedState] = useState('all');
  const [selectedCapacity, setSelectedCapacity] = useState('all');
  const [selectedFeasibility, setSelectedFeasibility] = useState('all');
  const [sortBy, setSortBy] = useState<'shift' | 'capacity' | 'risk'>('shift');

  const { snapshot, error, refresh } = useOpsSnapshot();
  const drivers: Driver[] = (snapshot?.drivers ?? []).map((d) => ({
    id: d.id,
    driverId: d.code,
    driverName: d.display_name,
    executionState: d.execution_state,
    assignedRoute: d.route?.code ?? null,
    remainingStops: d.remainingStops,
    remainingShiftMinutes: Math.max(d.shiftRemainingMinutes ?? 0, 0),
    capacityStatus: d.capacityStatus,
    executionRisk: d.executionRisk,
    lastSignalTime: agoLabel(d.last_signal_at),
    lastSignalStatus: d.signalActive ? 'active' : 'inactive',
    feasibility: d.feasibility,
    depot: d.depot?.name ?? 'Unassigned'
  }));

  // Filter and sort drivers
  const filteredDrivers = drivers
    .filter(driver => {
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        if (!driver.driverName.toLowerCase().includes(query) && 
            !driver.driverId.toLowerCase().includes(query)) {
          return false;
        }
      }
      if (selectedDepot !== 'all' && driver.depot !== selectedDepot) return false;
      if (selectedState !== 'all' && driver.executionState !== selectedState) return false;
      if (selectedCapacity !== 'all' && driver.capacityStatus !== selectedCapacity) return false;
      if (selectedFeasibility !== 'all') {
        if (selectedFeasibility === 'usable' && !driver.feasibility.canReassign && !driver.feasibility.canRescue) {
          return false;
        }
        if (selectedFeasibility === 'constrained' && (driver.feasibility.canReassign || driver.feasibility.canRescue)) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => {
      switch (sortBy) {
        case 'shift':
          return b.remainingShiftMinutes - a.remainingShiftMinutes;
        case 'capacity':
          return a.capacityStatus.localeCompare(b.capacityStatus);
        case 'risk':
          const riskOrder: Record<string, number> = { Critical: 0, High: 1, Medium: 2 };
          return (riskOrder[a.executionRisk ?? ''] ?? 3) - (riskOrder[b.executionRisk ?? ''] ?? 3);
        default:
          return 0;
      }
    });

  const stats = {
    total: drivers.length,
    available: drivers.filter(d => d.executionState === 'Available').length,
    enRoute: drivers.filter(d => d.executionState === 'En Route').length,
    atStop: drivers.filter(d => d.executionState === 'At Stop').length,
    offline: drivers.filter(d => d.executionState === 'Offline').length
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="px-4 sm:px-6 py-4">
          {/* Top Row */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
            <div>
              <h1 className="text-slate-900 mb-1">Drivers</h1>
              <p className="text-slate-600 text-sm">
                Real-time driver availability and capacity overview
              </p>
            </div>

            {/* Live Indicator */}
            <div className="flex items-center gap-2 px-3 py-2 bg-green-50 border border-green-200 rounded-lg self-start">
              <div className="relative">
                <Radio className="w-4 h-4 text-green-600" />
                <div className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-green-500 rounded-full animate-pulse" />
              </div>
              <div className="text-sm">
                <span className="text-green-700">Live</span>
                <span className="text-green-600 mx-1">·</span>
                <span className="text-green-600">Updated moments ago</span>
              </div>
            </div>
          </div>

          {/* Context Indicators */}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm mb-4">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-slate-600" />
              <span className="text-slate-600">{todayLabel()}</span>
            </div>
            <div className="flex items-center gap-2 bg-slate-100 px-3 py-1 rounded-md">
              <Clock className="w-4 h-4 text-blue-600" />
              <span className="text-slate-700">{shiftLabel(snapshot)}</span>
            </div>
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-slate-600" />
              <select
                value={selectedDepot}
                onChange={(e) => setSelectedDepot(e.target.value)}
                className="bg-transparent text-slate-700 border-none outline-none cursor-pointer"
              >
                <option value="all">All Depots</option>
                {(snapshot?.depots ?? []).map((d) => (
                  <option key={d.id} value={d.name}>{d.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Stats Summary */}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            <div className="flex items-center gap-2">
              <span className="text-slate-600">Total Drivers:</span>
              <span className="text-slate-900">{stats.total}</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 bg-green-500 rounded-full" />
              <span className="text-slate-600">{stats.available} Available</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 bg-blue-500 rounded-full" />
              <span className="text-slate-600">{stats.enRoute} En Route</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 bg-purple-500 rounded-full" />
              <span className="text-slate-600">{stats.atStop} At Stop</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 bg-slate-400 rounded-full" />
              <span className="text-slate-600">{stats.offline} Offline</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="px-4 sm:px-6 py-6">
        <div className="max-w-[1800px] mx-auto">
          {/* Filters & Controls */}
          <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 mb-6">
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 sm:gap-4">
              {/* Search */}
              <div className="flex-1 min-w-[200px] max-w-md">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search by driver name or ID..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Execution State Filter */}
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-slate-600" />
                <select
                  value={selectedState}
                  onChange={(e) => setSelectedState(e.target.value)}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="all">All States</option>
                  <option value="Available">Available</option>
                  <option value="Assigned">Assigned</option>
                  <option value="En Route">En Route</option>
                  <option value="At Stop">At Stop</option>
                  <option value="Offline">Offline</option>
                </select>
              </div>

              {/* Capacity Filter */}
              <select
                value={selectedCapacity}
                onChange={(e) => setSelectedCapacity(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">All Capacity</option>
                <option value="Available">Available</option>
                <option value="Near Limit">Near Limit</option>
                <option value="Exceeded">Exceeded</option>
              </select>

              {/* Feasibility Filter */}
              <select
                value={selectedFeasibility}
                onChange={(e) => setSelectedFeasibility(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">All Feasibility</option>
                <option value="usable">Usable</option>
                <option value="constrained">Constrained</option>
              </select>

              {/* Sort */}
              <div className="flex items-center gap-2 ml-auto">
                <ArrowUpDown className="w-4 h-4 text-slate-600" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="shift">Sort by Shift Time</option>
                  <option value="capacity">Sort by Capacity</option>
                  <option value="risk">Sort by Risk</option>
                </select>
              </div>
            </div>
          </div>

          {/* Drivers Table */}
          <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs text-slate-600 uppercase tracking-wider">
                      Driver
                    </th>
                    <th className="px-4 py-3 text-left text-xs text-slate-600 uppercase tracking-wider">
                      Execution State
                    </th>
                    <th className="px-4 py-3 text-left text-xs text-slate-600 uppercase tracking-wider">
                      Assigned Route
                    </th>
                    <th className="px-4 py-3 text-left text-xs text-slate-600 uppercase tracking-wider">
                      Remaining Stops
                    </th>
                    <th className="px-4 py-3 text-left text-xs text-slate-600 uppercase tracking-wider">
                      Shift Time
                    </th>
                    <th className="px-4 py-3 text-left text-xs text-slate-600 uppercase tracking-wider">
                      Capacity
                    </th>
                    <th className="px-4 py-3 text-left text-xs text-slate-600 uppercase tracking-wider">
                      Risk
                    </th>
                    <th className="px-4 py-3 text-left text-xs text-slate-600 uppercase tracking-wider">
                      Feasibility
                    </th>
                    <th className="px-4 py-3 text-left text-xs text-slate-600 uppercase tracking-wider">
                      Last Signal
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredDrivers.map((driver) => (
                    <DriverTableRow
                      key={driver.id}
                      driver={driver}
                      onClick={() => onDriverClick(driver.id)}
                    />
                  ))}
                </tbody>
              </table>

              {filteredDrivers.length === 0 && (
                <div className="py-12 text-center text-slate-600">
                  <p>No drivers found matching your filters</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
