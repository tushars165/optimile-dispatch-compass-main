import {
  LayoutDashboard,
  Truck,
  MapPin,
  Package,
  Users,
  AlertTriangle,
  Navigation,
  Activity,
  ArrowUpCircle,
  LogOut,
  Radio,
  X,
  UserCircle
} from 'lucide-react';
import { OptiMileLogo } from './OptiMileLogo';
import { useEffect, useState } from 'react';
import { useOpsSnapshot } from '../api/useOpsSnapshot';
import { listCommits } from '../api/operations';

interface NavigationItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  badge?: number | undefined;
  description?: string;
}

interface NavigationSidebarProps {
  activeScreen: string;
  onNavigate: (screen: string) => void;
  onLogout: () => void;
  isOpen?: boolean;
  onClose?: () => void;
}

export function NavigationSidebar({ activeScreen, onNavigate, onLogout, isOpen = false, onClose }: NavigationSidebarProps) {
  // live badge counts: VIP at risk, routes needing attention, open alerts, executions in flight
  const { snapshot } = useOpsSnapshot();
  const [executions, setExecutions] = useState(0);
  useEffect(() => {
    listCommits()
      .then((c) => setExecutions(c.filter((x) => x.status === 'in-progress' || x.status === 'partially-failed').length))
      .catch(() => setExecutions(0));
  }, [snapshot?.loadedAt]);
  const counts = {
    vip: (snapshot?.deliveries ?? []).filter((d) => d.priority === 'vip' && (d.stop.atRisk || d.stop.breached)).length || undefined,
    routes: (snapshot?.routes ?? []).filter((r) => r.health !== 'On Track').length || undefined,
    alerts: (snapshot?.alerts ?? []).length || undefined,
    executions: executions || undefined,
  };
  const navigationItems: NavigationItem[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: <LayoutDashboard className="w-5 h-5" />
    },
    {
      id: 'vip-deliveries',
      label: 'VIP Deliveries',
      icon: <Truck className="w-5 h-5" />,
      badge: counts.vip,
      description: 'High-value & contract-critical'
    },
    {
      id: 'routes',
      label: 'Routes',
      icon: <MapPin className="w-5 h-5" />,
      badge: counts.routes
    },
    {
      id: 'alerts',
      label: 'Alerts & Exceptions',
      icon: <AlertTriangle className="w-5 h-5" />,
      badge: counts.alerts
    },
    {
      id: 'recovery-entry',
      label: 'Recovery/Interventions',
      icon: <Navigation className="w-5 h-5" />,
      description: 'In-day recovery planning'
    },
    {
      id: 'escalation-request',
      label: 'Escalation Request',
      icon: <ArrowUpCircle className="w-5 h-5" />,
      description: 'Management approval requests'
    },
    {
      id: 'execution-monitor',
      label: 'Execution Monitor',
      icon: <Activity className="w-5 h-5" />,
      badge: counts.executions,
      description: 'Live post-commit tracking'
    },
    {
      id: 'deliveries',
      label: 'Deliveries/Stops',
      icon: <Package className="w-5 h-5" />,
      description: 'Stop-level lookup and status'
    },
    {
      id: 'drivers',
      label: 'Drivers',
      icon: <Users className="w-5 h-5" />,
      description: 'Capacity & feasibility analysis'
    }
  ];

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-40 lg:hidden"
          onClick={onClose}
        />
      )}
      <aside
        className={`w-64 bg-card border-r border-border flex flex-col h-screen fixed inset-y-0 left-0 z-50 shadow-sm transition-transform duration-200 ease-in-out lg:sticky lg:top-0 lg:translate-x-0 lg:z-auto lg:shadow-sm ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
      {/* Brand Header */}
      <div className="p-6 border-b border-border relative">
        <button
          onClick={onClose}
          className="lg:hidden absolute top-4 right-4 p-1 rounded-lg text-muted-foreground hover:bg-accent"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
        <div className="mb-4 pr-8 lg:pr-0">
          <OptiMileLogo size="default" />
        </div>

        {/* Role Badge */}
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 flex items-center gap-2">
          <Radio className="w-4 h-4 text-amber-600" />
          <span className="text-amber-900 text-sm">Dispatch Manager</span>
        </div>
      </div>

      {/* Navigation Items */}
      <nav className="flex-1 px-3 py-4 space-y-1 ">
        {navigationItems.map((item) => {
          const isActive = activeScreen === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-lg transition-all duration-200 ${
                isActive
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-foreground hover:bg-accent hover:text-accent-foreground'
              }`}
            >
              <div className="flex items-center gap-3">
                {item.icon}
                <span className="text-sm">{item.label}</span>
              </div>
              {item.badge && (
                <span className={`px-2 py-0.5 rounded-full text-xs ${
                  isActive 
                    ? 'bg-blue-700 text-white' 
                    : 'bg-red-500 text-white'
                }`}>
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer */}
      <div className="p-4 border-t border-border">
        <button
          onClick={() => onNavigate('profile')}
          className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-foreground hover:bg-accent hover:text-accent-foreground transition-all duration-200${activeScreen === 'profile' ? ' bg-accent text-accent-foreground' : ''}`}
        >
          <UserCircle className="w-5 h-5" />
          <span className="text-sm">My Profile</span>
        </button>
        <button className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-foreground hover:bg-accent hover:text-accent-foreground transition-all duration-200" onClick={onLogout}>
          <LogOut className="w-5 h-5" />
          <span className="text-sm">Log Out</span>
        </button>
      </div>
      </aside>
    </>
  );
}