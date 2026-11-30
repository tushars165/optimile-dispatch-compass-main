import { useEffect, useState } from 'react';
import { Building2, KeyRound, Mail, Save, ShieldCheck, User } from 'lucide-react';
import { FormMessage, PasswordField, Spinner, inputClass } from './AuthShell';
import { useAuth } from '../auth/AuthProvider';
import { ROLE_LABELS, changePassword, updateProfile, validatePassword } from '../auth/api';

const buttonClass =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-medium text-sm text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 transition-colors disabled:bg-gray-400 dark:disabled:bg-gray-600 disabled:cursor-not-allowed';

function Section({ title, description, icon, children }: { title: string; description: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="bg-card border border-border rounded-xl p-5 sm:p-6">
      <div className="flex items-start gap-3 mb-5">
        <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">{icon}</div>
        <div>
          <h2 className="text-lg font-semibold text-foreground">{title}</h2>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

export function ProfileScreen() {
  const { session, profile, roles, tenant, refresh } = useAuth();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changing, setChanging] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  useEffect(() => {
    setFullName(profile?.full_name ?? '');
    setPhone(profile?.phone ?? '');
    setJobTitle(profile?.job_title ?? '');
  }, [profile]);

  const email = profile?.email ?? session?.user.email ?? '';
  const initials = (profile?.full_name || email).split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('');

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    setSaving(true);
    setProfileMessage(null);
    try {
      await updateProfile(session.user.id, {
        full_name: fullName.trim() || null,
        phone: phone.trim() || null,
        job_title: jobTitle.trim() || null,
      });
      await refresh();
      setProfileMessage({ tone: 'success', text: 'Profile saved.' });
    } catch (err) {
      setProfileMessage({ tone: 'error', text: err instanceof Error ? err.message : 'Could not save your profile' });
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMessage(null);
    const problem = validatePassword(newPassword);
    if (problem) return setPasswordMessage({ tone: 'error', text: problem });
    if (newPassword !== confirmPassword) return setPasswordMessage({ tone: 'error', text: 'Passwords do not match' });

    setChanging(true);
    try {
      await changePassword(email, currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordMessage({ tone: 'success', text: 'Password updated.' });
    } catch (err) {
      setPasswordMessage({ tone: 'error', text: err instanceof Error ? err.message : 'Could not change your password' });
    } finally {
      setChanging(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-4">
        <div className="w-16 h-16 rounded-full bg-gradient-to-br from-blue-500 to-blue-700 text-white flex items-center justify-center text-xl font-semibold shrink-0">
          {initials || <User className="w-7 h-7" />}
        </div>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-foreground truncate">{profile?.full_name || 'My Profile'}</h1>
          <p className="text-muted-foreground flex items-center gap-1.5 truncate">
            <Mail className="w-4 h-4 shrink-0" />
            {email}
          </p>
        </div>
      </div>

      <Section title="Access" description="Your organization and the roles assigned to you. Ask a Tenant Admin to change them." icon={<ShieldCheck className="w-5 h-5" />}>
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted-foreground mb-1">Organization</dt>
            <dd className="flex items-center gap-2 text-foreground">
              <Building2 className="w-4 h-4 text-muted-foreground" />
              {tenant?.name ?? (roles.includes('super-admin') ? 'Platform (all tenants)' : 'Not assigned')}
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted-foreground mb-1">Roles</dt>
            <dd className="flex flex-wrap gap-2">
              {roles.length === 0 && <span className="text-muted-foreground">No roles assigned</span>}
              {roles.map((role) => (
                <span key={role} className="px-2.5 py-1 rounded-full text-xs font-medium bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                  {ROLE_LABELS[role]}
                </span>
              ))}
            </dd>
          </div>
        </dl>
      </Section>

      <Section title="Personal details" description="How you appear to your team." icon={<User className="w-5 h-5" />}>
        <form onSubmit={handleSaveProfile} className="space-y-4">
          {profileMessage && <FormMessage tone={profileMessage.tone}>{profileMessage.text}</FormMessage>}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="profile-name" className="block text-sm font-medium text-foreground mb-2">Full name</label>
              <input id="profile-name" value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputClass} autoComplete="name" />
            </div>
            <div>
              <label htmlFor="profile-email" className="block text-sm font-medium text-foreground mb-2">Email</label>
              <input id="profile-email" value={email} className={inputClass} disabled />
            </div>
            <div>
              <label htmlFor="profile-phone" className="block text-sm font-medium text-foreground mb-2">Phone</label>
              <input id="profile-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} autoComplete="tel" />
            </div>
            <div>
              <label htmlFor="profile-title" className="block text-sm font-medium text-foreground mb-2">Job title</label>
              <input id="profile-title" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} className={inputClass} autoComplete="organization-title" />
            </div>
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={saving} className={buttonClass}>
              {saving ? <Spinner /> : <Save className="w-4 h-4" />}
              <span>{saving ? 'Saving...' : 'Save changes'}</span>
            </button>
          </div>
        </form>
      </Section>

      <Section title="Password" description="Confirm your current password to set a new one." icon={<KeyRound className="w-5 h-5" />}>
        <form onSubmit={handleChangePassword} className="space-y-4">
          {passwordMessage && <FormMessage tone={passwordMessage.tone}>{passwordMessage.text}</FormMessage>}
          <PasswordField id="current-password" label="Current password" value={currentPassword} onChange={setCurrentPassword} autoComplete="current-password" />
          <div className="grid gap-4 sm:grid-cols-2">
            <PasswordField id="profile-new-password" label="New password" value={newPassword} onChange={setNewPassword} autoComplete="new-password" hint="8+ characters, mixed case and a number." />
            <PasswordField id="profile-confirm-password" label="Confirm new password" value={confirmPassword} onChange={setConfirmPassword} autoComplete="new-password" />
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={changing} className={buttonClass}>
              {changing ? <Spinner /> : <KeyRound className="w-4 h-4" />}
              <span>{changing ? 'Updating...' : 'Update password'}</span>
            </button>
          </div>
        </form>
      </Section>
    </div>
  );
}
