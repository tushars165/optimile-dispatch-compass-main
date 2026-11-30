import { useState } from 'react';
import { Building2, ChevronLeft, UserPlus } from 'lucide-react';
import { AuthShell, FormMessage, PasswordField, Spinner, inputClass, primaryButtonClass } from './AuthShell';
import { signUpOrganization, validatePassword } from '../auth/api';

interface SignUpScreenProps {
  onBackToLogin: () => void;
}

export function SignUpScreen({ onBackToLogin }: SignUpScreenProps) {
  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const problem = validatePassword(password);
    if (problem) return setError(problem);

    setIsLoading(true);
    try {
      const result = await signUpOrganization({ fullName, companyName, email, password });
      // With email confirmation off, the session is live and App routes to the tenant dashboard.
      if (result.needsConfirmation) setNeedsConfirmation(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create your account');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthShell
      icon={<Building2 className="w-6 h-6" />}
      title="Create your organization"
      subtitle="Start an OptiMile workspace. You'll be its Tenant Admin and can invite your team after signing in."
      footer={
        <button
          onClick={onBackToLogin}
          className="flex items-center gap-1 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200 transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Already have an account? Sign in</span>
        </button>
      }
    >
      {needsConfirmation ? (
        <FormMessage tone="success">
          Check <strong>{email}</strong> for a confirmation link. Once confirmed, sign in as Tenant Admin.
        </FormMessage>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <FormMessage tone="error">{error}</FormMessage>}
          <div>
            <label htmlFor="signup-name" className="block text-sm font-medium text-gray-900 dark:text-gray-100 mb-2">
              Full name
            </label>
            <input id="signup-name" value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputClass} autoComplete="name" required />
          </div>
          <div>
            <label htmlFor="signup-company" className="block text-sm font-medium text-gray-900 dark:text-gray-100 mb-2">
              Company name
            </label>
            <input id="signup-company" value={companyName} onChange={(e) => setCompanyName(e.target.value)} className={inputClass} autoComplete="organization" minLength={2} required />
          </div>
          <div>
            <label htmlFor="signup-email" className="block text-sm font-medium text-gray-900 dark:text-gray-100 mb-2">
              Work email
            </label>
            <input id="signup-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} placeholder="your.email@company.com" autoComplete="email" required />
          </div>
          <PasswordField
            id="signup-password"
            label="Password"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
            hint="At least 8 characters with upper and lower case letters and a number."
          />
          <button type="submit" disabled={isLoading} className={`${primaryButtonClass} mt-2`}>
            {isLoading ? <Spinner /> : <UserPlus className="w-5 h-5" />}
            <span>{isLoading ? 'Creating workspace...' : 'Create workspace'}</span>
          </button>
        </form>
      )}
    </AuthShell>
  );
}
