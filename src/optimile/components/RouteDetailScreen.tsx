// @ts-nocheck -- imported prototype code; strict-mode fixes pending
import { useState } from 'react';
import { 
  ArrowLeft,
  Clock,
  User,
  Truck,
  MapPin,
  TrendingUp,
  AlertTriangle,
  Map,
  Wrench,
  Radio,
  Battery,
  Package
} from 'lucide-react';
import { ExecutionTimeline } from './ExecutionTimeline';
import { StopsExecutionList } from './StopsExecutionList';
import { DriverContextPanel } from './DriverContextPanel';
import { useOpsSnapshot } from '../api/useOpsSnapshot';
import { agoLabel, clockTime, todayLabel } from '../api/operations';

interface RouteDetailScreenProps {
  routeId: string;
  onBack: () => void;
  onOpenMap?: () => void;
  onOpenRecovery?: (routeId: string) => void;
}

export function RouteDetailScreen({ routeId, onBack, onOpenMap, onOpenRecovery }: RouteDetailScreenProps) {
  const { snapshot, error } = useOpsSnapshot();
  const route = snapshot?.routes.find((r) => r.id === routeId);
  const driver = snapshot?.drivers.find((d) => d.id === route?.driver_id);

  if (!route) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <p className={error ? 'text-red-600' : 'text-slate-600'}>{error ?? (snapshot ? 'Route not found' : 'Loading route...')}</p>
          <button onClick={onBack} className="mt-3 text-blue-600 underline">Back to routes</button>
        </div>
      </div>
    );
  }

  const routeData = {
    routeId: route.code,
    driverName: route.driver?.display_name ?? 'Unassigned',
    driverStatus: (!driver?.signalActive ? 'Offline' : route.delay_minutes > 10 ? 'Delayed' : 'On Route') as 'On Route' | 'Delayed' | 'Offline',
    vehicleId: route.vehicle?.code ?? '—',
    healthStatus: route.health,
    shiftStart: clockTime(route.driver?.shift_start),
    shiftEnd: clockTime(route.driver?.shift_end),
    currentTime: clockTime(new Date().toISOString()),
    shiftTimeRemaining: Math.max(route.shiftRemainingMinutes ?? 0, 0), // minutes
    delayMinutes: route.delay_minutes,
    bufferMinutes: -route.delay_minutes, // negative means delay
    lastLocation: route.driver?.last_location ?? 'Unknown',
    lastLocationTime: agoLabel(route.driver?.last_signal_at),
    remainingCapacity: `${Math.max((route.driver?.package_capacity ?? 0) - route.remainingPackages, 0)} packages`,
    totalStops: route.totalStops,
    completedStops: route.completedStops,
    pendingStops: route.remainingStops,
    failedStops: route.failedStops
  };
  const capacityUsedPercent = route.driver?.package_capacity
    ? (route.remainingPackages / route.driver.package_capacity) * 100
    : 0;

  const handleOpenMap = () => {
    if (onOpenMap) {
      onOpenMap();
    }
  };

  const handleOpenRecovery = () => {
    onOpenRecovery?.(route.id);
  };

  const getHealthStatusBadge = () => {
    switch (routeData.healthStatus) {
      case 'On Track':
        return (
          <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-green-100 text-green-700 border border-green-200">
            <div className="w-2.5 h-2.5 bg-green-500 rounded-full" />
            <span>On Track</span>
          </span>
        );
      case 'At Risk':
        return (
          <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-100 text-amber-700 border border-amber-200">
            <AlertTriangle className="w-4 h-4" />
            <span>At Risk</span>
          </span>
        );
      case 'Breached':
        return (
          <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-100 text-red-700 border border-red-200">
            <AlertTriangle className="w-4 h-4" />
            <span>Breached</span>
          </span>
        );
    }
  };

  const formatTimeRemaining = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hours}h ${mins}m`;
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="px-4 sm:px-6 py-4">
          {/* Top Row */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
            <div className="flex items-center gap-4">
              <button
                onClick={onBack}
                className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <ArrowLeft className="w-5 h-5 text-slate-600" />
              </button>
              <div>
                <div className="flex items-center gap-3 mb-1">
                  <h1 className="text-slate-900">{routeData.routeId}</h1>
                  <span className="px-2 py-1 bg-blue-100 text-blue-700 text-xs rounded border border-blue-200">
                    EXECUTION VIEW
                  </span>
                </div>
                <p className="text-slate-600 text-sm">
                  Complete route execution and performance detail
                </p>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-3">
              <button
                onClick={handleOpenMap}
                className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                <Map className="w-4 h-4 text-slate-700" />
                <span className="text-slate-700 text-sm">Route Map</span>
              </button>
              <button
                onClick={handleOpenRecovery}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-sm"
              >
                <Wrench className="w-4 h-4" />
                <span className="text-sm">Recovery Options</span>
              </button>
            </div>
          </div>

          {/* Context Indicators */}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-slate-600" />
              <span className="text-slate-600">{todayLabel()}</span>
            </div>
            <div className="flex items-center gap-2 bg-slate-100 px-3 py-1 rounded-md">
              <TrendingUp className="w-4 h-4 text-blue-600" />
              <span className="text-slate-700">Shift ({routeData.shiftStart} - {routeData.shiftEnd})</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-slate-600">Current Time:</span>
              <span className="text-slate-900">{routeData.currentTime}</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="px-4 sm:px-6 py-6">
        <div className="max-w-[1600px] mx-auto">
          {/* Route Summary Panel */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm mb-6 p-6">
            <h2 className="text-slate-900 mb-4">Route Summary</h2>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-6">
              {/* Driver */}
              <div>
                <div className="flex items-center gap-2 text-slate-600 text-sm mb-2">
                  <User className="w-4 h-4" />
                  <span>Assigned Driver</span>
                </div>
                <div className="text-slate-900">{routeData.driverName}</div>
              </div>

              {/* Vehicle */}
              <div>
                <div className="flex items-center gap-2 text-slate-600 text-sm mb-2">
                  <Truck className="w-4 h-4" />
                  <span>Vehicle</span>
                </div>
                <div className="text-slate-900">{routeData.vehicleId}</div>
              </div>

              {/* Health Status */}
              <div>
                <div className="text-slate-600 text-sm mb-2">Health Status</div>
                <div>{getHealthStatusBadge()}</div>
              </div>

              {/* Shift Time Remaining */}
              <div>
                <div className="flex items-center gap-2 text-slate-600 text-sm mb-2">
                  <Clock className="w-4 h-4" />
                  <span>Shift Time Remaining</span>
                </div>
                <div className="text-slate-900">{formatTimeRemaining(routeData.shiftTimeRemaining)}</div>
              </div>

              {/* Delay/Buffer Status */}
              <div>
                <div className="text-slate-600 text-sm mb-2">Current Status</div>
                {routeData.bufferMinutes < 0 ? (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-red-50 border border-red-200 rounded-lg">
                    <AlertTriangle className="w-4 h-4 text-red-600" />
                    <span className="text-red-700">{Math.abs(routeData.bufferMinutes)} min delay</span>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-green-50 border border-green-200 rounded-lg">
                    <div className="w-2 h-2 bg-green-500 rounded-full" />
                    <span className="text-green-700">{routeData.bufferMinutes} min buffer</span>
                  </div>
                )}
              </div>

              {/* Progress */}
              <div>
                <div className="flex items-center gap-2 text-slate-600 text-sm mb-2">
                  <Package className="w-4 h-4" />
                  <span>Stops Progress</span>
                </div>
                <div className="text-slate-900">
                  {routeData.completedStops} / {routeData.totalStops} completed
                </div>
              </div>
            </div>
          </div>

          {/* Two Column Layout */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            {/* Left Column: Timeline and Stops */}
            <div className="xl:col-span-2 space-y-6">
              {/* Execution Timeline */}
              <ExecutionTimeline 
                completedStops={routeData.completedStops}
                totalStops={routeData.totalStops}
                delayMinutes={routeData.delayMinutes}
                stops={route.stops}
              />

              {/* Stops Execution List */}
              <StopsExecutionList routeId={route.id} stops={route.stops} />
            </div>

            {/* Right Column: Driver Context */}
            <div className="xl:col-span-1">
              <DriverContextPanel
                driverName={routeData.driverName}
                driverStatus={routeData.driverStatus}
                lastLocation={routeData.lastLocation}
                lastLocationTime={routeData.lastLocationTime}
                remainingCapacity={routeData.remainingCapacity}
                shiftTimeRemaining={routeData.shiftTimeRemaining}
                capacityUsedPercent={capacityUsedPercent}
                completedStops={routeData.completedStops}
                totalStops={routeData.totalStops}
                failedStops={routeData.failedStops}
                signalAgeLabel={routeData.lastLocationTime}
                signalActive={driver?.signalActive ?? false}
              />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
