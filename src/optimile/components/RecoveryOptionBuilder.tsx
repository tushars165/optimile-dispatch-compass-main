import {
  ArrowLeft,
  Plus,
  Trash2,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Clock,
  Route,
  Package,
  User,
  Navigation,
  RefreshCw,
  Eye,
  Info,
  ArrowRight,
  Users,
  Truck,
  RotateCcw,
  MapPin,
  Calendar,
  Shield,
  Zap,
  Activity,
  List,
  FileEdit,
  Save
} from 'lucide-react';
import { useState } from 'react';

import { useRecovery } from '../api/useRecovery';
import { addRecoveryAction, clockTime, recoveryRef, removeRecoveryAction } from '../api/operations';

interface RecoveryOptionBuilderProps {
  recoveryId: string;
  onBack: () => void;
  onProceedToImpactReview: () => void;
}

type ActionType = 'reassign' | 'rescue' | 'transfer' | 'resequence';
type ValidationStatus = 'valid' | 'warning' | 'invalid';

interface RecoveryAction {
  id: string;
  type: ActionType;
  sourceEntity: {
    type: 'route' | 'driver' | 'delivery';
    id: string;
    label: string;
  };
  targetEntity: {
    type: 'route' | 'driver' | 'delivery';
    id: string;
    label: string;
  };
  scope: string;
  validations: {
    capacity: { status: ValidationStatus; message: string };
    shift: { status: ValidationStatus; message: string };
    zone: { status: ValidationStatus; message: string };
    sla: { status: ValidationStatus; message: string };
  };
  createdAt: string;
}

export function RecoveryOptionBuilder({
  recoveryId,
  onBack,
  onProceedToImpactReview
}: RecoveryOptionBuilderProps) {
  const [showActionBuilder, setShowActionBuilder] = useState(false);
  const [selectedActionType, setSelectedActionType] = useState<ActionType | null>(null);
  const [targetDriverId, setTargetDriverId] = useState('');
  const [selectedDeliveries, setSelectedDeliveries] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const { bundle, snapshot, error, refresh } = useRecovery(recoveryId);

  if (!bundle || !snapshot) {
    return (
      <div className="min-h-full flex items-center justify-center p-8">
        <p className={error ? 'text-red-600' : 'text-slate-600'}>{error ?? 'Loading recovery...'}</p>
      </div>
    );
  }

  const rec = bundle.recovery;
  const editable = rec.status === 'draft' || rec.status === 'rejected';
  const route = snapshot.routes.find((r) => r.id === rec.route_id);
  const sourceDriver = snapshot.drivers.find((d) => d.id === route?.driver_id);
  const driverName = (id: string | null) => snapshot.drivers.find((d) => d.id === id)?.display_name ?? '—';
  const deliveryCode = (id: string) => snapshot.deliveries.find((d) => d.id === id)?.code ?? 'delivery';
  const emptyValidation = { status: 'valid' as ValidationStatus, message: 'Not applicable' };

  const draftActions: RecoveryAction[] = bundle.actions.map((a) => ({
    id: a.id,
    type: a.action_type,
    sourceEntity: { type: 'driver', id: a.source_driver_id ?? '', label: driverName(a.source_driver_id) },
    targetEntity: { type: 'driver', id: a.target_driver_id ?? '', label: a.target_driver_id ? driverName(a.target_driver_id) : 'Same route' },
    scope: a.delivery_ids.length
      ? `${a.delivery_ids.length} deliver${a.delivery_ids.length === 1 ? 'y' : 'ies'} (${a.delivery_ids.map(deliveryCode).join(', ')})`
      : (a.note ?? 'Route-level change'),
    validations: {
      capacity: a.validations.capacity ?? emptyValidation,
      shift: a.validations.shift ?? emptyValidation,
      zone: a.validations.zone ?? emptyValidation,
      sla: a.validations.sla ?? emptyValidation
    },
    createdAt: clockTime(a.created_at)
  }));

  const draftMetadata = {
    version: `Draft v${rec.version}`,
    lastUpdated: clockTime(rec.updated_at),
    createdBy: 'Dispatch Manager',
    recoveryId: recoveryRef(rec)
  };

  const routeContext = {
    id: route?.code ?? '—',
    status: route?.health === 'On Track' ? 'on track' : 'delayed',
    driver: sourceDriver?.display_name ?? 'Unassigned',
    totalStops: route?.totalStops ?? 0,
    completedStops: route?.completedStops ?? 0,
    remainingStops: route?.remainingStops ?? 0,
    delayMinutes: route?.delay_minutes ?? 0,
    stopsAtRisk: route?.stopsAtRisk ?? 0,
    currentLocation: sourceDriver?.last_location ?? 'Unknown'
  };

  const shiftLeft = Math.max(sourceDriver?.shiftRemainingMinutes ?? 0, 0);
  const driverContext = {
    id: sourceDriver?.code ?? '—',
    name: sourceDriver?.display_name ?? 'Unassigned',
    status: sourceDriver?.signalActive ? 'active' : 'offline',
    currentRoute: route?.code ?? '—',
    remainingCapacity: `${Math.max((sourceDriver?.package_capacity ?? 0) - (sourceDriver?.loadPackages ?? 0), 0)} packages`,
    shiftEnd: clockTime(sourceDriver?.shift_end),
    hoursRemaining: `${Math.floor(shiftLeft / 60)}h ${shiftLeft % 60}m`,
    zone: sourceDriver?.zone ?? '—',
    utilizationPercent: sourceDriver?.package_capacity ? Math.round((sourceDriver.loadPackages / sourceDriver.package_capacity) * 100) : 0
  };

  const openDeliveries = snapshot.deliveries
    .filter((d) => d.route.id === route?.id && !d.stop.done)
    .sort((x, y) => (x.stop.timeToBreach ?? 0) - (y.stop.timeToBreach ?? 0));
  const toContext = (d: (typeof openDeliveries)[number]) => ({
    id: d.id,
    code: d.code,
    customer: d.stop.customer_name,
    slaWindow: `${clockTime(d.stop.sla_start)} - ${clockTime(d.stop.sla_end)}`,
    timeToBreachMin: d.stop.timeToBreach ?? 0,
    priority: d.priority
  });
  const deliveryContext = {
    critical: openDeliveries.filter((d) => d.stop.atRisk || d.stop.breached || d.priority !== 'standard').map(toContext),
    standard: openDeliveries.filter((d) => !(d.stop.atRisk || d.stop.breached || d.priority !== 'standard')).map(toContext)
  };

  const availableDrivers = snapshot.drivers
    .filter((d) => d.id !== sourceDriver?.id)
    .sort((x, y) => Number(y.feasibility.canReassign) - Number(x.feasibility.canReassign) || (y.package_capacity - y.loadPackages) - (x.package_capacity - x.loadPackages))
    .map((d) => ({
      id: d.id,
      name: d.display_name,
      zone: d.zone ?? '—',
      capacity: `${Math.max(d.package_capacity - d.loadPackages, 0)} packages free`,
      distance: d.feasibility.canReassign ? 'eligible' : `not eligible: ${d.feasibility.reasons.reassign}`,
      eta: `${Math.max(d.shiftRemainingMinutes ?? 0, 0)} min shift left`
    }));

  const getActionTypeLabel = (type: ActionType) => {
    switch (type) {
      case 'reassign': return 'Reassign Delivery';
      case 'rescue': return 'Trigger Rescue Support';
      case 'transfer': return 'Transfer Load';
      case 'resequence': return 'Adjust Stop Sequence';
    }
  };

  const getActionTypeIcon = (type: ActionType) => {
    switch (type) {
      case 'reassign': return <ArrowRight className="w-4 h-4" />;
      case 'rescue': return <Truck className="w-4 h-4" />;
      case 'transfer': return <RefreshCw className="w-4 h-4" />;
      case 'resequence': return <List className="w-4 h-4" />;
    }
  };

  const getValidationIcon = (status: ValidationStatus) => {
    switch (status) {
      case 'valid': return <CheckCircle className="w-4 h-4 text-green-600" />;
      case 'warning': return <AlertTriangle className="w-4 h-4 text-amber-600" />;
      case 'invalid': return <XCircle className="w-4 h-4 text-red-600" />;
    }
  };

  const getValidationColor = (status: ValidationStatus) => {
    switch (status) {
      case 'valid': return 'bg-green-50 border-green-300 text-green-700';
      case 'warning': return 'bg-amber-50 border-amber-300 text-amber-700';
      case 'invalid': return 'bg-red-50 border-red-300 text-red-700';
    }
  };

  const handleAddAction = () => {
    setShowActionBuilder(true);
  };

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setActionError(null);
    try {
      await work();
      await refresh();
      return true;
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Action failed');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveAction = (actionId: string) => {
    void run(() => removeRecoveryAction(actionId));
  };

  const handleResetDraft = () => {
    if (confirm('Reset draft? All drafted actions will be cleared.')) {
      void run(async () => {
        for (const a of bundle.actions) await removeRecoveryAction(a.id);
      });
    }
  };

  const toggleDelivery = (id: string) =>
    setSelectedDeliveries((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const handleAddToDraft = async () => {
    if (!selectedActionType) return;
    const ok = await run(() =>
      addRecoveryAction({
        recoveryId,
        type: selectedActionType,
        sourceDriverId: sourceDriver?.id ?? null,
        targetDriverId: selectedActionType === 'resequence' ? null : targetDriverId || null,
        deliveryIds: selectedDeliveries,
        note
      })
    );
    if (ok) {
      setShowActionBuilder(false);
      setSelectedActionType(null);
      setTargetDriverId('');
      setSelectedDeliveries([]);
      setNote('');
    }
  };

  const canProceed = draftActions.length > 0 && draftActions.every(action => 
    action.validations.capacity.status !== 'invalid' &&
    action.validations.shift.status !== 'invalid' &&
    action.validations.zone.status !== 'invalid' &&
    action.validations.sla.status !== 'invalid'
  );

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Draft Status Banner */}
      <header className="bg-gradient-to-r from-slate-700 to-slate-800 border-b-4 border-slate-900 sticky top-0 z-10">
        <div className="px-4 sm:px-6 py-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-3">
            <div className="flex items-center gap-4">
              <button
                onClick={onBack}
                className="p-2 bg-white/20 hover:bg-white/30 rounded-lg transition-colors"
              >
                <ArrowLeft className="w-5 h-5 text-white" />
              </button>
              <div>
                <div className="flex items-center gap-3 mb-1">
                  <h1 className="text-white">Recovery Option Builder</h1>
                  <span className="px-3 py-1 bg-amber-500/20 backdrop-blur text-amber-300 text-xs rounded-lg border-2 border-amber-400 uppercase font-medium flex items-center gap-2">
                    <FileEdit className="w-3 h-3" />
                    Draft Mode – No Execution
                  </span>
                </div>
                <p className="text-slate-300 text-sm">
                  Construct and adjust recovery actions safely before review
                </p>
              </div>
            </div>

            {/* Draft Metadata */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="px-3 py-2 bg-white/10 backdrop-blur rounded-lg border border-white/20">
                <div className="text-xs text-slate-300 mb-1">Recovery ID</div>
                <div className="text-white font-mono text-sm">{draftMetadata.recoveryId}</div>
              </div>
              <div className="px-3 py-2 bg-white/10 backdrop-blur rounded-lg border border-white/20">
                <div className="text-xs text-slate-300 mb-1">Draft Version</div>
                <div className="text-white text-sm">{draftMetadata.version}</div>
              </div>
              <div className="px-3 py-2 bg-white/10 backdrop-blur rounded-lg border border-white/20">
                <div className="text-xs text-slate-300 mb-1">Last Updated</div>
                <div className="flex items-center gap-1 text-white text-sm">
                  <Clock className="w-3 h-3" />
                  {draftMetadata.lastUpdated}
                </div>
              </div>
            </div>
          </div>

          {/* Action Summary */}
          <div className="bg-white/10 backdrop-blur border border-white/20 rounded-lg p-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2">
                  <List className="w-4 h-4 text-slate-300" />
                  <span className="text-slate-300 text-sm">Drafted Actions:</span>
                  <span className="text-white font-medium">{draftActions.length}</span>
                </div>
                {draftActions.length > 0 && (
                  <>
                    <div className="h-4 w-px bg-white/20" />
                    <div className="flex items-center gap-2">
                      <Activity className="w-4 h-4 text-green-400" />
                      <span className="text-green-300 text-sm">
                        {draftActions.filter(a => Object.values(a.validations).every(v => v.status === 'valid')).length} fully valid
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-400" />
                      <span className="text-amber-300 text-sm">
                        {draftActions.filter(a => Object.values(a.validations).some(v => v.status === 'warning')).length} with warnings
                      </span>
                    </div>
                  </>
                )}
              </div>
              <button
                onClick={handleAddAction}
                disabled={!editable || busy}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors text-sm"
              >
                <Plus className="w-4 h-4" />
                Add Recovery Action
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="px-4 sm:px-6 py-6">
        <div className="max-w-[1800px] mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left Column - Recovery Actions Panel */}
            <div className="lg:col-span-2 space-y-6">
              {/* Action Builder (when adding new action) */}
              {showActionBuilder && (
                <div className="bg-blue-50 border-2 border-blue-400 rounded-lg p-6 shadow-lg">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-slate-900">Add New Recovery Action</h2>
                    <button
                      onClick={() => setShowActionBuilder(false)}
                      className="p-2 hover:bg-blue-100 rounded-lg transition-colors"
                    >
                      <XCircle className="w-5 h-5 text-slate-600" />
                    </button>
                  </div>

                  {/* Action Type Selection */}
                  <div className="mb-6">
                    <label className="text-sm text-slate-700 font-medium mb-3 block">Select Action Type</label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {(['reassign', 'rescue', 'transfer', 'resequence'] as ActionType[]).map((type) => (
                        <button
                          key={type}
                          onClick={() => setSelectedActionType(type)}
                          className={`p-4 rounded-lg border-2 transition-all text-left ${
                            selectedActionType === type
                              ? 'bg-blue-600 border-blue-700 text-white'
                              : 'bg-white border-slate-300 text-slate-700 hover:border-blue-400'
                          }`}
                        >
                          <div className="flex items-center gap-3 mb-2">
                            {getActionTypeIcon(type)}
                            <span className="font-medium">{getActionTypeLabel(type)}</span>
                          </div>
                          <p className="text-xs opacity-80">
                            {type === 'reassign' && 'Move deliveries from one driver to another'}
                            {type === 'rescue' && 'Deploy additional driver for urgent deliveries'}
                            {type === 'transfer' && 'Balance load between two routes'}
                            {type === 'resequence' && 'Optimize stop order within route'}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Reassign Action Builder */}
                  {selectedActionType !== null && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="text-sm text-slate-700 font-medium mb-2 block">Source Driver</label>
                          <div className="p-3 bg-white border-2 border-slate-300 rounded-lg">
                            <div className="text-slate-900 font-medium font-mono">{driverContext.id}</div>
                            <div className="text-xs text-slate-600 mt-1">{driverContext.name} · {routeContext.id}</div>
                          </div>
                        </div>
                        <div>
                          <label className="text-sm text-slate-700 font-medium mb-2 block">Target Driver</label>
                          {selectedActionType === 'resequence' ? (
                            <div className="p-3 bg-white border-2 border-slate-300 rounded-lg text-sm text-slate-600">
                              Stays on the same route
                            </div>
                          ) : (
                            <select
                              value={targetDriverId}
                              onChange={(e) => setTargetDriverId(e.target.value)}
                              className="w-full p-3 bg-white border-2 border-slate-300 rounded-lg text-slate-900"
                            >
                              <option value="">Select driver...</option>
                              {availableDrivers.map(driver => (
                                <option key={driver.id} value={driver.id}>
                                  {driver.name} · {driver.capacity} · {driver.eta} · {driver.distance}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>

                      <div>
                        <label className="text-sm text-slate-700 font-medium mb-2 block">Select Deliveries to Reassign</label>
                        <div className="space-y-2">
                          {deliveryContext.critical.length + deliveryContext.standard.length === 0 && (
                            <p className="text-sm text-slate-600">No open deliveries on this route.</p>
                          )}
                          {[...deliveryContext.critical, ...deliveryContext.standard].map(del => (
                            <label key={del.id} className="flex items-center gap-3 p-3 bg-white border-2 border-purple-300 rounded-lg hover:bg-purple-50 cursor-pointer">
                              <input
                                type="checkbox"
                                className="w-4 h-4"
                                checked={selectedDeliveries.includes(del.id)}
                                onChange={() => toggleDelivery(del.id)}
                              />
                              <div className="flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="text-slate-900 font-medium font-mono text-sm">{del.code}</span>
                                  {del.priority !== 'standard' && (
                                    <span className={`px-2 py-0.5 text-white text-xs rounded ${del.priority === 'vip' ? 'bg-purple-600' : 'bg-amber-600'}`}>
                                      {del.priority === 'vip' ? 'VIP' : 'High'}
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-slate-600 mt-1">{del.customer} · {del.slaWindow}</div>
                              </div>
                              <div className="flex items-center gap-1 text-xs text-red-700">
                                <Clock className="w-3 h-3" />
                                {del.timeToBreachMin}m
                              </div>
                            </label>
                          ))}
                        </div>
                      </div>

                      <label className="block text-sm text-slate-700">
                        Note (optional)
                        <input value={note} onChange={(e) => setNote(e.target.value)} className="mt-1 w-full p-2 bg-white border-2 border-slate-300 rounded-lg" />
                      </label>

                      {actionError && <p role="alert" className="text-sm text-red-600">{actionError}</p>}

                      <div className="flex gap-3 pt-4 border-t border-blue-300">
                        <button
                          onClick={() => void handleAddToDraft()}
                          disabled={busy}
                          className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors disabled:opacity-50"
                        >
                          {busy ? 'Validating...' : 'Add to Draft'}
                        </button>
                        <button
                          onClick={() => setShowActionBuilder(false)}
                          className="px-4 py-2 bg-white border-2 border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Drafted Actions List */}
              <div className="bg-white rounded-lg border-2 border-slate-200 shadow-sm p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-slate-900">Drafted Recovery Actions</h2>
                  {draftActions.length > 0 && (
                    <button
                      onClick={handleResetDraft}
                disabled={!editable || busy}
                      className="flex items-center gap-2 px-3 py-2 text-red-700 hover:bg-red-50 rounded-lg transition-colors text-sm"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Reset Draft
                    </button>
                  )}
                </div>

                {draftActions.length === 0 ? (
                  <div className="text-center py-12">
                    <FileEdit className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                    <p className="text-slate-600 mb-2">No recovery actions drafted yet</p>
                    <p className="text-slate-500 text-sm">Click "Add Recovery Action" to begin drafting your recovery plan</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {draftActions.map((action, index) => (
                      <div key={action.id} className="border-2 border-slate-300 rounded-lg p-5 bg-slate-50">
                        {/* Action Header */}
                        <div className="flex items-start justify-between mb-4">
                          <div className="flex-1">
                            <div className="flex items-center gap-3 mb-2">
                              <div className="flex items-center justify-center w-8 h-8 bg-blue-600 text-white rounded-lg text-sm font-medium">
                                {index + 1}
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  {getActionTypeIcon(action.type)}
                                  <span className="font-medium text-slate-900">{getActionTypeLabel(action.type)}</span>
                                </div>
                                <div className="text-xs text-slate-600 mt-1">Added at {action.createdAt}</div>
                              </div>
                            </div>
                          </div>
                          <button
                            onClick={() => handleRemoveAction(action.id)}
                disabled={!editable || busy}
                            className="p-2 hover:bg-red-50 rounded-lg transition-colors group"
                          >
                            <Trash2 className="w-4 h-4 text-slate-500 group-hover:text-red-600" />
                          </button>
                        </div>

                        {/* Action Details */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4 p-4 bg-white border border-slate-200 rounded-lg">
                          <div>
                            <div className="text-xs text-slate-600 mb-2">Source Entity</div>
                            <div className="flex items-center gap-2">
                              <User className="w-4 h-4 text-slate-600" />
                              <div>
                                <div className="text-sm font-medium text-slate-900 font-mono">{action.sourceEntity.id}</div>
                                <div className="text-xs text-slate-600">{action.sourceEntity.label}</div>
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center justify-center">
                            <ArrowRight className="w-6 h-6 text-blue-600" />
                          </div>
                          <div>
                            <div className="text-xs text-slate-600 mb-2">Target Entity</div>
                            <div className="flex items-center gap-2">
                              <User className="w-4 h-4 text-slate-600" />
                              <div>
                                <div className="text-sm font-medium text-slate-900 font-mono">{action.targetEntity.id}</div>
                                <div className="text-xs text-slate-600">{action.targetEntity.label}</div>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                          <div className="text-xs text-blue-800 font-medium mb-1">Scope of Change</div>
                          <div className="text-sm text-blue-900">{action.scope}</div>
                        </div>

                        {/* Inline Validations */}
                        <div className="space-y-2">
                          <div className="text-xs text-slate-700 font-medium mb-2 flex items-center gap-2">
                            <Shield className="w-4 h-4" />
                            Inline Validations
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {Object.entries(action.validations).map(([key, validation]) => (
                              <div
                                key={key}
                                className={`p-3 rounded-lg border ${getValidationColor(validation.status)}`}
                              >
                                <div className="flex items-start gap-2">
                                  {getValidationIcon(validation.status)}
                                  <div className="flex-1 min-w-0">
                                    <div className="text-xs font-medium capitalize mb-1">{key} Feasibility</div>
                                    <p className="text-xs opacity-90">{validation.message}</p>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right Column - Context Panels */}
            <div className="space-y-6">
              {/* Route Context */}
              <div className="bg-white rounded-lg border-2 border-slate-200 shadow-sm p-5">
                <div className="flex items-center gap-2 mb-4">
                  <Route className="w-5 h-5 text-slate-600" />
                  <h3 className="text-slate-900 font-medium">Route Context</h3>
                </div>

                <div className="space-y-3">
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-slate-900 font-medium font-mono">{routeContext.id}</span>
                      <span className="px-2 py-1 bg-amber-100 text-amber-700 text-xs rounded uppercase">
                        {routeContext.status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600">Driver: {routeContext.driver}</div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div className="p-2 bg-slate-50 rounded">
                      <div className="text-xs text-slate-600 mb-1">Progress</div>
                      <div className="text-slate-900">{routeContext.completedStops}/{routeContext.totalStops}</div>
                    </div>
                    <div className="p-2 bg-slate-50 rounded">
                      <div className="text-xs text-slate-600 mb-1">Remaining</div>
                      <div className="text-slate-900">{routeContext.remainingStops} stops</div>
                    </div>
                    <div className="p-2 bg-amber-50 rounded">
                      <div className="text-xs text-slate-600 mb-1">Delay</div>
                      <div className="text-amber-700 font-medium">+{routeContext.delayMinutes}m</div>
                    </div>
                    <div className="p-2 bg-red-50 rounded">
                      <div className="text-xs text-slate-600 mb-1">At Risk</div>
                      <div className="text-red-700 font-medium">{routeContext.stopsAtRisk} stops</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-xs text-slate-600 pt-2 border-t border-slate-200">
                    <MapPin className="w-3 h-3" />
                    <span>{routeContext.currentLocation}</span>
                  </div>
                </div>
              </div>

              {/* Driver Context */}
              <div className="bg-white rounded-lg border-2 border-slate-200 shadow-sm p-5">
                <div className="flex items-center gap-2 mb-4">
                  <User className="w-5 h-5 text-slate-600" />
                  <h3 className="text-slate-900 font-medium">Driver Context</h3>
                </div>

                <div className="space-y-3">
                  <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                    <div className="text-slate-900 font-medium mb-1">{driverContext.name}</div>
                    <div className="text-xs text-slate-600 font-mono">{driverContext.id}</div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div className="p-2 bg-slate-50 rounded">
                      <div className="text-xs text-slate-600 mb-1">Status</div>
                      <div className="flex items-center gap-1">
                        <div className="w-2 h-2 bg-green-500 rounded-full" />
                        <span className="text-slate-900 capitalize">{driverContext.status}</span>
                      </div>
                    </div>
                    <div className="p-2 bg-slate-50 rounded">
                      <div className="text-xs text-slate-600 mb-1">Utilization</div>
                      <div className="text-slate-900">{driverContext.utilizationPercent}%</div>
                    </div>
                    <div className="p-2 bg-slate-50 rounded">
                      <div className="text-xs text-slate-600 mb-1">Capacity</div>
                      <div className="text-slate-900">{driverContext.remainingCapacity}</div>
                    </div>
                    <div className="p-2 bg-slate-50 rounded">
                      <div className="text-xs text-slate-600 mb-1">Shift Ends</div>
                      <div className="flex items-center gap-1 text-slate-900">
                        <Clock className="w-3 h-3" />
                        <span className="text-xs">{driverContext.shiftEnd}</span>
                      </div>
                    </div>
                  </div>

                  <div className="p-2 bg-slate-50 rounded text-sm">
                    <div className="text-xs text-slate-600 mb-1">Zone Assignment</div>
                    <div className="text-slate-900">{driverContext.zone}</div>
                  </div>
                </div>
              </div>

              {/* Delivery Context */}
              <div className="bg-white rounded-lg border-2 border-slate-200 shadow-sm p-5">
                <div className="flex items-center gap-2 mb-4">
                  <Package className="w-5 h-5 text-slate-600" />
                  <h3 className="text-slate-900 font-medium">Delivery Context</h3>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="text-xs text-slate-700 font-medium mb-2">Critical Deliveries</div>
                    <div className="space-y-2">
                      {deliveryContext.critical.map(del => (
                        <div key={del.id} className="p-3 bg-purple-50 border border-purple-300 rounded-lg">
                          <div className="flex items-center gap-2 mb-2">
                            <span className="text-sm font-medium font-mono text-slate-900">{del.id}</span>
                            {del.priority === 'vip' && (
                              <span className="px-2 py-0.5 bg-purple-600 text-white text-xs rounded">VIP</span>
                            )}
                            {del.priority === 'high' && (
                              <span className="px-2 py-0.5 bg-amber-600 text-white text-xs rounded">HIGH</span>
                            )}
                          </div>
                          <div className="text-xs text-slate-700 mb-1">{del.customer}</div>
                          <div className="flex items-center justify-between text-xs pt-2 border-t border-purple-200">
                            <span className="text-slate-600">{del.slaWindow}</span>
                            <span className="flex items-center gap-1 text-red-700">
                              <Clock className="w-3 h-3" />
                              {del.timeToBreachMin}m
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs text-slate-700 font-medium mb-2">Standard Deliveries</div>
                    <div className="space-y-2">
                      {deliveryContext.standard.map(del => (
                        <div key={del.id} className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                          <div className="flex items-center gap-2 mb-2">
                            <span className="text-sm font-medium font-mono text-slate-900">{del.id}</span>
                          </div>
                          <div className="text-xs text-slate-700 mb-1">{del.customer}</div>
                          <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-200">
                            <span className="text-slate-600">{del.slaWindow}</span>
                            <span className="flex items-center gap-1 text-slate-600">
                              <Clock className="w-3 h-3" />
                              {del.timeToBreachMin}m
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Info Panel */}
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <div className="flex items-start gap-3">
                  <Info className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <div className="text-blue-900 text-sm font-medium mb-1">Draft Mode Protection</div>
                    <p className="text-blue-700 text-sm">
                      All changes are reversible. No actions will be executed until you complete impact review and final confirmation.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer Controls */}
      <footer className="sticky bottom-0 bg-white border-t-2 border-slate-300 shadow-lg">
        <div className="px-4 sm:px-6 py-4">
          <div className="max-w-[1800px] mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-4">
              <Save className="w-5 h-5 text-slate-600" />
              <div>
                <div className="text-sm text-slate-900 font-medium">{editable ? 'Draft saved to server' : `Plan ${rec.status} - read only`}</div>
                <div className="text-xs text-slate-600">Last saved at {draftMetadata.lastUpdated}</div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <button
                onClick={handleResetDraft}
                disabled={!editable || busy}
                className="flex items-center justify-center gap-2 px-5 py-3 bg-white border-2 border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                Reset Draft
              </button>

              <button
                onClick={onProceedToImpactReview}
                disabled={!canProceed}
                className={`flex items-center justify-center gap-2 px-6 py-3 rounded-lg transition-all ${
                  canProceed
                    ? 'bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white shadow-lg'
                    : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                }`}
              >
                <Eye className="w-5 h-5" />
                <div className="text-left">
                  <div className="font-medium">Proceed to Impact Review</div>
                  <div className="text-xs opacity-80">
                    {canProceed ? 'Review before-and-after impact' : 'Add valid actions to proceed'}
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
