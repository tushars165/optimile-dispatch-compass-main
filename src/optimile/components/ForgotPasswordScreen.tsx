import { useState } from 'react';
import { ChevronLeft, KeyRound, Mail } from 'lucide-react';
import { AuthShell, FormMessage, Spinner, inputClass, primaryButtonClass } from './AuthShell';
import { requestPasswordReset } from '../auth/api';

interface ForgotPasswordScreenProps {
  initialEmail?: string;
  onBackToLogin: () => void;
}

export function ForgotPasswordScreen({ initialEmail = '', onBackToLogin }: ForgotPasswordScreenProps) {
  const [email, setEmail] = useState(initialEmail);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      await requestPasswordReset(email);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the reset email');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthShell
      icon={<KeyRound className="w-6 h-6" />}
      title="Forgot your password?"
      subtitle="Enter the email you sign in with and we'll send you a link to reset your password."
      footer={
        <button
          onClick={onBackToLogin}
          className="flex items-center gap-1 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200 transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Back to sign in</span>
        </button>
      }
    >
      {sent ? (
        // Same message whether or not the account exists, so the form can't be used to probe emails
        <FormMessage tone="success">
          If an account exists for <strong>{email}</strong>, a reset link is on its way. The link expires in one hour.
        </FormMessage>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {error && <FormMessage tone="error">{error}</FormMessage>}
          <div>
            <label htmlFor="reset-email" className="block text-sm font-medium text-gray-900 dark:text-gray-100 mb-2">
              Email Address
            </label>
            <input
              id="reset-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass}
              placeholder="your.email@company.com"
              autoComplete="email"
              required
            />
          </div>
          <button type="submit" disabled={isLoading} className={primaryButtonClass}>
            {isLoading ? <Spinner /> : <Mail className="w-5 h-5" />}
            <span>{isLoading ? 'Sending...' : 'Send reset link'}</span>
          </button>
        </form>
      )}
    </AuthShell>
  );
}
