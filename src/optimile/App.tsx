// @ts-nocheck -- imported prototype code; strict-mode fixes pending
import { useEffect, useRef, useState } from "react";
import { ThemeProvider } from "./components/ThemeProvider";
import { AuthProvider, useAuth } from "./auth/AuthProvider";
import { isWiredRole, primaryRole, primaryWiredRole, visibleRoles, type AppRole } from "./auth/api";
import { getActiveRecoveryId, startRecovery } from "./api/operations";
import { ForgotPasswordScreen } from "./components/ForgotPasswordScreen";
import { SignUpScreen } from "./components/SignUpScreen";
import { ProfileScreen } from "./components/ProfileScreen";
import { UserAccessManagement } from "./components/UserAccessManagement";
import { AppHeader, RoleSwitcher } from "./components/AppHeader";
import { RoleNotAvailable } from "./components/RoleNotAvailable";
import { Homepage } from "./components/Homepage";
import { LoginScreen } from "./components/LoginScreen";
import { OperationsDashboard } from "./components/OperationsDashboard";
import { RiskFocusView } from "./components/RiskFocusView";
import { RoutesListScreen } from "./components/RoutesListScreen";
import { RouteDetailScreen } from "./components/RouteDetailScreen";
import { RouteMapView } from "./components/RouteMapView";
import { DriversOverviewScreen } from "./components/DriversOverviewScreen";
import { DriverDetailScreen } from "./components/DriverDetailScreen";
import { DriverAvailabilityTimeline } from "./components/DriverAvailabilityTimeline";
import { DriverImpactPreview } from "./components/DriverImpactPreview";
import { DeliveriesListScreen } from "./components/DeliveriesListScreen";
import { DeliveryDetailScreen } from "./components/DeliveryDetailScreen";
import { VIPDeliveriesView } from "./components/VIPDeliveriesView";
import { VIPDeliveryDetail } from "./components/VIPDeliveryDetail";
import { AlertsQueueScreen } from "./components/AlertsQueueScreen";
import { AlertDetailScreen } from "./components/AlertDetailScreen";
import { AlertHistoryScreen } from "./components/AlertHistoryScreen";
import { RecoveryEntryContext } from "./components/RecoveryEntryContext";
import { RecoveryOptionBuilder } from "./components/RecoveryOptionBuilder";
import { ImpactReview } from "./components/ImpactReview";
import { CommitReview } from "./components/CommitReview";
import { PostCommitConfirmation } from "./components/PostCommitConfirmation";
import { EscalationRequest } from "./components/EscalationRequest";
import { EscalationStatus } from "./components/EscalationStatus";
import { ExecutionMonitor } from "./components/ExecutionMonitor";
import { ExecutionDetail } from "./components/ExecutionDetail";
import { ExecutionOutcome } from "./components/ExecutionOutcome";
import { NavigationSidebar } from "./components/NavigationSidebar";
import { OperationsManagerSidebar } from "./components/OperationsManagerSidebar";
import { OperationsManagerDashboard } from "./components/OperationsManagerDashboard";
import { EscalationQueue } from "./components/EscalationQueue";
import { EscalationReview } from "./components/EscalationReview";
import { SLARiskOversight } from "./components/SLARiskOversight";
import { ExecutionOversight } from "./components/ExecutionOversight";
import { OperationsOutcomes } from "./components/OperationsOutcomes";
import { OperationsAudit } from "./components/OperationsAudit";
import { FleetSupervisorDashboard } from "./components/FleetSupervisorDashboard";
import { FleetSupervisorSidebar } from "./components/FleetSupervisorSidebar";
import { FleetDriversManagement } from "./components/FleetDriversManagement";
import { FleetVehiclesManagement } from "./components/FleetVehiclesManagement";
import { FleetCapacitySignals } from "./components/FleetCapacitySignals";
import { FleetExceptions } from "./components/FleetExceptions";
import { FleetActivityLog } from "./components/FleetActivityLog";
// Driver imports
import { DriverMobileApp } from "./components/DriverMobileApp";
import { DriverTodaysWork } from "./components/DriverTodaysWork";
import { DriverIssueReporting } from "./components/DriverIssueReporting";
import { DriverProfile } from "./components/DriverProfile";
// Tenant Admin imports
import { TenantAdminSidebar } from "./components/TenantAdminSidebar";
import { TenantAdminFirstLogin } from "./components/TenantAdminFirstLogin";
import { TenantCompanySettings } from "./components/TenantCompanySettings";
import { TenantRolesModule } from "./components/TenantRolesModule";
import { TenantSettings } from "./components/TenantSettings";
import { TenantDashboard } from "./components/TenantDashboard";
import { TenantSupportModule } from "./components/TenantSupportModule";
import { TenantActivityLog } from "./components/TenantActivityLog";
// Super Admin imports
import { SuperAdminSidebar } from "./components/SuperAdminSidebar";
import { SuperAdminDashboard } from "./components/SuperAdminDashboard";
import { SuperAdminTenants } from "./components/SuperAdminTenants";
import { SuperAdminAddTenant } from "./components/SuperAdminAddTenant";
import { SuperAdminSubscriptions } from "./components/SuperAdminSubscriptions";
import { SuperAdminSupport } from "./components/SuperAdminSupport";
import { SuperAdminSettings } from "./components/SuperAdminSettings";

type Screen =
  | "home"
  | "login"
  | "dashboard"
  | "risk-focus"
  | "routes"
  | "route-detail"
  | "route-map"
  | "drivers"
  | "driver-detail"
  | "driver-timeline"
  | "driver-impact"
  | "deliveries"
  | "delivery-detail"
  | "vip-deliveries"
  | "vip-delivery-detail"
  | "alerts"
  | "alert-detail"
  | "alert-history"
  | "recovery-entry"
  | "recovery-builder"
  | "impact-review"
  | "commit-review"
  | "post-commit"
  | "escalation-request"
  | "escalation-status"
  | "execution-monitor"
  | "execution-detail"
  | "execution-outcome"
  | "ops-dashboard"
  | "ops-escalations"
  | "ops-escalation-review"
  | "ops-sla-risk"
  | "ops-execution"
  | "ops-outcomes"
  | "ops-audit"
  | "fleet-dashboard"
  | "fleet-drivers"
  | "fleet-vehicles"
  | "fleet-capacity"
  | "fleet-exceptions"
  | "fleet-activity"
  | "tenant-first-login"
  | "tenant-setup-tracker"
  | "tenant-blocked-dashboard"
  | "tenant-dashboard"
  | "tenant-settings"
  | "tenant-roles"
  | "tenant-users"
  | "tenant-activity"
  | "tenant-operations"
  | "tenant-integrations"
  | "tenant-notifications"
  | "tenant-privacy"
  | "tenant-audit"
  | "tenant-support"
  | "superadmin-dashboard"
  | "superadmin-tenants"
  | "superadmin-add-tenant"
  | "superadmin-subscriptions"
  | "superadmin-support"
  | "superadmin-settings";

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ThemeProvider>
  );
}

// Screens reachable without a session
const PUBLIC_SCREENS = ["home", "login", "forgot-password", "signup"];

// Last role used on this device, so a reload or a new sign-in reopens it
const ACTIVE_ROLE_KEY = "optimile.activeRole";

function rememberedRole(): string | null {
  try {
    return localStorage.getItem(ACTIVE_ROLE_KEY);
  } catch {
    return null;
  }
}

function rememberRole(role: string | null) {
  try {
    if (role) localStorage.setItem(ACTIVE_ROLE_KEY, role);
    else localStorage.removeItem(ACTIVE_ROLE_KEY);
  } catch {
    // storage unavailable (private mode); the role just isn't remembered
  }
}

function AppContent() {
  const auth = useAuth();
  const [resetEmail, setResetEmail] = useState("");
  const [focusTenantId, setFocusTenantId] = useState<string | null>(null);
  const [tenantCreationNotice, setTenantCreationNotice] = useState(false);

  // State management
  const [currentScreen, setCurrentScreen] = useState<string>("home");
  const [selectedRole, setSelectedRole] = useState<string | null>(null);
  const [tenantSetupComplete, setTenantSetupComplete] = useState(false);

  // Screen-specific state
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null);
  const [selectedDeliveryId, setSelectedDeliveryId] = useState<string | null>(null);
  const [selectedAlertId, setSelectedAlertId] = useState<string | null>(null);
  const [selectedRecoveryId, setSelectedRecoveryId] = useState<string | null>(null);
  const [selectedExecutionId, setSelectedExecutionId] = useState<string | null>(null);
  const [selectedEscalationId, setSelectedEscalationId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [opsNotice, setOpsNotice] = useState<string | null>(null);

  const handleGetStarted = () => {
    setCurrentScreen("login");
  };

  // Role to open for an account: the one last used here if it's still held and
  // wired up; otherwise the highest-priority wired role. An account holding
  // only roles that aren't wired yet (see WIRED_ROLES) falls back to its
  // top role so RoleNotAvailable can name it, even though it can't be opened.
  const landingRole = (roles: AppRole[]) => {
    const remembered = rememberedRole();
    if (remembered && isWiredRole(remembered) && roles.includes(remembered as AppRole)) {
      return remembered as AppRole;
    }
    return primaryWiredRole(roles) ?? primaryRole(roles);
  };

  const handleLoginSuccess = (authenticatedRoleId: string) => {
    setSelectedRole(authenticatedRoleId);
    rememberRole(authenticatedRoleId);

    // Route to appropriate dashboard based on authenticated role
    if (authenticatedRoleId === "operations-manager") {
      setCurrentScreen("ops-dashboard");
    } else if (authenticatedRoleId === "fleet-supervisor") {
      setCurrentScreen("fleet-dashboard");
    } else if (authenticatedRoleId === "driver") {
      setCurrentScreen("driver-mobile");
    } else if (authenticatedRoleId === "tenant-admin") {
      if (tenantSetupComplete) {
        setCurrentScreen("tenant-dashboard");
      } else {
        setCurrentScreen("tenant-first-login");
      }
    } else if (authenticatedRoleId === "super-admin") {
      setCurrentScreen("superadmin-dashboard");
    } else {
      setCurrentScreen("dashboard");
    }
  };

  const handleLogout = async () => {
    try {
      await auth.signOut();
    } catch (err) {
      console.error("Sign out failed", err);
    }
    hadSession.current = false;
    // Reset all state
    setCurrentScreen("login");
    setSelectedRole(null);
    setTenantSetupComplete(false);
  };

  // Header role dropdown: open the chosen role's workspace from its home screen
  const handleSwitchRole = (role: AppRole) => {
    setSidebarOpen(false);
    setFocusTenantId(null);
    setSelectedRouteId(null);
    setSelectedDriverId(null);
    setSelectedDeliveryId(null);
    setSelectedAlertId(null);
    setSelectedRecoveryId(null);
    setSelectedExecutionId(null);
    setSelectedEscalationId(null);
    handleLoginSuccess(role);
  };

  const hadSession = useRef(false);
  useEffect(() => {
    if (auth.loading) return;
    if (auth.session) hadSession.current = true;
    // Hidden roles (HIDDEN_ROLES in auth/api.ts) never count toward access here
    // either, so a reload can't reveal one that sign-in already turned away.
    const visible = visibleRoles(auth.roles);
    if (auth.session && visible.length > 0) {
      // Live session on a public screen: page reload, OAuth / email-confirmation
      // redirect, or a fresh sign-up. The login screen does its own role check.
      if (PUBLIC_SCREENS.includes(currentScreen) && currentScreen !== "login") {
        handleLoginSuccess(landingRole(visible));
      } else if (selectedRole && !visible.includes(selectedRole)) {
        // The active role was revoked while signed in
        handleSwitchRole(landingRole(visible));
      }
    } else if (!auth.session && hadSession.current && !PUBLIC_SCREENS.includes(currentScreen)) {
      // Session ended (expired, signed out in another tab). Only after a session
      // existed, so a sign-in whose session state lands a moment late isn't bounced.
      hadSession.current = false;
      setCurrentScreen("login");
      setSelectedRole(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.loading, auth.session, auth.roles, currentScreen]);

  const handleNavigateToRiskFocus = () => {
    setCurrentScreen("risk-focus");
  };

  const handleBackToDashboard = () => {
    setCurrentScreen("dashboard");
  };

  const handleNavigate = (screen: string) => {
    setCurrentScreen(screen as Screen);
    setOpsNotice(null);
    setFocusTenantId(null);
    setTenantCreationNotice(false);
    setSidebarOpen(false);
  };

  const handleRouteClick = (routeId: string) => {
    setSelectedRouteId(routeId);
    setCurrentScreen("route-detail");
  };

  const handleBackToRoutes = () => {
    setCurrentScreen("routes");
    setSelectedRouteId(null);
  };

  const handleOpenRouteMap = () => {
    setCurrentScreen("route-map");
  };

  const handleBackToRouteDetail = () => {
    setCurrentScreen("route-detail");
  };

  const handleDriverClick = (driverId: string) => {
    setSelectedDriverId(driverId);
    setCurrentScreen("driver-detail");
  };

  const handleBackToDrivers = () => {
    setCurrentScreen("drivers");
    setSelectedDriverId(null);
  };

  const handleOpenDriverTimeline = () => {
    setCurrentScreen("driver-timeline");
  };

  const handleBackToDriverDetail = () => {
    setCurrentScreen("driver-detail");
  };

  const handleOpenDriverImpactPreview = () => {
    setCurrentScreen("driver-impact");
  };

  const handleBackToDriverTimeline = () => {
    setCurrentScreen("driver-timeline");
  };

  const handleSelectDelivery = (deliveryId: string) => {
    setSelectedDeliveryId(deliveryId);
    setCurrentScreen("delivery-detail");
  };

  const handleSelectVIPDelivery = (deliveryId: string) => {
    setSelectedDeliveryId(deliveryId);
    setCurrentScreen("vip-delivery-detail");
  };

  const handleBackToDeliveries = () => {
    setCurrentScreen("deliveries");
    setSelectedDeliveryId(null);
  };

  const handleBackToVIPDeliveries = () => {
    setCurrentScreen("vip-deliveries");
    setSelectedDeliveryId(null);
  };

  const handleNavigateToVIPDeliveries = () => {
    setCurrentScreen("vip-deliveries");
  };

  const handleNavigateToAlerts = () => {
    setCurrentScreen("alerts");
  };

  const handleSelectAlert = (alertId: string) => {
    setSelectedAlertId(alertId);
    setCurrentScreen("alert-detail");
  };

  const handleBackToAlerts = () => {
    setCurrentScreen("alerts");
    setSelectedAlertId(null);
  };

  const handleNavigateToAlertHistory = () => {
    setCurrentScreen("alert-history");
  };

  const handleNavigateToRecoveryEntry = () => {
    setCurrentScreen("recovery-entry");
  };

  const handleNavigateToRecoveryBuilder = () => {
    setCurrentScreen("recovery-builder");
  };

  const handleNavigateToImpactReview = () => {
    setCurrentScreen("impact-review");
  };

  const handleNavigateToCommitReview = () => {
    setCurrentScreen("commit-review");
  };

  const handleNavigateToEscalationRequest = () => {
    setCurrentScreen("escalation-request");
  };

  const handleNavigateToEscalationStatus = () => {
    setCurrentScreen("escalation-status");
  };

  const handleNavigateToExecutionMonitor = () => {
    setCurrentScreen("execution-monitor");
  };

  const handleNavigateToExecutionDetail = () => {
    setCurrentScreen("execution-detail");
  };

  const handleNavigateToExecutionOutcome = () => {
    setCurrentScreen("execution-outcome");
  };

  // ---- dispatch: real recovery / execution ids --------------------------
  const [dispatchError, setDispatchError] = useState<string | null>(null);
  const [recoveryLookupDone, setRecoveryLookupDone] = useState(false);
  const RECOVERY_SCREENS = [
    "recovery-entry",
    "recovery-builder",
    "impact-review",
    "commit-review",
    "post-commit",
    "escalation-request",
    "escalation-status",
  ];

  const openRecovery = async (source: "alert" | "route" | "delivery", id: string) => {
    setDispatchError(null);
    try {
      const recoveryId = await startRecovery(source, id);
      setSelectedRecoveryId(recoveryId);
      setCurrentScreen("recovery-entry");
    } catch (err) {
      setDispatchError(err instanceof Error ? err.message : "Could not open a recovery");
    }
  };

  const showRecovery = (recoveryId: string) => {
    setSelectedRecoveryId(recoveryId);
    setCurrentScreen("recovery-entry");
  };

  // Sidebar → Recovery: resume the most recent open recovery
  useEffect(() => {
    if (!RECOVERY_SCREENS.includes(currentScreen) || selectedRecoveryId) {
      setRecoveryLookupDone(false);
      return;
    }
    getActiveRecoveryId()
      .then((id) => {
        if (id) setSelectedRecoveryId(id);
      })
      .catch(() => undefined)
      .finally(() => setRecoveryLookupDone(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentScreen, selectedRecoveryId]);

  const noRecovery = (
    <div className="min-h-full flex items-center justify-center p-8">
      <div className="max-w-md text-center bg-card border rounded-lg p-8">
        <h2 className="text-lg font-semibold text-foreground mb-2">
          {recoveryLookupDone ? "No recovery in progress" : "Loading recovery..."}
        </h2>
        {recoveryLookupDone && (
          <>
            <p className="text-sm text-muted-foreground mb-4">
              Start a recovery from an alert, a route or a VIP delivery.
            </p>
            <button
              onClick={() => setCurrentScreen("alerts")}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-lg"
            >
              Go to Alerts
            </button>
          </>
        )}
      </div>
    </div>
  );

  const header = (
    <AppHeader
      roles={auth.roles.filter(isWiredRole)}
      activeRole={selectedRole ?? ""}
      onSwitchRole={handleSwitchRole}
      onMenuClick={() => setSidebarOpen(true)}
    />
  );

  // This role's screens aren't wired to live data yet (WIRED_ROLES in
  // auth/api.ts) — show a placeholder instead of the old mock screens rather
  // than pretend they're real. The account keeps the role; this is UI-only.
  if (selectedRole && !PUBLIC_SCREENS.includes(currentScreen) && !isWiredRole(selectedRole)) {
    return (
      <RoleNotAvailable
        roleId={selectedRole}
        roles={visibleRoles(auth.roles)}
        wiredRoles={auth.roles.filter(isWiredRole)}
        onSwitchRole={handleSwitchRole}
        onLogout={handleLogout}
      />
    );
  }

  // Authenticated screens with navigation
  if (
    selectedRole === "dispatch-manager" &&
    [
      "dashboard",
      "risk-focus",
      "routes",
      "route-detail",
      "route-map",
      "drivers",
      "driver-detail",
      "driver-timeline",
      "driver-impact",
      "deliveries",
      "delivery-detail",
      "vip-deliveries",
      "vip-delivery-detail",
      "alerts",
      "alert-detail",
      "alert-history",
      "recovery-entry",
      "recovery-builder",
      "impact-review",
      "commit-review",
      "post-commit",
      "escalation-request",
      "escalation-status",
      "execution-monitor",
      "execution-detail",
      "execution-outcome",
      "profile",
    ].includes(currentScreen)
  ) {
    return (
      <div className="flex h-screen overflow-hidden">
        <NavigationSidebar
          activeScreen={
            currentScreen === "risk-focus"
              ? "dashboard"
              : currentScreen === "route-detail" || currentScreen === "route-map"
                ? "routes"
                : currentScreen === "driver-detail" ||
                    currentScreen === "driver-timeline" ||
                    currentScreen === "driver-impact"
                  ? "drivers"
                  : currentScreen === "delivery-detail"
                    ? "deliveries"
                    : currentScreen === "vip-deliveries"
                      ? "vip-deliveries"
                      : currentScreen === "alerts" ||
                          currentScreen === "alert-detail" ||
                          currentScreen === "alert-history"
                        ? "alerts"
                        : currentScreen === "recovery-entry" ||
                            currentScreen === "recovery-builder" ||
                            currentScreen === "impact-review" ||
                            currentScreen === "commit-review" ||
                            currentScreen === "post-commit"
                          ? "recovery-entry"
                          : currentScreen === "escalation-request" ||
                              currentScreen === "escalation-status"
                            ? "escalation-request"
                            : currentScreen === "execution-monitor" ||
                                currentScreen === "execution-detail" ||
                                currentScreen === "execution-outcome"
                              ? "execution-monitor"
                              : currentScreen
          }
          onNavigate={handleNavigate}
          onLogout={handleLogout}
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />
        <div className="flex-1 flex flex-col overflow-hidden">
          {header}
          <div className="flex-1 overflow-auto">
            {dispatchError && (
              <div
                role="alert"
                className="m-4 px-4 py-3 rounded-lg border border-red-200 bg-red-50 text-red-700 text-sm flex justify-between gap-4"
              >
                <span>{dispatchError}</span>
                <button onClick={() => setDispatchError(null)} className="underline">
                  Dismiss
                </button>
              </div>
            )}
            {currentScreen === "profile" && <ProfileScreen />}
            {currentScreen === "risk-focus" && (
              <RiskFocusView
                onBack={handleBackToDashboard}
                onOpenRoute={handleRouteClick}
                onOpenDelivery={handleSelectDelivery}
              />
            )}
            {currentScreen === "dashboard" && (
              <OperationsDashboard
                onNavigateToRiskFocus={handleNavigateToRiskFocus}
                onOpenRoute={handleRouteClick}
                onOpenDelivery={handleSelectDelivery}
                onNavigate={handleNavigate}
                onOpenRecovery={showRecovery}
              />
            )}
            {currentScreen === "routes" && <RoutesListScreen onRouteClick={handleRouteClick} />}
            {currentScreen === "route-detail" && selectedRouteId && (
              <RouteDetailScreen
                routeId={selectedRouteId}
                onBack={handleBackToRoutes}
                onOpenMap={handleOpenRouteMap}
                onOpenRecovery={(routeId) => void openRecovery("route", routeId)}
              />
            )}
            {currentScreen === "route-map" && selectedRouteId && (
              <RouteMapView
                routeId={selectedRouteId}
                onBack={handleBackToRouteDetail}
                onStopClick={() => handleBackToRouteDetail()}
              />
            )}
            {currentScreen === "drivers" && (
              <DriversOverviewScreen onDriverClick={handleDriverClick} />
            )}
            {currentScreen === "driver-detail" && selectedDriverId && (
              <DriverDetailScreen
                driverId={selectedDriverId}
                onBack={handleBackToDrivers}
                onOpenTimeline={handleOpenDriverTimeline}
                onOpenImpactPreview={handleOpenDriverImpactPreview}
              />
            )}
            {currentScreen === "driver-timeline" && selectedDriverId && (
              <DriverAvailabilityTimeline
                driverId={selectedDriverId}
                onBack={handleBackToDriverDetail}
              />
            )}
            {currentScreen === "driver-impact" && selectedDriverId && (
              <DriverImpactPreview
                driverId={selectedDriverId}
                interventionId="what-if"
                onBack={handleBackToDriverTimeline}
              />
            )}
            {currentScreen === "deliveries" && (
              <DeliveriesListScreen onSelectDelivery={handleSelectDelivery} />
            )}
            {currentScreen === "delivery-detail" && selectedDeliveryId && (
              <DeliveryDetailScreen
                deliveryId={selectedDeliveryId}
                onBack={handleBackToDeliveries}
                onOpenRoute={() => setCurrentScreen("routes")}
                onOpenRecovery={() => void openRecovery("delivery", selectedDeliveryId)}
              />
            )}
            {currentScreen === "vip-deliveries" && (
              <VIPDeliveriesView onSelectDelivery={handleSelectVIPDelivery} />
            )}
            {currentScreen === "vip-delivery-detail" && selectedDeliveryId && (
              <VIPDeliveryDetail
                deliveryId={selectedDeliveryId}
                onBack={handleBackToVIPDeliveries}
                onOpenRecovery={showRecovery}
              />
            )}
            {currentScreen === "alerts" && (
              <AlertsQueueScreen
                onSelectAlert={handleSelectAlert}
                onOpenHistory={handleNavigateToAlertHistory}
              />
            )}
            {currentScreen === "alert-detail" && selectedAlertId && (
              <AlertDetailScreen
                alertId={selectedAlertId}
                onBack={handleBackToAlerts}
                onOpenRoute={handleRouteClick}
                onOpenDelivery={handleSelectDelivery}
                onOpenDriver={handleDriverClick}
                onOpenRecovery={() => void openRecovery("alert", selectedAlertId)}
              />
            )}
            {currentScreen === "alert-history" && (
              <AlertHistoryScreen onBack={handleBackToAlerts} />
            )}
            {RECOVERY_SCREENS.includes(currentScreen) && !selectedRecoveryId && noRecovery}
            {currentScreen === "recovery-entry" && selectedRecoveryId && (
              <RecoveryEntryContext
                recoveryId={selectedRecoveryId}
                triggerSource="alert"
                onBack={handleBackToAlerts}
                onDraftRecoveryPlan={handleNavigateToRecoveryBuilder}
              />
            )}
            {currentScreen === "recovery-builder" && selectedRecoveryId && (
              <RecoveryOptionBuilder
                recoveryId={selectedRecoveryId}
                onBack={() => setCurrentScreen("recovery-entry")}
                onProceedToImpactReview={handleNavigateToImpactReview}
              />
            )}
            {currentScreen === "impact-review" && selectedRecoveryId && (
              <ImpactReview
                recoveryId={selectedRecoveryId}
                onBack={() => setCurrentScreen("recovery-builder")}
                onProceedToCommitReview={handleNavigateToCommitReview}
                onRequestEscalation={handleNavigateToEscalationRequest}
                onViewEscalationStatus={handleNavigateToEscalationStatus}
              />
            )}
            {currentScreen === "commit-review" && selectedRecoveryId && (
              <CommitReview
                recoveryId={selectedRecoveryId}
                onBack={() => setCurrentScreen("impact-review")}
                onCommit={(_justification, commitId) => {
                  if (commitId) setSelectedExecutionId(commitId);
                  setCurrentScreen("post-commit");
                }}
              />
            )}
            {currentScreen === "post-commit" && selectedRecoveryId && (
              <PostCommitConfirmation
                recoveryId={selectedRecoveryId}
                onViewExecutionMonitor={() => setCurrentScreen("execution-monitor")}
                onViewDecisionHistory={() => setCurrentScreen("alert-history")}
                onReturnToDashboard={() => setCurrentScreen("dashboard")}
              />
            )}
            {currentScreen === "escalation-request" && selectedRecoveryId && (
              <EscalationRequest
                recoveryId={selectedRecoveryId}
                onCancel={() => setCurrentScreen("impact-review")}
                onSubmitEscalation={() => setCurrentScreen("escalation-status")}
              />
            )}
            {currentScreen === "escalation-status" && selectedRecoveryId && (
              <EscalationStatus
                recoveryId={selectedRecoveryId}
                onBack={() => setCurrentScreen("impact-review")}
                onProceedToCommitReview={handleNavigateToCommitReview}
                onReviseRecoveryPlan={() => setCurrentScreen("recovery-builder")}
                onViewDecisionHistory={() => setCurrentScreen("alert-history")}
              />
            )}
            {currentScreen === "execution-monitor" && (
              <ExecutionMonitor
                onViewExecutionDetail={(commitId) => {
                  setSelectedExecutionId(commitId);
                  handleNavigateToExecutionDetail();
                }}
              />
            )}
            {currentScreen === "execution-detail" && selectedExecutionId && (
              <ExecutionDetail
                commitId={selectedExecutionId}
                onBack={() => setCurrentScreen("execution-monitor")}
                onViewRoute={(routeId) => {
                  setSelectedRouteId(routeId);
                  setCurrentScreen("route-detail");
                }}
                onViewDriver={(driverId) => {
                  setSelectedDriverId(driverId);
                  setCurrentScreen("driver-detail");
                }}
                onViewDelivery={(deliveryId) => {
                  setSelectedDeliveryId(deliveryId);
                  setCurrentScreen("delivery-detail");
                }}
                onCreateException={() => setCurrentScreen("alerts")}
                onViewOutcome={(recoveryId) => {
                  setSelectedRecoveryId(recoveryId);
                  handleNavigateToExecutionOutcome();
                }}
              />
            )}
            {currentScreen === "execution-outcome" && selectedExecutionId && selectedRecoveryId && (
              <ExecutionOutcome
                commitId={selectedExecutionId}
                recoveryId={selectedRecoveryId}
                onBack={() => setCurrentScreen("execution-detail")}
                onCloseRecovery={() => {
                  setSelectedRecoveryId(null);
                  setCurrentScreen("dashboard");
                }}
                onViewDecisionHistory={() => setCurrentScreen("alert-history")}
                onViewEvidenceSnapshot={() => setCurrentScreen("execution-detail")}
                onViewEscalationRecord={() => setCurrentScreen("escalation-status")}
              />
            )}
          </div>
        </div>
      </div>
    );
  }

  if (
    selectedRole === "operations-manager" &&
    [
      "ops-dashboard",
      "ops-escalations",
      "ops-escalation-review",
      "ops-sla-risk",
      "ops-execution",
      "ops-outcomes",
      "ops-audit",
      "profile",
    ].includes(currentScreen)
  ) {
    return (
      <div className="flex h-screen overflow-hidden">
        <OperationsManagerSidebar
          activeScreen={currentScreen}
          onNavigate={handleNavigate}
          onLogout={handleLogout}
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />
        <div className="flex-1 flex flex-col overflow-hidden">
          {header}
          <div className="flex-1 overflow-auto">
            {currentScreen === "profile" && <ProfileScreen />}
            {currentScreen === "ops-dashboard" && (
              <OperationsManagerDashboard
                onOpenEscalation={(escalationId) => {
                  setSelectedEscalationId(escalationId);
                  setCurrentScreen("ops-escalation-review");
                }}
                onNavigateToEscalations={() => setCurrentScreen("ops-escalations")}
                onNavigateToExecutionOversight={() => setCurrentScreen("ops-execution")}
                onNavigateToOutcomes={() => setCurrentScreen("ops-outcomes")}
              />
            )}
            {currentScreen === "ops-escalations" && (
              <EscalationQueue
                onSelectEscalation={(escalationId) => {
                  setSelectedEscalationId(escalationId);
                  setCurrentScreen("ops-escalation-review");
                }}
              />
            )}
            {opsNotice && (
              <div
                role="status"
                className="m-4 px-4 py-3 rounded-lg border border-green-200 bg-green-50 text-green-800 text-sm flex justify-between gap-4"
              >
                <span>{opsNotice}</span>
                <button onClick={() => setOpsNotice(null)} className="underline">
                  Dismiss
                </button>
              </div>
            )}
            {currentScreen === "ops-escalation-review" && selectedEscalationId && (
              <EscalationReview
                escalationId={selectedEscalationId}
                onBack={() => setCurrentScreen("ops-escalations")}
                onDecided={(decision) => {
                  setOpsNotice(
                    decision === "approved"
                      ? "Escalation approved. Dispatch can now commit the recovery."
                      : decision === "rejected"
                        ? "Escalation rejected. The plan has been returned to dispatch for revision."
                        : "Clarification requested. The escalation returns to your queue once dispatch answers.",
                  );
                  setCurrentScreen("ops-escalations");
                }}
              />
            )}
            {currentScreen === "ops-sla-risk" && (
              <SLARiskOversight onBack={() => setCurrentScreen("ops-dashboard")} />
            )}
            {currentScreen === "ops-execution" && (
              <ExecutionOversight onBack={() => setCurrentScreen("ops-dashboard")} />
            )}
            {currentScreen === "ops-outcomes" && <OperationsOutcomes />}
            {currentScreen === "ops-audit" && <OperationsAudit />}
          </div>
        </div>
      </div>
    );
  }

  if (
    selectedRole === "fleet-supervisor" &&
    [
      "fleet-dashboard",
      "fleet-drivers",
      "fleet-vehicles",
      "fleet-capacity",
      "fleet-exceptions",
      "fleet-activity",
      "profile",
    ].includes(currentScreen)
  ) {
    return (
      <div className="flex h-screen overflow-hidden">
        <FleetSupervisorSidebar
          activeScreen={currentScreen}
          onNavigate={handleNavigate}
          onLogout={handleLogout}
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />
        <div className="flex-1 flex flex-col overflow-hidden">
          {header}
          <div className="flex-1 overflow-auto">
            {currentScreen === "profile" && <ProfileScreen />}
            {currentScreen === "fleet-dashboard" && (
              <FleetSupervisorDashboard onNavigate={handleNavigate} />
            )}
            {currentScreen === "fleet-drivers" && <FleetDriversManagement />}
            {currentScreen === "fleet-vehicles" && <FleetVehiclesManagement />}
            {currentScreen === "fleet-capacity" && <FleetCapacitySignals />}
            {currentScreen === "fleet-exceptions" && <FleetExceptions />}
            {currentScreen === "fleet-activity" && <FleetActivityLog />}
          </div>
        </div>
      </div>
    );
  }

  if (
    selectedRole === "tenant-admin" &&
    [
      "tenant-first-login",
      "tenant-dashboard",
      "tenant-settings",
      "tenant-roles",
      "tenant-users",
      "tenant-activity",
      "tenant-support",
      "profile",
    ].includes(currentScreen)
  ) {
    // Determine if workspace is ready (at least one non-admin user has a role assigned)
    const workspaceReady = false;

    return (
      <div className="flex h-screen overflow-hidden">
        <TenantAdminSidebar
          activeScreen={currentScreen}
          onNavigate={handleNavigate}
          onLogout={handleLogout}
          workspaceReady={workspaceReady}
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />
        <div className="flex-1 flex flex-col overflow-hidden">
          {header}
          <div className="flex-1 overflow-auto">
            {currentScreen === "profile" && <ProfileScreen />}
            {!workspaceReady && currentScreen === "tenant-first-login" && (
              <TenantAdminFirstLogin onAddUser={() => setCurrentScreen("tenant-users")} />
            )}
            {currentScreen === "tenant-dashboard" && workspaceReady && (
              <TenantDashboard onNavigate={handleNavigate} />
            )}
            {currentScreen === "tenant-settings" && <TenantSettings />}
            {currentScreen === "tenant-roles" && <TenantRolesModule />}
            {currentScreen === "tenant-users" && auth.profile?.tenant_id && (
              <UserAccessManagement tenantId={auth.profile.tenant_id} />
            )}
            {currentScreen === "tenant-activity" && <TenantActivityLog />}
            {currentScreen === "tenant-support" && <TenantSupportModule />}
          </div>
        </div>
      </div>
    );
  }

  if (
    selectedRole === "super-admin" &&
    [
      "superadmin-dashboard",
      "superadmin-tenants",
      "superadmin-add-tenant",
      "superadmin-subscriptions",
      "superadmin-support",
      "superadmin-settings",
      "profile",
    ].includes(currentScreen)
  ) {
    return (
      <div className="flex h-screen overflow-hidden">
        <SuperAdminSidebar
          activeScreen={
            currentScreen === "superadmin-add-tenant" ? "superadmin-tenants" : currentScreen
          }
          onNavigate={handleNavigate}
          onLogout={handleLogout}
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />
        <div className="flex-1 flex flex-col overflow-hidden">
          {header}
          <div className="flex-1 overflow-auto">
            {currentScreen === "profile" && <ProfileScreen />}
            {currentScreen === "superadmin-dashboard" && (
              <SuperAdminDashboard
                onNavigate={handleNavigate}
                onOpenTenant={(tenantId) => {
                  setFocusTenantId(tenantId);
                  setCurrentScreen("superadmin-tenants");
                }}
              />
            )}
            {currentScreen === "superadmin-tenants" && (
              <SuperAdminTenants
                key={focusTenantId ?? "all"}
                initialTenantId={focusTenantId}
                tenantCreationNotice={tenantCreationNotice}
                onAddTenant={() => {
                  setTenantCreationNotice(false);
                  setCurrentScreen("superadmin-add-tenant");
                }}
              />
            )}
            {currentScreen === "superadmin-add-tenant" && (
              <SuperAdminAddTenant
                onClose={() => setCurrentScreen("superadmin-tenants")}
                onSubmit={() => {
                  setFocusTenantId(null);
                  setTenantCreationNotice(true);
                  setCurrentScreen("superadmin-tenants");
                }}
              />
            )}
            {currentScreen === "superadmin-subscriptions" && <SuperAdminSubscriptions />}
            {currentScreen === "superadmin-support" && (
              <SuperAdminSupport
                onNavigateToTenant={(tenantId) => {
                  setFocusTenantId(tenantId);
                  setCurrentScreen("superadmin-tenants");
                }}
              />
            )}
            {currentScreen === "superadmin-settings" && (
              <SuperAdminSettings onOpenProfile={() => setCurrentScreen("profile")} />
            )}
          </div>
        </div>
      </div>
    );
  }

  // Driver Mobile App (no sidebar, mobile-first)
  if (selectedRole === "driver" && currentScreen === "driver-mobile") {
    return (
      <>
        {/* Real mobile viewports: render the app full-screen, no decorative frame */}
        <div className="lg:hidden min-h-screen bg-white relative">
          <DriverMobileApp />
          {visibleRoles(auth.roles).length > 1 && (
            <div className="fixed top-3 right-3 z-50 shadow-lg rounded-lg">
              <RoleSwitcher
                roles={auth.roles.filter(isWiredRole)}
                activeRole={selectedRole}
                onSwitchRole={handleSwitchRole}
              />
            </div>
          )}
        </div>

        {/* Desktop: show the phone-bezel mockup */}
        <div className="hidden lg:flex min-h-screen bg-gradient-to-br from-gray-100 to-gray-200 items-center justify-center p-4">
          {/* Mobile Phone Frame */}
          <div className="relative w-full max-w-md">
            <div className="absolute -top-14 inset-x-0 flex items-center justify-end gap-3">
              <RoleSwitcher
                roles={auth.roles.filter(isWiredRole)}
                activeRole={selectedRole}
                onSwitchRole={handleSwitchRole}
              />
              <button
                onClick={handleLogout}
                className="bg-white text-gray-700 px-4 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 transition-colors font-medium text-sm"
              >
                Sign out
              </button>
            </div>
            {/* Phone Bezel */}
            <div className="bg-gray-900 rounded-[3rem] p-3 shadow-2xl">
              {/* Phone Screen */}
              <div className="bg-white rounded-[2.5rem] overflow-hidden relative">
                {/* Notch */}
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-40 h-7 bg-gray-900 rounded-b-3xl z-50"></div>

                {/* Screen Content */}
                <div className="relative h-[812px] overflow-hidden">
                  <DriverMobileApp />
                </div>
              </div>
            </div>
          </div>
        </div>
      </>
    );
  }

  if (currentScreen === "login") {
    return (
      <LoginScreen
        onBack={() => setCurrentScreen("home")}
        onLoginSuccess={(roles) => handleLoginSuccess(landingRole(roles))}
        onForgotPassword={(email) => {
          setResetEmail(email);
          setCurrentScreen("forgot-password");
        }}
        onSignUp={() => setCurrentScreen("signup")}
      />
    );
  }

  if (currentScreen === "forgot-password") {
    return (
      <ForgotPasswordScreen
        initialEmail={resetEmail}
        onBackToLogin={() => setCurrentScreen("login")}
      />
    );
  }

  if (currentScreen === "signup") {
    return <SignUpScreen onBackToLogin={() => setCurrentScreen("login")} />;
  }

  if (auth.loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return <Homepage onGetStarted={handleGetStarted} />;
}
