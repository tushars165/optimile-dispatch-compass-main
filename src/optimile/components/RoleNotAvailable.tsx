import { Construction, LogOut } from "lucide-react";
import { OptiMileLogo } from "./OptiMileLogo";
import { ThemeToggle } from "./ThemeToggle";
import { RoleSwitcher } from "./AppHeader";
import { ROLE_LABELS, type AppRole } from "../auth/api";

interface RoleNotAvailableProps {
  roleId: string;
  roles: AppRole[];
  wiredRoles: AppRole[];
  onSwitchRole: (role: AppRole) => void;
  onLogout: () => void;
}

// Shown instead of a role's screens while that role is still on mock data
// (see WIRED_ROLES in auth/api.ts). Keeps the account and its role grants
// intact server-side; this is a UI gate only, lifted once the role ships.
export function RoleNotAvailable({
  roleId,
  roles,
  wiredRoles,
  onSwitchRole,
  onLogout,
}: RoleNotAvailableProps) {
  const label = ROLE_LABELS[roleId as AppRole] ?? roleId;
  const hasOtherRole = wiredRoles.length > 0;

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-blue-50 dark:from-gray-900 dark:via-gray-950 dark:to-blue-950 flex flex-col">
      <header className="bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm border-b border-gray-200 dark:border-gray-700 px-4 sm:px-6 py-3 sm:py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <OptiMileLogo size="default" />
          <div className="flex items-center gap-2">
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-16">
        <div className="max-w-lg w-full text-center">
          <div className="mx-auto mb-6 w-16 h-16 rounded-2xl bg-blue-700/10 dark:bg-blue-400/10 flex items-center justify-center">
            <Construction className="w-8 h-8 text-blue-700 dark:text-blue-400" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-gray-100 tracking-tight mb-3">
            {label} is on its way
          </h1>
          <p className="text-gray-600 dark:text-gray-400 leading-relaxed mb-8">
            This workspace is being rebuilt on live data and isn&apos;t open yet. Your account keeps{" "}
            {label} access — you&apos;ll see it here as soon as it ships.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            {hasOtherRole && (
              <RoleSwitcher
                roles={wiredRoles}
                activeRole={wiredRoles[0] ?? ""}
                onSwitchRole={onSwitchRole}
              />
            )}
            <button
              onClick={onLogout}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg border-2 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 font-medium hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Sign out
            </button>
          </div>
          {!hasOtherRole && roles.length > 1 && (
            <p className="mt-6 text-xs text-gray-500 dark:text-gray-400">
              The other roles on this account are not available yet either.
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
