import { useCallback, useEffect, useState } from 'react';
import { X, Building2, Shield, Activity, AlertTriangle, Users } from 'lucide-react';
import {
  TENANT_STATUS_LABELS,
  activityStatus,
  formatDate,
  limitLabel,
  listPlans,
  setTenantAi,
  setTenantPlan,
  setTenantStatus,
  timeAgo,
  versionLabel,
  getTenantDetail,
  type PlanSummary,
  type TenantAction,
  type TenantDetail,
  type TenantStatus,
} from '../api/superAdmin';

interface SuperAdminTenantProfileProps {
  tenantId: string;
  onClose: () => void;
  // called after any change so the list behind the modal can refresh
  onChanged?: () => void;
  onManageUsers?: (tenantId: string, tenantName: string) => void;
}

const FEATURE_LABELS: Record<string, string> = {
  corePlatform: 'Core Platform',
  tenantAdmin: 'Tenant Administration',
  dispatch: 'Dispatch',
  aiFeatures: 'AI Features',
};

// which lifecycle actions make sense from each status (mirrors set_tenant_status)
const ALLOWED_ACTIONS: Record<TenantStatus, TenantAction[]> = {
  requested: ['activate', 'restrict', 'suspend', 'decommission'],
  active: ['restrict', 'suspend', 'decommission'],
  restricted: ['activate', 'suspend', 'decommission'],
  suspended: ['resume', 'decommission'],
  decommissioned: [],
};

const STATUS_BADGE: Record<TenantStatus, string> = {
  requested: 'bg-blue-50 text-blue-700 border border-blue-200',
  active: 'bg-green-50 text-green-700 border border-green-200',
  restricted: 'bg-amber-50 text-amber-700 border border-amber-200',
  suspended: 'bg-red-50 text-red-700 border border-red-200',
  decommissioned: 'bg-slate-100 text-slate-600 border border-slate-200',
};

export function SuperAdminTenantProfile({ tenantId, onClose, onChanged, onManageUsers }: SuperAdminTenantProfileProps) {
  const [showActionConfirm, setShowActionConfirm] = useState(false);
  const [selectedAction, setSelectedAction] = useState<TenantAction | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [detail, setDetail] = useState<TenantDetail | null>(null);
  const [plans, setPlans] = useState<PlanSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [planChoice, setPlanChoice] = useState('');

  const load = useCallback(async () => {
    try {
      const [d, p] = await Promise.all([getTenantDetail(tenantId), listPlans()]);
      setDetail(d);
      setPlans(p.filter((plan) => plan.status === 'active' && plan.current));
      setPlanChoice(d.plan?.id ?? '');
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load tenant');
    }
  }, [tenantId]);

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (action: () => Promise<unknown>, success: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      await load();
      onChanged?.();
      setNotice(success);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusy(false);
    }
  };

  if (!detail) {
    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
        <div className="bg-card rounded-lg shadow-xl max-w-md w-full p-6 text-center">
          <p className={error ? 'text-red-600' : 'text-muted-foreground'}>{error ?? 'Loading tenant...'}</p>
          <button onClick={onClose} className="mt-4 px-4 py-2 border border-border rounded-lg hover:bg-accent">Close</button>
        </div>
      </div>
    );
  }

  const t = detail.tenant;
  const features = detail.version?.features ?? {};
  const maxUsers = detail.version?.limits.maxUsers ?? null;
  const allowed = ALLOWED_ACTIONS[t.status];

  const tenant = {
    id: t.slug,
    name: t.name,
    website: t.website || '—',
    primaryContact: {
      name: t.primary_contact_name || '—',
      email: t.primary_contact_email || '',
      phone: t.primary_contact_phone || ''
    },
    country: t.country || '—',
    language: t.language || '—',
    currency: t.currency || '—',
    timezone: t.timezone || '—',
    status: TENANT_STATUS_LABELS[t.status],
    statusHistory: detail.history.map((h) => ({
      date: formatDate(h.created_at),
      oldStatus: h.old_status ? TENANT_STATUS_LABELS[h.old_status] : null,
      newStatus: TENANT_STATUS_LABELS[h.new_status],
      reason: h.reason || '—',
      changedBy: h.changed_by_email ?? 'System'
    })),
    subscription: {
      plan: detail.plan ? `${detail.plan.name} (${versionLabel(detail.version?.version)})` : 'No plan assigned',
      enabledModules: Object.entries(features).filter(([, on]) => on).map(([key]) => FEATURE_LABELS[key] ?? key),
      usage: maxUsers !== null && detail.userCount > maxUsers ? 'Exceeded' : 'Within',
      usageDetails: {
        users: `${detail.userCount} / ${limitLabel(maxUsers)}`,
        routes: 'Not tracked yet',
        deliveries: 'Not tracked yet'
      }
    },
    ai: {
      allowed: t.ai_allowed,
      features: [features.aiFeatures ? 'AI features included in plan' : 'Plan does not include AI features'],
    },
    operations: {
      lastActivity: timeAgo(detail.lastSignInAt),
      activityStatus: activityStatus(detail.lastSignInAt),
      integrationHealth: 'Not tracked yet',
      openEscalations: detail.openTickets
    }
  };

  const handleAction = (action: TenantAction) => {
    setSelectedAction(action);
    setShowActionConfirm(true);
  };

  const handleConfirmAction = () => {
    if (!selectedAction) return;
    const action = selectedAction;
    const reason = actionReason;
    setShowActionConfirm(false);
    setSelectedAction(null);
    setActionReason('');
    void run(() => setTenantStatus(tenantId, action, reason), `${getActionLabel(action)}: done.`);
  };

  const getActionLabel = (action: string) => {
    const labels: Record<string, string> = {
      'activate': 'Activate Tenant',
      'restrict': 'Restrict Tenant',
      'suspend': 'Suspend Tenant',
      'resume': 'Resume Tenant',
      'decommission': 'Decommission Tenant'
    };
    return labels[action] || action;
  };

  const getActionDescription = (action: string) => {
    const descriptions: Record<string, string> = {
      'activate': 'Allow tenant to access the platform with full permissions.',
      'restrict': 'Limit tenant access to read-only or specific features.',
      'suspend': 'Temporarily revoke all tenant access.',
      'resume': 'Restore tenant access to previous state.',
      'decommission': 'Permanently disable tenant and archive all data.'
    };
    return descriptions[action] || '';
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-card rounded-lg shadow-xl max-w-5xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-border flex items-center justify-between bg-muted">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-blue-50 rounded-lg flex items-center justify-center">
              <Building2 className="w-6 h-6 text-blue-600" />
            </div>
            <div>
              <h2 className="text-foreground text-xl">{tenant.name}</h2>
              <p className="text-muted-foreground text-sm">{tenant.id}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          <div className="space-y-6">
            
            {/* SECTION A — TENANT IDENTITY */}
            <div className="border border-border rounded-lg p-6">
              <h3 className="text-foreground mb-4 flex items-center gap-2">
                <Building2 className="w-5 h-5" />
                Tenant Identity
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <p className="text-muted-foreground text-sm mb-1">Legal Company Name</p>
                  <p className="text-foreground">{tenant.name}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-sm mb-1">Website</p>
                  <p className="text-foreground">{tenant.website}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-sm mb-1">Tenant ID</p>
                  <p className="text-foreground font-mono">{tenant.id}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-sm mb-1">Primary Contact</p>
                  <p className="text-foreground">{tenant.primaryContact.name}</p>
                  <p className="text-muted-foreground text-xs">{tenant.primaryContact.email}</p>
                  {tenant.primaryContact.phone && <p className="text-muted-foreground text-xs">{tenant.primaryContact.phone}</p>}
                </div>
                <div>
                  <p className="text-muted-foreground text-sm mb-1">Country / Region</p>
                  <p className="text-foreground">{tenant.country}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-sm mb-1">Language</p>
                  <p className="text-foreground">{tenant.language}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-sm mb-1">Currency</p>
                  <p className="text-foreground">{tenant.currency}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-sm mb-1">Time Zone</p>
                  <p className="text-foreground">{tenant.timezone}</p>
                </div>
              </div>
            </div>

            {/* SECTION B — STATUS & LIFECYCLE */}
            <div className="border border-border rounded-lg p-6">
              <h3 className="text-foreground mb-4 flex items-center gap-2">
                <Activity className="w-5 h-5" />
                Status & Lifecycle
              </h3>
              <div className="mb-4">
                <p className="text-muted-foreground text-sm mb-2">Current Status</p>
                <span className={`px-3 py-1 rounded-lg ${STATUS_BADGE[t.status]}`}>
                  {tenant.status}
                </span>
              </div>
              
              <div>
                <p className="text-muted-foreground text-sm mb-3">Status History</p>
                <div className="space-y-3">
                  {tenant.statusHistory.map((history, index) => (
                    <div key={index} className="flex gap-4 pb-3 border-b border-border last:border-0">
                      <div className="w-2 h-2 rounded-full bg-blue-500 mt-2" />
                      <div className="flex-1">
                        <div className="flex items-start justify-between mb-1">
                          <p className="text-foreground text-sm">
                            {history.oldStatus ? `${history.oldStatus} → ` : ''}
                            <strong>{history.newStatus}</strong>
                          </p>
                          <p className="text-muted-foreground text-xs">{history.date}</p>
                        </div>
                        <p className="text-muted-foreground text-sm">{history.reason}</p>
                        <p className="text-muted-foreground text-xs mt-1">By: {history.changedBy}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* SECTION C — SUBSCRIPTION & ENTITLEMENTS */}
            <div className="border border-border rounded-lg p-6">
              <h3 className="text-foreground mb-4">Subscription & Entitlements</h3>
              <div className="space-y-4">
                <div>
                  <p className="text-muted-foreground text-sm mb-1">Current Plan</p>
                  <p className="text-foreground text-lg">{tenant.subscription.plan}</p>
                  {t.plan_override_reason && (
                    <p className="text-amber-700 text-xs mt-1">Override reason: {t.plan_override_reason}</p>
                  )}
                  {t.status !== 'decommissioned' && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <select
                        value={planChoice}
                        onChange={(e) => setPlanChoice(e.target.value)}
                        className="px-3 py-2 border border-border rounded-lg bg-background text-sm"
                        aria-label="Change plan"
                      >
                        <option value="" disabled>Select plan</option>
                        {plans.map((plan) => (
                          <option key={plan.id} value={plan.id}>
                            {plan.name} ({versionLabel(plan.current?.version)})
                          </option>
                        ))}
                      </select>
                      <button
                        onClick={() => void run(() => setTenantPlan(tenantId, planChoice), 'Plan updated.')}
                        disabled={busy || !planChoice || detail.version?.id === plans.find((p) => p.id === planChoice)?.current_version_id}
                        className="px-3 py-2 border border-border rounded-lg text-sm hover:bg-accent disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        Move to latest version of this plan
                      </button>
                    </div>
                  )}
                </div>
                
                <div>
                  <p className="text-muted-foreground text-sm mb-2">Enabled Modules</p>
                  <div className="flex flex-wrap gap-2">
                    {tenant.subscription.enabledModules.map((module, index) => (
                      <span key={index} className="px-3 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg text-sm">
                        {module}
                      </span>
                    ))}
                  </div>
                </div>
                
                <div>
                  <p className="text-muted-foreground text-sm mb-2">Usage vs Plan</p>
                  <span className="px-3 py-1 bg-green-50 text-green-700 border border-green-200 rounded-lg text-sm">
                    {tenant.subscription.usage}
                  </span>
                  
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="p-3 bg-muted rounded-lg">
                      <p className="text-muted-foreground text-xs mb-1">Users</p>
                      <p className="text-foreground">{tenant.subscription.usageDetails.users}</p>
                    </div>
                    <div className="p-3 bg-muted rounded-lg">
                      <p className="text-muted-foreground text-xs mb-1">Routes (Monthly)</p>
                      <p className="text-foreground">{tenant.subscription.usageDetails.routes}</p>
                    </div>
                    <div className="p-3 bg-muted rounded-lg">
                      <p className="text-muted-foreground text-xs mb-1">Deliveries (Monthly)</p>
                      <p className="text-foreground">{tenant.subscription.usageDetails.deliveries}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* SECTION D — AI CAPABILITY ENVELOPE */}
            <div className="border border-border rounded-lg p-6">
              <h3 className="text-foreground mb-4 flex items-center gap-2">
                <Shield className="w-5 h-5" />
                AI Capability Envelope
              </h3>
              <div className="space-y-4">
                <div>
                  <p className="text-muted-foreground text-sm mb-1">AI Allowed</p>
                  <span className={`px-3 py-1 rounded-lg text-sm ${
                    tenant.ai.allowed 
                      ? 'bg-green-50 text-green-700 border border-green-200'
                      : 'bg-red-50 text-red-700 border border-red-200'
                  }`}>
                    {tenant.ai.allowed ? 'Yes' : 'No'}
                  </span>
                  {t.status !== 'decommissioned' && (
                    <button
                      onClick={() => void run(() => setTenantAi(tenantId, !t.ai_allowed), t.ai_allowed ? 'AI disabled for this tenant.' : 'AI allowed for this tenant.')}
                      disabled={busy}
                      className="ml-3 px-3 py-1 border border-border rounded-lg text-sm hover:bg-accent disabled:opacity-50"
                    >
                      {t.ai_allowed ? 'Disable AI' : 'Allow AI'}
                    </button>
                  )}
                </div>
                
                {tenant.ai.allowed && (
                  <>
                    <div>
                      <p className="text-muted-foreground text-sm mb-2">AI Features Enabled</p>
                      <div className="space-y-2">
                        {tenant.ai.features.map((feature, index) => (
                          <div key={index} className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-green-500" />
                            <p className="text-foreground text-sm">{feature}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                    
                  </>
                )}
              </div>
            </div>

            {/* SECTION E — PLATFORM SIGNALS (NON-OPERATIONAL) */}
            <div className="border border-border rounded-lg p-6">
              <h3 className="text-foreground mb-4">Platform Signals (Non-Operational)</h3>
              <p className="text-muted-foreground text-sm mb-4">Tenant-level platform interaction only, not operational metrics</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 bg-muted rounded-lg">
                  <p className="text-muted-foreground text-sm mb-1">Activity Status</p>
                  <span className={`px-2 py-1 rounded text-xs ${
                    tenant.operations.activityStatus === 'Active'
                      ? 'bg-green-50 text-green-700 border border-green-200'
                      : tenant.operations.activityStatus === 'Dormant'
                      ? 'bg-amber-50 text-amber-700 border border-amber-200'
                      : 'bg-blue-50 text-blue-700 border border-blue-200'
                  }`}>
                    {tenant.operations.activityStatus}
                  </span>
                  <p className="text-muted-foreground text-xs mt-2">Last seen: {tenant.operations.lastActivity}</p>
                </div>
                <div className="p-4 bg-muted rounded-lg">
                  <p className="text-muted-foreground text-sm mb-1">Integration Health</p>
                  <span className="px-2 py-1 bg-slate-50 text-slate-600 border border-slate-200 rounded text-xs">
                    {tenant.operations.integrationHealth}
                  </span>
                </div>
                <div className="p-4 bg-muted rounded-lg">
                  <p className="text-muted-foreground text-sm mb-1">Open Support Tickets</p>
                  <p className="text-foreground text-xl">{tenant.operations.openEscalations}</p>
                </div>
              </div>
            </div>

            {/* SECTION F — GOVERNANCE ACTIONS */}
            <div className="border border-border rounded-lg p-6">
              <h3 className="text-foreground mb-4 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5" />
                Governance Actions
              </h3>
              
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg mb-4">
                <p className="text-amber-900 text-sm">
                  <strong>Important:</strong> All actions require confirmation and will be logged in the status history.
                </p>
              </div>
              {error && <p role="alert" className="mb-3 text-sm text-red-600">{error}</p>}
              {notice && <p role="status" className="mb-3 text-sm text-green-700">{notice}</p>}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <button
                  onClick={() => handleAction('activate')}
                  disabled={busy || !allowed.includes('activate')}
                  className="px-4 py-3 border-2 border-green-500 text-green-700 rounded-lg hover:bg-green-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Activate
                </button>
                
                <button
                  onClick={() => handleAction('restrict')}
                  disabled={busy || !allowed.includes('restrict')}
                  className="px-4 py-3 border-2 border-amber-500 text-amber-700 rounded-lg hover:bg-amber-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Restrict
                </button>
                
                <button
                  onClick={() => handleAction('suspend')}
                  disabled={busy || !allowed.includes('suspend')}
                  className="px-4 py-3 border-2 border-red-500 text-red-700 rounded-lg hover:bg-red-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Suspend
                </button>
                
                <button
                  onClick={() => handleAction('resume')}
                  disabled={busy || !allowed.includes('resume')}
                  className="px-4 py-3 border-2 border-blue-500 text-blue-700 rounded-lg hover:bg-blue-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Resume
                </button>
                
                <button
                  onClick={() => handleAction('decommission')}
                  disabled={busy || !allowed.includes('decommission')}
                  className="px-4 py-3 border-2 border-slate-500 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors md:col-span-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Decommission
                </button>
              </div>
            </div>

          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-border bg-muted flex flex-wrap gap-3">
          {onManageUsers && (
            <button
              onClick={() => onManageUsers(tenantId, t.name)}
              className="flex items-center gap-2 px-6 py-2 border border-border rounded-lg hover:bg-accent transition-colors"
            >
              <Users className="w-4 h-4" />
              Manage users ({detail.userCount})
            </button>
          )}
          <button
            onClick={onClose}
            className="px-6 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-blue-700 transition-colors"
          >
            Close
          </button>
        </div>
      </div>

      {/* Action Confirmation Modal */}
      {showActionConfirm && selectedAction && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
          <div className="bg-card rounded-lg shadow-xl max-w-md w-full mx-4 p-6">
            <h3 className="text-foreground mb-2">{getActionLabel(selectedAction)}</h3>
            <p className="text-muted-foreground text-sm mb-4">{getActionDescription(selectedAction)}</p>
            
            <div className="mb-4">
              <label className="block text-sm text-foreground mb-2">
                Reason <span className="text-red-500">*</span>
              </label>
              <textarea
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                rows={3}
                placeholder="Explain why you're taking this action..."
              />
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => {
                  setShowActionConfirm(false);
                  setSelectedAction(null);
                  setActionReason('');
                }}
                className="flex-1 px-4 py-2 border border-border rounded-lg hover:bg-accent transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmAction}
                disabled={!actionReason.trim()}
                className="flex-1 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}