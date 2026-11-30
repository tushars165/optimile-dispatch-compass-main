import { useEffect, useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { AuthShell, FormMessage, PasswordField, Spinner, primaryButtonClass } from './AuthShell';
import { supabase } from '@/integrations/supabase/client';
import { updatePassword, validatePassword } from '../auth/api';

interface ResetPasswordScreenProps {
  // invited users land here to choose their first password
  mode?: 'reset' | 'invite';
  onDone: () => void;
}

export function ResetPasswordScreen({ mode = 'reset', onDone }: ResetPasswordScreenProps) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [linkState, setLinkState] = useState<'checking' | 'ready' | 'invalid'>('checking');

  useEffect(() => {
    // The recovery / invite link signs the user in via the URL; supabase-js
    // picks that up on load and reports it here.
    const hashError = new URLSearchParams(window.location.hash.slice(1)).get('error_description');
    if (hashError) {
      setError(hashError.replace(/\+/g, ' '));
      setLinkState('invalid');
      return;
    }

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (session && (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN' || event === 'INITIAL_SESSION')) {
        setLinkState('ready');
      }
    });
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setLinkState('ready');
    });
    const timeout = setTimeout(() => setLinkState((s) => (s === 'checking' ? 'invalid' : s)), 4000);
    return () => {
      listener.subscription.unsubscribe();
      clearTimeout(timeout);
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const problem = validatePassword(password);
    if (problem) return setError(problem);
    if (password !== confirm) return setError('Passwords do not match');

    setIsLoading(true);
    try {
      await updatePassword(password);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update your password');
    } finally {
      setIsLoading(false);
    }
  };

  const isInvite = mode === 'invite';

  return (
    <AuthShell
      icon={<ShieldCheck className="w-6 h-6" />}
      title={isInvite ? 'Set up your password' : 'Choose a new password'}
      subtitle={
        isInvite
          ? "You've been invited to OptiMile. Create a password to activate your account."
          : 'Your new password must be different from the one you used before.'
      }
    >
      {done ? (
        <div className="space-y-5">
          <FormMessage tone="success">
            {isInvite ? 'Your account is ready.' : 'Your password has been updated.'}
          </FormMessage>
          <button onClick={onDone} className={primaryButtonClass}>
            Continue to OptiMile
          </button>
        </div>
      ) : linkState === 'invalid' ? (
        <div className="space-y-5">
          <FormMessage tone="error">
            {error ?? 'This link is invalid or has expired.'} Request a new one from the sign-in page.
          </FormMessage>
          <button onClick={onDone} className={primaryButtonClass}>
            Back to sign in
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {error && <FormMessage tone="error">{error}</FormMessage>}
          <PasswordField
            id="new-password"
            label="New password"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
            placeholder="Enter a new password"
            hint="At least 8 characters with upper and lower case letters and a number."
          />
          <PasswordField
            id="confirm-password"
            label="Confirm password"
            value={confirm}
            onChange={setConfirm}
            autoComplete="new-password"
            placeholder="Re-enter the new password"
          />
          <button type="submit" disabled={isLoading || linkState !== 'ready'} className={primaryButtonClass}>
            {isLoading || linkState === 'checking' ? <Spinner /> : <Lock className="w-5 h-5" />}
            <span>
              {linkState === 'checking' ? 'Verifying link...' : isLoading ? 'Saving...' : isInvite ? 'Activate account' : 'Update password'}
            </span>
          </button>
        </form>
      )}
    </AuthShell>
  );
}
