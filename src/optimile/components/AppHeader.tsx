import { Check, ChevronDown, Menu, UserCog } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ROLE_LABELS, type AppRole } from "../auth/api";
import { OptiMileLogo } from "./OptiMileLogo";

interface RoleSwitcherProps {
  roles: AppRole[];
  activeRole: string;
  onSwitchRole: (role: AppRole) => void;
}

// Shows the active role; a dropdown to change it when the account holds several.
export function RoleSwitcher({ roles, activeRole, onSwitchRole }: RoleSwitcherProps) {
  const label = ROLE_LABELS[activeRole as AppRole] ?? activeRole;

  if (roles.length < 2) {
    return (
      <span className="inline-flex items-center gap-2 px-3 py-1.5 text-sm text-muted-foreground">
        <UserCog className="w-4 h-4" />
        {label}
      </span>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border bg-card text-sm font-medium text-foreground hover:bg-accent transition-colors"
        aria-label={`Current role: ${label}. Change role`}
      >
        <UserCog className="w-4 h-4 text-muted-foreground" />
        <span className="whitespace-nowrap">{label}</span>
        <ChevronDown className="w-4 h-4 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[13rem]">
        <DropdownMenuLabel>Switch role</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {roles.map((role) => (
          <DropdownMenuItem
            key={role}
            onSelect={() => role !== activeRole && onSwitchRole(role)}
            className="flex items-center justify-between gap-3"
          >
            {ROLE_LABELS[role]}
            {role === activeRole && <Check className="w-4 h-4" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

interface AppHeaderProps extends RoleSwitcherProps {
  onMenuClick: () => void;
}

// Top bar of every signed-in workspace: menu button and logo on small screens,
// role indicator / switcher on all screens.
export function AppHeader({ onMenuClick, ...switcher }: AppHeaderProps) {
  return (
    <div className="flex items-center gap-3 px-4 py-2.5 border-b border-border bg-card shrink-0">
      <button
        onClick={onMenuClick}
        className="lg:hidden p-2 -ml-2 rounded-lg text-foreground hover:bg-accent transition-colors"
        aria-label="Open navigation menu"
      >
        <Menu className="w-5 h-5" />
      </button>
      <div className="lg:hidden">
        <OptiMileLogo size="sm" />
      </div>
      <div className="ml-auto">
        <RoleSwitcher {...switcher} />
      </div>
    </div>
  );
}
