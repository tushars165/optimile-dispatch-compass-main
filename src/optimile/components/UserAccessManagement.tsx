import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, Mail, RefreshCw, Search, UserCheck, UserPlus, UserX, Users } from 'lucide-react';
import { FormMessage, Spinner, inputClass } from './AuthShell';
import { useAuth } from '../auth/AuthProvider';
import {
  ROLE_LABELS,
  TENANT_ROLES,
  assignRole,
  inviteUser,
  listTenantMembers,
  revokeRole,
  setUserActive,
  type AppRole,
  type TenantMember,
} from '../auth/api';

const buttonClass =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-medium text-sm text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 transition-colors disabled:bg-gray-400 dark:disabled:bg-gray-600 disabled:cursor-not-allowed';
const secondaryButtonClass =
  'inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-medium border border-border text-foreground hover:bg-accent transition-colors disabled:opacity-50';

interface UserAccessManagementProps {
  tenantId: string;
  tenantName?: string;
  onBack?: () => void;
}

function RoleToggle({ role, active, disabled, onToggle }: { role: AppRole; active: boolean; disabled: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      aria-pressed={active}
      className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors disabled:opacity-50 ${
        active
          ? 'bg-blue-600 border-blue-600 text-white dark:bg-blue-500 dark:border-blue-500'
          : 'bg-transparent border-border text-muted-foreground hover:border-blue-400 hover:text-foreground'
      }`}
    >
      {ROLE_LABELS[role]}
    </button>
  );
}

export function UserAccessManagement({ tenantId, tenantName, onBack }: UserAccessManagementProps) {
  const { session, tenant } = useAuth();
  const [members, setMembers] = useState<TenantMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [query, setQuery] = useState('');

  const [showInvite, setShowInvite] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRoles, setInviteRoles] = useState<AppRole[]>(['dispatch-manager']);
  const [inviting, setInviting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setMembers(await listTenantMembers(tenantId));
    } catch (err) {
      setMessage({ tone: 'error', text: err instanceof Error ? err.message : 'Could not load users' });
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (key: string, action: () => Promise<void>, success: string) => {
    setBusyKey(key);
    setMessage(null);
    try {
      await action();
      await load();
      setMessage({ tone: 'success', text: success });
    } catch (err) {
      setMessage({ tone: 'error', text: err instanceof Error ? err.message : 'Action failed' });
    } finally {
      setBusyKey(null);
    }
  };

  const toggleRole = (member: TenantMember, role: AppRole) => {
    const has = member.roles.includes(role);
    const who = member.full_name || member.email;
    return run(
      `${member.id}:${role}`,
      () => (has ? revokeRole(member.id, role) : assignRole(member.id, role)),
      `${ROLE_LABELS[role]} ${has ? 'removed from' : 'granted to'} ${who}.`,
    );
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inviteRoles.length === 0) return setMessage({ tone: 'error', text: 'Pick at least one role for the new user.' });
    setInviting(true);
    setMessage(null);
    try {
      await inviteUser({ email: inviteEmail, fullName: inviteName, roles: inviteRoles, tenantId });
      setMessage({ tone: 'success', text: `Invitation sent to ${inviteEmail}.` });
      setInviteEmail('');
      setInviteName('');
      setInviteRoles(['dispatch-manager']);
      setShowInvite(false);
      await load();
    } catch (err) {
      setMessage({ tone: 'error', text: err instanceof Error ? err.message : 'Could not send the invitation' });
    } finally {
      setInviting(false);
    }
  };

  const q = query.trim().toLowerCase();
  const visible = members.filter(
    (m) => !q || m.email.toLowerCase().includes(q) || (m.full_name ?? '').toLowerCase().includes(q),
  );

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
      {onBack && (
        <button onClick={onBack} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors">
          <ChevronLeft className="w-4 h-4" />
          Back to tenants
        </button>
      )}

      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Users & Roles</h1>
          <p className="text-muted-foreground">
            Invite people to {tenantName ?? tenant?.name ?? 'your organization'} and control what each of them can access.
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => void load()} className={secondaryButtonClass} disabled={loading} aria-label="Refresh users">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button onClick={() => setShowInvite((v) => !v)} className={buttonClass}>
            <UserPlus className="w-4 h-4" />
            Invite user
          </button>
        </div>
      </div>

      {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}

      {showInvite && (
        <form onSubmit={handleInvite} className="bg-card border border-border rounded-xl p-5 space-y-4">
          <h2 className="font-semibold text-foreground">Invite a new user</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="invite-email" className="block text-sm font-medium text-foreground mb-2">Email</label>
              <input id="invite-email" type="email" required value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} className={inputClass} placeholder="teammate@company.com" />
            </div>
            <div>
              <label htmlFor="invite-name" className="block text-sm font-medium text-foreground mb-2">Full name (optional)</label>
              <input id="invite-name" value={inviteName} onChange={(e) => setInviteName(e.target.value)} className={inputClass} />
            </div>
          </div>
          <div>
            <p className="text-sm font-medium text-foreground mb-2">Roles</p>
            <div className="flex flex-wrap gap-2">
              {TENANT_ROLES.map((role) => (
                <RoleToggle
                  key={role}
                  role={role}
                  active={inviteRoles.includes(role)}
                  disabled={inviting}
                  onToggle={() => setInviteRoles((rs) => (rs.includes(role) ? rs.filter((r) => r !== role) : [...rs, role]))}
                />
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowInvite(false)} className={secondaryButtonClass}>Cancel</button>
            <button type="submit" disabled={inviting} className={buttonClass}>
              {inviting ? <Spinner /> : <Mail className="w-4 h-4" />}
              {inviting ? 'Sending...' : 'Send invitation'}
            </button>
          </div>
        </form>
      )}

      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <div className="p-4 border-b border-border flex items-center gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or email" className="w-full pl-9 pr-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900" />
          </div>
          <span className="text-sm text-muted-foreground flex items-center gap-1.5">
            <Users className="w-4 h-4" />
            {members.length} {members.length === 1 ? 'user' : 'users'}
          </span>
        </div>

        {loading && members.length === 0 ? (
          <div className="p-10 flex justify-center"><div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" /></div>
        ) : visible.length === 0 ? (
          <p className="p-10 text-center text-muted-foreground">{q ? 'No users match your search.' : 'No users yet. Invite your first teammate.'}</p>
        ) : (
          <ul className="divide-y divide-border">
            {visible.map((member) => {
              const isSelf = member.id === session?.user.id;
              return (
                <li key={member.id} className={`p-4 flex flex-col lg:flex-row lg:items-center gap-3 ${member.is_active ? '' : 'opacity-60'}`}>
                  <div className="lg:w-64 min-w-0">
                    <p className="font-medium text-foreground truncate">
                      {member.full_name || member.email}
                      {isSelf && <span className="ml-2 text-xs text-muted-foreground">(you)</span>}
                    </p>
                    <p className="text-sm text-muted-foreground truncate">{member.email}</p>
                    {!member.is_active && <p className="text-xs text-red-600 dark:text-red-400 mt-0.5">Deactivated</p>}
                  </div>
                  <div className="flex-1 flex flex-wrap gap-2">
                    {TENANT_ROLES.map((role) => (
                      <RoleToggle
                        key={role}
                        role={role}
                        active={member.roles.includes(role)}
                        disabled={busyKey !== null || (isSelf && role === 'tenant-admin')}
                        onToggle={() => void toggleRole(member, role)}
                      />
                    ))}
                  </div>
                  {!isSelf && (
                    <button
                      onClick={() => void run(`${member.id}:active`, () => setUserActive(member.id, !member.is_active), `${member.email} ${member.is_active ? 'deactivated' : 'reactivated'}.`)}
                      disabled={busyKey !== null}
                      className={secondaryButtonClass}
                    >
                      {member.is_active ? <UserX className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
                      {member.is_active ? 'Deactivate' : 'Reactivate'}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
