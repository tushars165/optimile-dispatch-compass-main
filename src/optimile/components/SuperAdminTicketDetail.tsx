import { useCallback, useEffect, useState } from 'react';
import { X, AlertTriangle, CheckCircle, Flag, ExternalLink, FileText } from 'lucide-react';
import {
  TENANT_STATUS_LABELS,
  TICKET_STATUS_LABELS,
  getTicketDetail,
  isSlaBreached,
  ticketAction,
  ticketRef,
  timeAgo,
  type TicketAction,
  type TicketDetail,
} from '../api/superAdmin';

interface SuperAdminTicketDetailProps {
  ticketId: string;
  onClose: () => void;
  onNavigateToTenant: (tenantId: string) => void;
  onChanged?: () => void;
}

const ACTION_LABELS: Record<TicketAction, string> = {
  acknowledge: 'Acknowledge Ticket',
  escalate: 'Escalate to Internal Team',
  flag: 'Flag Tenant for Review',
  resolve: 'Mark Ticket as Resolved',
};

const EVENT_LABELS: Record<string, string> = {
  created: 'Ticket raised',
  acknowledge: 'Acknowledged',
  escalate: 'Escalated to internal team',
  flag: 'Tenant flagged for review',
  resolve: 'Resolved',
};

export function SuperAdminTicketDetail({ ticketId, onClose, onNavigateToTenant, onChanged }: SuperAdminTicketDetailProps) {
  const [showConfirmation, setShowConfirmation] = useState<TicketAction | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [detail, setDetail] = useState<TicketDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setDetail(await getTicketDetail(ticketId));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load ticket');
    }
  }, [ticketId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!detail) {
    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
        <div className="bg-card rounded-lg shadow-xl max-w-md w-full p-6 text-center">
          <p className={error ? 'text-red-600' : 'text-muted-foreground'}>{error ?? 'Loading ticket...'}</p>
          <button onClick={onClose} className="mt-4 px-4 py-2 border border-border rounded-lg hover:bg-accent">Close</button>
        </div>
      </div>
    );
  }

  const t = detail.ticket;
  const breached = isSlaBreached(t);
  const resolved = t.status === 'resolved';
  const ticket = {
    id: ticketRef(t),
    subject: t.subject,
    tenantName: t.tenant_name,
    tenantId: detail.tenant.id,
    tenantStatus: TENANT_STATUS_LABELS[detail.tenant.status],
    category: t.category,
    priority: t.priority,
    status: TICKET_STATUS_LABELS[t.status],
    createdDate: t.created_at,
    slaDeadline: t.sla_due_at,
    description: t.description || 'No description provided.',
    tags: [...t.tags, ...(t.flagged ? ['flagged'] : []), ...(t.escalated ? ['escalated'] : [])],
    subscriptionPlan: detail.planLabel ?? 'No plan',
    aiAccess: detail.tenant.ai_allowed ? 'Allowed' : 'Disabled',
    raisedBy: detail.raisedBy ?? 'Unknown user',
    // Pattern & History
    tenantTicketsLast30Days: detail.tenantTicketsLast30Days,
    similarTicketsLast30Days: detail.similarTicketsLast30Days
  };

  const actionDisabled = (action: TicketAction) =>
    busy ||
    resolved ||
    (action === 'acknowledge' && t.status !== 'open') ||
    (action === 'escalate' && t.escalated) ||
    (action === 'flag' && t.flagged);

  const handleAction = (action: TicketAction) => {
    setShowConfirmation(action);
  };

  const executeAction = async () => {
    if (!showConfirmation) return;
    const action = showConfirmation;
    setBusy(true);
    setError(null);
    try {
      await ticketAction(ticketId, action, actionReason);
      setShowConfirmation(null);
      setActionReason('');
      onChanged?.();
      if (action === 'resolve') {
        onClose();
        return;
      }
      await load();
      setNotice(`${ACTION_LABELS[action]}: done.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusy(false);
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'Critical': return 'bg-red-50 text-red-700 border border-red-200';
      case 'High': return 'bg-orange-50 text-orange-700 border border-orange-200';
      case 'Medium': return 'bg-amber-50 text-amber-700 border border-amber-200';
      case 'Low': return 'bg-blue-50 text-blue-700 border border-blue-200';
      default: return 'bg-slate-50 text-slate-700 border border-slate-200';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Open': return 'bg-blue-50 text-blue-700 border border-blue-200';
      case 'Acknowledged': return 'bg-amber-50 text-amber-700 border border-amber-200';
      case 'In Progress': return 'bg-purple-50 text-purple-700 border border-purple-200';
      case 'Resolved': return 'bg-green-50 text-green-700 border border-green-200';
      default: return 'bg-slate-50 text-slate-700 border border-slate-200';
    }
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
        <div className="bg-card rounded-lg shadow-xl max-w-5xl w-full max-h-[90vh] overflow-hidden flex flex-col">
          {/* Header */}
          <div className="px-6 py-4 border-b border-border flex items-center justify-between">
            <div>
              <h2 className="text-foreground text-xl">Ticket Detail</h2>
              <p className="text-muted-foreground text-sm">Read-only governance view</p>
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
              
              {/* SECTION A — TICKET SUMMARY */}
              <div className="border border-border rounded-lg p-6">
                <h3 className="text-foreground mb-4">Ticket Summary</h3>
                
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-4 bg-muted rounded-lg">
                    <p className="text-muted-foreground text-sm mb-1">Ticket ID</p>
                    <p className="text-foreground text-lg">{ticket.id}</p>
                    <p className="text-muted-foreground text-xs mt-1">{ticket.subject}</p>
                  </div>
                  <div className="p-4 bg-muted rounded-lg">
                    <p className="text-muted-foreground text-sm mb-1">Category</p>
                    <p className="text-foreground">{ticket.category}</p>
                  </div>
                  <div className="p-4 bg-muted rounded-lg">
                    <p className="text-muted-foreground text-sm mb-1">Priority</p>
                    <span className={`px-2 py-1 rounded text-xs ${getPriorityColor(ticket.priority)}`}>
                      {ticket.priority}
                    </span>
                  </div>
                  <div className="p-4 bg-muted rounded-lg">
                    <p className="text-muted-foreground text-sm mb-1">Current Status</p>
                    <span className={`px-2 py-1 rounded text-xs ${getStatusColor(ticket.status)}`}>
                      {ticket.status}
                    </span>
                  </div>
                  <div className="p-4 bg-muted rounded-lg">
                    <p className="text-muted-foreground text-sm mb-1">Created Date</p>
                    <p className="text-foreground">{new Date(ticket.createdDate).toLocaleString()}</p>
                  </div>
                  <div className="p-4 bg-muted rounded-lg">
                    <p className="text-muted-foreground text-sm mb-1">SLA Deadline</p>
                    <p className={breached ? 'text-red-600' : 'text-foreground'}>{new Date(ticket.slaDeadline).toLocaleString()}</p>
                    {breached && <p className="text-red-500 text-xs mt-1">Breached {timeAgo(ticket.slaDeadline)}</p>}
                    {resolved && t.resolved_at && <p className="text-green-600 text-xs mt-1">Resolved {timeAgo(t.resolved_at)}</p>}
                  </div>
                </div>
              </div>

              {/* SECTION B — TENANT CONTEXT */}
              <div className="border border-border rounded-lg p-6">
                <h3 className="text-foreground mb-4">Tenant Context</h3>
                <p className="text-muted-foreground text-sm mb-4">Ensure decisions are context-aware</p>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="p-4 bg-muted rounded-lg">
                    <p className="text-muted-foreground text-sm mb-1">Tenant Name</p>
                    <p className="text-foreground">{ticket.tenantName}</p>
                    <p className="text-muted-foreground text-xs mt-1">Raised by {ticket.raisedBy}</p>
                  </div>
                  <div className="p-4 bg-muted rounded-lg">
                    <p className="text-muted-foreground text-sm mb-1">Tenant Status</p>
                    <span className="px-2 py-1 bg-green-50 text-green-700 border border-green-200 rounded text-xs">
                      {ticket.tenantStatus}
                    </span>
                  </div>
                  <div className="p-4 bg-muted rounded-lg">
                    <p className="text-muted-foreground text-sm mb-1">Subscription Plan</p>
                    <p className="text-foreground">{ticket.subscriptionPlan}</p>
                  </div>
                  <div className="p-4 bg-muted rounded-lg">
                    <p className="text-muted-foreground text-sm mb-1">AI Access Status</p>
                    <span className={`px-2 py-1 rounded text-xs ${detail.tenant.ai_allowed ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-slate-50 text-slate-600 border border-slate-200'}`}>
                      {ticket.aiAccess}
                    </span>
                  </div>
                </div>
              </div>

              {/* SECTION C — TICKET DESCRIPTION */}
              <div className="border border-border rounded-lg p-6">
                <h3 className="text-foreground mb-4">Ticket Description</h3>
                
                <div className="p-4 bg-muted rounded-lg mb-4">
                  <p className="text-foreground whitespace-pre-wrap">{ticket.description}</p>
                </div>

                {/* Activity */}
                <div className="mb-4">
                  <p className="text-foreground mb-2">Activity</p>
                  <div className="space-y-2">
                    {detail.events.map((event) => (
                      <div key={event.id} className="flex items-start gap-3 p-3 border border-border rounded-lg">
                        <FileText className="w-4 h-4 text-muted-foreground mt-0.5" />
                        <div className="flex-1">
                          <p className="text-foreground text-sm">{EVENT_LABELS[event.action] ?? event.action}</p>
                          {event.reason && <p className="text-muted-foreground text-sm">{event.reason}</p>}
                          <p className="text-muted-foreground text-xs">
                            {new Date(event.created_at).toLocaleString()} · {event.actor_email ?? 'System'}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Tags */}
                <div>
                  <p className="text-foreground mb-2">System-Assigned Tags (Read-Only)</p>
                  <div className="flex flex-wrap gap-2">
                    {ticket.tags.length === 0 && <span className="text-muted-foreground text-sm">No tags</span>}
                    {ticket.tags.map((tag, index) => (
                      <span key={index} className="px-3 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded-full text-xs">
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* SECTION D — PATTERN & HISTORY */}
              <div className="border border-border rounded-lg p-6">
                <h3 className="text-foreground mb-4">Pattern & History</h3>
                <p className="text-muted-foreground text-sm mb-4">Help identify recurring or systemic issues</p>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg">
                    <div className="flex items-center gap-2 mb-2">
                      <AlertTriangle className="w-4 h-4 text-amber-700" />
                      <span className="text-amber-900">Tenant Pattern</span>
                    </div>
                    <p className="text-amber-700 text-sm mb-1">
                      This tenant has raised <strong>{ticket.tenantTicketsLast30Days} tickets</strong> in the last 30 days
                    </p>
                    {ticket.tenantTicketsLast30Days >= 3 && (
                      <p className="text-amber-600 text-xs">Frequent tickets — may indicate tenant health risk</p>
                    )}
                  </div>

                  <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                    <div className="flex items-center gap-2 mb-2">
                      <FileText className="w-4 h-4 text-blue-700" />
                      <span className="text-blue-900">Similar Tickets</span>
                    </div>
                    <p className="text-blue-700 text-sm mb-1">
                      <strong>{ticket.similarTicketsLast30Days} similar tickets</strong> across all tenants (last 30 days)
                    </p>
                    {ticket.similarTicketsLast30Days >= 3 && (
                      <p className="text-blue-600 text-xs">May indicate systemic platform issue</p>
                    )}
                  </div>
                </div>
              </div>

              {/* SECTION E — GOVERNANCE ACTIONS */}
              <div className="border border-border rounded-lg p-6">
                <h3 className="text-foreground mb-4">Governance Actions</h3>
                <p className="text-muted-foreground text-sm mb-4">All actions require confirmation and are recorded in the ticket activity</p>
                {error && <p role="alert" className="mb-3 text-sm text-red-600">{error}</p>}
                {notice && <p role="status" className="mb-3 text-sm text-green-700">{notice}</p>}
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <button
                    onClick={() => handleAction('acknowledge')}
                    disabled={actionDisabled('acknowledge')}
                    className="flex items-center gap-2 px-4 py-3 border border-border rounded-lg hover:bg-accent transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <CheckCircle className="w-4 h-4" />
                    <span className="text-foreground">Acknowledge Ticket</span>
                  </button>

                  <button
                    onClick={() => handleAction('escalate')}
                    disabled={actionDisabled('escalate')}
                    className="flex items-center gap-2 px-4 py-3 border border-border rounded-lg hover:bg-accent transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <AlertTriangle className="w-4 h-4" />
                    <span className="text-foreground">Escalate to Internal Team</span>
                  </button>

                  <button
                    onClick={() => handleAction('flag')}
                    disabled={actionDisabled('flag')}
                    className="flex items-center gap-2 px-4 py-3 border border-border rounded-lg hover:bg-accent transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Flag className="w-4 h-4" />
                    <span className="text-foreground">Flag Tenant for Review</span>
                  </button>

                  <button
                    onClick={() => onNavigateToTenant(detail.tenant.id)}
                    className="flex items-center gap-2 px-4 py-3 border border-border rounded-lg hover:bg-accent transition-colors"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span className="text-foreground">View in Tenant Management</span>
                  </button>

                  <button
                    onClick={() => handleAction('resolve')}
                    disabled={actionDisabled('resolve')}
                    className="flex items-center gap-2 px-4 py-3 bg-primary text-primary-foreground rounded-lg hover:bg-blue-700 transition-colors md:col-span-2 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <CheckCircle className="w-4 h-4" />
                    <span>Mark Ticket as Resolved</span>
                  </button>
                </div>

                <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                  <p className="text-blue-900 text-sm">
                    <strong>Note:</strong> Super Admins never reply directly to tickets. All communication is handled through internal support channels.
                  </p>
                </div>
              </div>

            </div>
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-border bg-muted flex items-center justify-end">
            <button
              onClick={onClose}
              className="px-6 py-2 border border-border rounded-lg hover:bg-accent transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>

      {/* Action Confirmation Modal */}
      {showConfirmation && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
          <div className="bg-card rounded-lg shadow-xl max-w-md w-full mx-4 p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-blue-50 rounded-lg flex items-center justify-center">
                <CheckCircle className="w-5 h-5 text-blue-600" />
              </div>
              <h3 className="text-foreground">Confirm Action</h3>
            </div>
            
            <div className="mb-4">
              <p className="text-muted-foreground text-sm mb-3">
                You are about to: <strong>{ACTION_LABELS[showConfirmation]}</strong>
              </p>
              <label className="block text-sm text-foreground mb-2">
                Reason {showConfirmation === 'resolve' ? '(Required)' : '(Optional)'}
              </label>
              <textarea
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                rows={3}
                placeholder="Enter reason for audit trail..."
              />
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => {
                  setShowConfirmation(null);
                  setActionReason('');
                }}
                className="flex-1 px-4 py-2 border border-border rounded-lg hover:bg-accent transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => void executeAction()}
                disabled={busy || (showConfirmation === 'resolve' && !actionReason.trim())}
                className="flex-1 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
