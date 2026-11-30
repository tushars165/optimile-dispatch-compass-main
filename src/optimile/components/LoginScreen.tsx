// @ts-nocheck -- imported prototype code; strict-mode fixes pending
import { useState } from "react";
import { OptiMileLogo } from "./OptiMileLogo";
import { ThemeToggle } from "./ThemeToggle";
import {
  Activity,
  ChevronLeft,
  Eye,
  EyeOff,
  FileCheck,
  Lock,
  Shield,
  ShieldCheck,
  Users,
} from "lucide-react";
import { FormMessage } from "./AuthShell";
import { useAuth } from "../auth/AuthProvider";
import {
  accessBlockReason,
  fetchAccess,
  signIn,
  signInWithProvider,
  signOut,
  visibleRoles,
  type AppRole,
} from "../auth/api";

// Illustrative only — the same disclaimer the homepage preview carries.
const PREVIEW_METRICS = [
  { label: "On-time forecast", value: "96.8%" },
  { label: "Open exceptions", value: "08" },
  { label: "Decisions recorded", value: "100%" },
];

const PREVIEW_SIGNALS = [
  { title: "North hub · Route 204", detail: "Late departure · 18 min", tone: "bg-amber-400" },
  {
    title: "Central hub · Route 118",
    detail: "Driver reassignment suggested",
    tone: "bg-blue-300",
  },
  {
    title: "West hub · Route 076",
    detail: "Recovery confirmed · ETA protected",
    tone: "bg-emerald-400",
  },
];

const VALUE_POINTS = [
  { icon: Users, text: "One sign-in, every role you hold" },
  { icon: ShieldCheck, text: "Role-based access, enforced server-side" },
  { icon: FileCheck, text: "Every approval and commit kept in an audit trail" },
];

interface LoginScreenProps {
  onBack: () => void;
  // Called with the roles the account holds; the app picks which one to open
  onLoginSuccess: (roles: AppRole[]) => void;
  onForgotPassword: (email: string) => void;
  onSignUp: () => void;
}

export function LoginScreen({
  onBack,
  onLoginSuccess,
  onForgotPassword,
  onSignUp,
}: LoginScreenProps) {
  const { configured, error: sessionError } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    setError(null);
    setIsLoading(true);

    try {
      const session = await signIn(email, password, rememberMe);
      const access = await fetchAccess(session.user.id);

      const blocked = accessBlockReason(access);
      if (blocked) {
        await signOut();
        throw new Error(blocked);
      }
      // Roles still hidden from the product (see HIDDEN_ROLES) don't count as
      // access — an account holding only one of those is treated exactly like
      // an account with no role at all, so the role itself is never revealed.
      const visible = visibleRoles(access.roles);
      if (visible.length === 0) {
        await signOut();
        throw new Error(
          "No role has been assigned to this account yet. Ask your administrator for access.",
        );
      }

      onLoginSuccess(visible);
    } catch (err) {
      const text = err instanceof Error ? err.message : "Sign in failed";
      setError(/invalid login credentials/i.test(text) ? "Incorrect email or password." : text);
    } finally {
      setIsLoading(false);
    }
  };

  const handleProvider = async (provider: "google" | "azure") => {
    setError(null);
    try {
      await signInWithProvider(provider);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Single sign-on is not available");
    }
  };

  return (
    <div className="min-h-screen flex bg-background">
      {/* LEFT PANEL - Brand & live-preview card (40%) */}
      <div className="hidden lg:flex lg:w-[40%] relative overflow-hidden bg-gradient-to-br from-blue-700 to-blue-900 dark:from-blue-900 dark:to-gray-950">
        {/* Ambient depth, same treatment as the homepage's closing section */}
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute -top-24 -right-20 w-80 h-80 bg-white/10 rounded-full blur-3xl" />
          <div className="absolute -bottom-28 -left-24 w-96 h-96 bg-teal-300/10 rounded-full blur-3xl" />
        </div>

        <div className="relative z-10 flex flex-col justify-center px-12 py-16 w-full max-w-md mx-auto">
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-blue-100">
            <Activity className="h-3.5 w-3.5" />
            Last-mile operations control tower
          </div>

          <h2 className="mt-6 text-3xl font-bold leading-tight text-white">
            One workspace. Every role you hold.
          </h2>
          <p className="mt-4 text-blue-100 leading-relaxed">
            Sign in once. Dispatch, fleet, and operations leaders each see exactly what their role
            needs — and can switch between roles from the header if they hold more than one.
          </p>

          {/* Compact preview card, same visual language as the homepage's control tower preview */}
          <div className="mt-8 rounded-2xl border border-white/10 bg-white dark:bg-gray-900 p-5 shadow-xl">
            <div className="grid grid-cols-3 gap-3">
              {PREVIEW_METRICS.map((metric) => (
                <div key={metric.label}>
                  <p className="text-lg font-semibold tracking-tight text-gray-950 dark:text-white">
                    {metric.value}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-gray-500 dark:text-gray-400">
                    {metric.label}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-4 divide-y divide-gray-100 dark:divide-gray-800 border-t border-gray-100 dark:border-gray-800">
              {PREVIEW_SIGNALS.map((signal) => (
                <div key={signal.title} className="flex items-center gap-3 py-2.5">
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${signal.tone}`} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-gray-800 dark:text-gray-200">
                      {signal.title}
                    </p>
                    <p className="truncate text-[11px] text-gray-500 dark:text-gray-400">
                      {signal.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <p className="mt-2 text-[11px] text-blue-200/70">
            Preview uses illustrative sample data.
          </p>

          <ul className="mt-8 space-y-3">
            {VALUE_POINTS.map((point) => (
              <li key={point.text} className="flex items-center gap-3 text-sm text-blue-50">
                <point.icon className="h-4 w-4 shrink-0 text-blue-200" />
                {point.text}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* RIGHT PANEL - Login Form (60%) */}
      <div className="w-full lg:w-[60%] bg-white dark:bg-gray-900 flex flex-col">
        {/* Header with logo and theme dropdown */}
        <header className="border-b border-gray-200 dark:border-gray-700 px-4 sm:px-6 lg:px-8 py-6 flex items-center justify-between">
          <OptiMileLogo size="default" />
          <ThemeToggle />
        </header>

        {/* Main login form */}
        <main className="flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-8 py-12">
          <div className="w-full max-w-md">
            {/* Welcome header */}
            <div className="mb-8">
              <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100 mb-2">
                Welcome back
              </h1>
              <p className="text-gray-600 dark:text-gray-400">
                Sign in to your account to continue
              </p>
            </div>

            {/* Login Form */}
            <form onSubmit={handleSubmit} className="space-y-5">
              {!configured && (
                <FormMessage tone="error">
                  Authentication is not configured. Set VITE_SUPABASE_URL and
                  VITE_SUPABASE_PUBLISHABLE_KEY in .env and restart the dev server.
                </FormMessage>
              )}
              {(error || sessionError) && (
                <FormMessage tone="error">{error || sessionError}</FormMessage>
              )}
              {/* Email Field */}
              <div>
                <label
                  htmlFor="email"
                  className="block text-sm font-medium text-gray-900 dark:text-gray-100 mb-2"
                >
                  Email Address
                </label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-4 py-3 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 dark:text-gray-100 focus:border-blue-500 dark:focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900 focus:outline-none text-gray-900 transition-all"
                  placeholder="your.email@company.com"
                  autoComplete="email"
                  required
                />
              </div>

              {/* Password Field */}
              <div>
                <label
                  htmlFor="password"
                  className="block text-sm font-medium text-gray-900 dark:text-gray-100 mb-2"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-4 py-3 pr-12 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 dark:text-gray-100 focus:border-blue-500 dark:focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900 focus:outline-none text-gray-900 transition-all"
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors p-1"
                    tabIndex={-1}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              {/* Remember Me */}
              <div className="flex items-center justify-between">
                <div className="flex items-center">
                  <input
                    id="remember-me"
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 text-blue-600 border-gray-300 dark:border-gray-600 rounded focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900 dark:bg-gray-800"
                  />
                  <label
                    htmlFor="remember-me"
                    className="ml-2 text-sm text-gray-700 dark:text-gray-300"
                  >
                    Remember me
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() => onForgotPassword(email)}
                  className="text-sm text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 font-medium transition-colors"
                >
                  Forgot password?
                </button>
              </div>

              {/* Login Button */}
              <button
                type="submit"
                disabled={isLoading || !configured}
                className={`w-full py-3 px-4 rounded-lg transition-all duration-200 flex items-center justify-center gap-2 font-medium ${
                  isLoading
                    ? "bg-gray-400 dark:bg-gray-600 cursor-not-allowed"
                    : "bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 shadow-sm hover:shadow-md"
                } text-white`}
              >
                {isLoading ? (
                  <>
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-5 h-5" />
                    <span>Sign In</span>
                  </>
                )}
              </button>

              {/* SSO Divider */}
              <div className="relative my-6">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-gray-300 dark:border-gray-600"></div>
                </div>
                <div className="relative flex justify-center text-sm">
                  <span className="px-4 bg-white dark:bg-gray-900 text-gray-500 dark:text-gray-400">
                    Or continue with
                  </span>
                </div>
              </div>

              {/* SSO Options */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => handleProvider("google")}
                  disabled={!configured}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                >
                  <svg className="w-5 h-5" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                  <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    Google
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleProvider("azure")}
                  disabled={!configured}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                >
                  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="#00A4EF">
                    <path d="M11.4 24H0V12.6h11.4V24zM24 24H12.6V12.6H24V24zM11.4 11.4H0V0h11.4v11.4zm12.6 0H12.6V0H24v11.4z" />
                  </svg>
                  <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    Microsoft
                  </span>
                </button>
              </div>
            </form>

            {/* Footer links */}
            <div className="mt-8 flex items-center justify-between text-sm">
              <button
                onClick={onSignUp}
                className="text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 font-medium transition-colors"
              >
                Create an organization
              </button>
              <button
                onClick={onBack}
                className="flex items-center gap-1 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Back to home</span>
              </button>
            </div>

            {/* Security notice */}
            <div className="mt-8 flex items-center justify-center gap-2 text-xs text-gray-500 dark:text-gray-400">
              <Shield className="w-4 h-4 text-green-600 dark:text-green-400" />
              <span>Secure encrypted connection</span>
            </div>
          </div>
        </main>

        {/* Footer */}
        <footer className="border-t border-gray-200 dark:border-gray-700 px-4 sm:px-6 lg:px-8 py-4">
          <p className="text-center text-xs text-gray-500 dark:text-gray-400">
            © 2025 OptiMile. All rights reserved. Unauthorized access is prohibited.
          </p>
        </footer>
      </div>
    </div>
  );
}
