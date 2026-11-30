// Mirrors supabase/migrations/*.sql.
// Regenerate with `supabase gen types typescript` once the CLI is linked.

export type AppRole =
  | "super-admin"
  | "tenant-admin"
  | "dispatch-manager"
  | "fleet-supervisor"
  | "driver"
  | "operations-manager";

export type TenantStatus = "requested" | "active" | "restricted" | "suspended" | "decommissioned";

export type Tenant = {
  id: string;
  name: string;
  slug: string;
  status: TenantStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  website: string | null;
  industry: string | null;
  country: string | null;
  language: string | null;
  currency: string | null;
  timezone: string | null;
  address_line: string | null;
  city: string | null;
  region: string | null;
  postal_code: string | null;
  staff_size: string | null;
  expected_volume: string | null;
  multi_region: boolean;
  ai_allowed: boolean;
  primary_contact_name: string | null;
  primary_contact_email: string | null;
  primary_contact_phone: string | null;
  plan_override_reason: string | null;
  plan_version_id: string | null;
};

export type Profile = {
  id: string;
  tenant_id: string | null;
  email: string;
  full_name: string | null;
  phone: string | null;
  job_title: string | null;
  avatar_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type UserRole = {
  id: string;
  user_id: string;
  tenant_id: string | null;
  role: AppRole;
  granted_by: string | null;
  created_at: string;
};

export type TenantStatusChange = {
  id: string;
  tenant_id: string;
  old_status: TenantStatus | null;
  new_status: TenantStatus;
  reason: string | null;
  changed_by: string | null;
  created_at: string;
};

export type PlanTier = "Basic" | "Pro" | "Enterprise" | "Custom";
export type EnforcementType = "warning" | "soft" | "hard" | "escalation";

export type PlanFeatures = {
  corePlatform?: boolean;
  tenantAdmin?: boolean;
  dispatch?: boolean;
  aiFeatures?: boolean;
};

// null = unlimited
export type PlanLimits = {
  maxUsers?: number | null;
  maxAdminUsers?: number | null;
  maxRegions?: number | null;
};

export type PlanEnforcement = {
  maxUsers?: EnforcementType;
  maxAdminUsers?: EnforcementType;
  maxRegions?: EnforcementType;
};

export type Plan = {
  id: string;
  name: string;
  tier: PlanTier;
  description: string | null;
  status: "active" | "deprecated";
  current_version_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type PlanVersion = {
  id: string;
  plan_id: string;
  version: number;
  features: PlanFeatures;
  limits: PlanLimits;
  enforcement: PlanEnforcement;
  regions: string[];
  price_monthly: number;
  change_note: string | null;
  created_by: string | null;
  created_at: string;
};

export type TicketCategory =
  "Subscription" | "AI & Feature Access" | "Account & Access" | "Platform Issue" | "Other";
export type TicketPriority = "Low" | "Medium" | "High" | "Critical";
export type TicketStatus = "open" | "acknowledged" | "in_progress" | "resolved";
export type TicketAction = "acknowledge" | "escalate" | "flag" | "resolve";

export type SupportTicket = {
  id: string;
  number: number;
  tenant_id: string;
  created_by: string | null;
  subject: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  flagged: boolean;
  escalated: boolean;
  tags: string[];
  sla_due_at: string;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
};

export type TicketEvent = {
  id: string;
  ticket_id: string;
  action: "created" | TicketAction;
  reason: string | null;
  actor_id: string | null;
  created_at: string;
};

export type PlatformSettings = {
  id: boolean;
  platform_name: string;
  support_email: string | null;
  support_phone: string | null;
  system_sender_name: string | null;
  platform_description: string | null;
  website_url: string | null;
  legal_name: string | null;
  default_theme: "light" | "dark";
  default_language: string;
  updated_by: string | null;
  updated_at: string;
};

export type UserPreferences = {
  user_id: string;
  theme: "light" | "dark" | "system";
  density: "comfortable" | "compact";
  language: string;
  email_notifications: boolean;
  in_app_notifications: boolean;
  severity_preference: "critical" | "all";
  updated_at: string;
};

export type TenantDirectoryRow = {
  id: string;
  name: string;
  slug: string;
  status: TenantStatus;
  country: string | null;
  ai_allowed: boolean;
  created_at: string;
  plan_id: string | null;
  plan_name: string | null;
  plan_tier: PlanTier | null;
  plan_version: number | null;
  plan_price: number | null;
  max_users: number | null;
  user_count: number;
  admin_count: number;
  roles: AppRole[];
  last_sign_in_at: string | null;
  open_tickets: number;
  breached_tickets: number;
};

// ---------------------------------------------------------------------------
// Operations (20261103000000_operations.sql)
// ---------------------------------------------------------------------------
export type Depot = {
  id: string;
  tenant_id: string;
  code: string;
  name: string;
  region: string | null;
  created_at: string;
};

export type DriverExecutionState = "Available" | "Assigned" | "En Route" | "At Stop" | "Offline";

export type Driver = {
  id: string;
  tenant_id: string;
  code: string;
  display_name: string;
  user_id: string | null;
  depot_id: string | null;
  zone: string | null;
  execution_state: DriverExecutionState;
  shift_start: string | null;
  shift_end: string | null;
  package_capacity: number;
  last_signal_at: string | null;
  last_location: string | null;
  ack_avg_seconds: number | null;
  offline_events_7d: number;
  employee_id: string | null;
  license_type: string | null;
  license_expiry: string | null;
  certifications: string[];
  compliance_status: "COMPLIANT" | "NON_COMPLIANT" | "PENDING";
  availability_intent: "AVAILABLE" | "ON_LEAVE" | "RESTRICTED" | "TEMP_UNAVAILABLE" | "NOT_SET";
  hos_status: "COMPLIANT" | "AT_RISK" | "BLOCKED";
  hos_hours_remaining: number | null;
  created_at: string;
  updated_at: string;
};

export type Vehicle = {
  id: string;
  tenant_id: string;
  code: string;
  registration_number: string | null;
  vehicle_type: string | null;
  depot_id: string | null;
  package_capacity: number;
  weight_capacity_kg: number | null;
  volume_capacity_m3: number | null;
  special_equipment: string[];
  maintenance_status: "OPERATIONAL" | "SCHEDULED_MAINTENANCE" | "UNSCHEDULED_ISSUE" | "GROUNDED";
  created_at: string;
  updated_at: string;
};

export type RouteRow = {
  id: string;
  tenant_id: string;
  code: string;
  service_date: string;
  depot_id: string | null;
  driver_id: string | null;
  vehicle_id: string | null;
  status: "planned" | "in_progress" | "completed";
  delay_minutes: number;
  risk_context: string | null;
  last_activity_at: string | null;
  created_at: string;
  updated_at: string;
};

export type StopStatus = "pending" | "in_progress" | "completed" | "failed";

export type Stop = {
  id: string;
  tenant_id: string;
  route_id: string;
  code: string;
  sequence: number;
  customer_ref: string | null;
  customer_name: string;
  address: string | null;
  city: string | null;
  postal_code: string | null;
  geo_context: string | null;
  access_restrictions: string | null;
  special_instructions: string | null;
  sla_start: string;
  sla_end: string;
  planned_eta: string | null;
  current_eta: string | null;
  status: StopStatus;
  completed_at: string | null;
  failure_reason: string | null;
  risk_note: string | null;
  map_x: number | null;
  map_y: number | null;
  created_at: string;
  updated_at: string;
};

export type DeliveryPriority = "vip" | "high" | "standard";
export type DeliveryStatus = "pending" | "in-progress" | "delivered" | "failed" | "delayed";

// contact columns are only readable through the delivery_contact() RPC
export type Delivery = {
  id: string;
  tenant_id: string;
  stop_id: string;
  code: string;
  priority: DeliveryPriority;
  priority_reason: string | null;
  package_count: number;
  package_weight_kg: number | null;
  status: DeliveryStatus;
  penalty_exposure: number;
  contract_value: number | null;
  created_at: string;
  updated_at: string;
};

export type AlertType =
  "sla-risk" | "route-delay" | "driver-issue" | "data-issue" | "manual-exception";
export type Severity = "low" | "medium" | "high" | "critical";
export type AlertStatus = "open" | "in-review" | "escalated" | "closed";

export type KeySignal = { label: string; value: string; severity: Severity; explanation: string };

export type AlertRow = {
  id: string;
  number: number;
  tenant_id: string;
  alert_type: AlertType;
  severity: Severity;
  status: AlertStatus;
  entity_type: "route" | "delivery" | "driver";
  route_id: string | null;
  delivery_id: string | null;
  driver_id: string | null;
  primary_risk_driver: string;
  description: string | null;
  additional_context: string | null;
  key_signals: KeySignal[];
  is_manual: boolean;
  detected_at: string;
  breach_at: string | null;
  closed_at: string | null;
  outcome: "resolved" | "escalated" | "closed" | "auto-resolved" | null;
  sla_outcome: "met" | "breached" | "at-risk" | null;
  resolution_notes: string | null;
  cost_impact: number | null;
  handled_by: string | null;
  created_by: string | null;
  created_at: string;
};

export type AlertEvent = {
  id: string;
  alert_id: string;
  event: string;
  description: string | null;
  actor_id: string | null;
  created_at: string;
};

export type RecoveryStatus =
  "draft" | "escalated" | "approved" | "rejected" | "committed" | "closed";

export type Recovery = {
  id: string;
  number: number;
  tenant_id: string;
  trigger_source: "alert" | "route" | "delivery";
  alert_id: string | null;
  route_id: string | null;
  delivery_id: string | null;
  severity: "critical" | "high" | "medium" | "low";
  status: RecoveryStatus;
  version: number;
  closure_outcome: "successful" | "partial" | "failed" | null;
  closure_notes: string | null;
  closed_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type ValidationResult = { status: "valid" | "warning" | "invalid"; message: string };
export type RecoveryActionType = "reassign" | "rescue" | "transfer" | "resequence";

export type RecoveryAction = {
  id: string;
  recovery_id: string;
  action_type: RecoveryActionType;
  source_driver_id: string | null;
  target_driver_id: string | null;
  delivery_ids: string[];
  note: string | null;
  validations: Partial<Record<"capacity" | "shift" | "zone" | "sla", ValidationResult>>;
  created_by: string | null;
  created_at: string;
};

export type Escalation = {
  id: string;
  number: number;
  tenant_id: string;
  recovery_id: string;
  status: "pending" | "approved" | "rejected" | "clarify";
  breach_type: "cost" | "sla" | "cross-zone";
  severity: "critical" | "high" | "standard";
  policy_name: string | null;
  threshold_value: number | null;
  actual_value: number | null;
  justification: string;
  requested_by: string | null;
  requested_at: string;
  decided_by: string | null;
  decided_at: string | null;
  decision_notes: string | null;
  conditions: string[];
  clarification_response: string | null;
  responded_at: string | null;
};

export type CommitStatus = "in-progress" | "completed" | "failed" | "partially-failed";

export type CommitRow = {
  id: string;
  number: number;
  tenant_id: string;
  recovery_id: string;
  status: CommitStatus;
  severity: "critical" | "high" | "standard";
  description: string | null;
  justification: string;
  acknowledgments: Record<string, boolean>;
  evidence: Record<string, unknown>;
  failure_reason: string | null;
  committed_by: string | null;
  committed_at: string;
  completed_at: string | null;
};

export type ExecutionStep = {
  id: string;
  commit_id: string;
  sequence: number;
  description: string;
  target_type: "route" | "driver" | "delivery";
  target_id: string | null;
  target_label: string | null;
  status: "pending" | "success" | "failed";
  executed_at: string | null;
  technical_details: string | null;
  failure_type: "technical" | "human" | "external" | null;
  ack_status: "pending" | "acknowledged" | "timeout" | null;
  ack_due_at: string | null;
};

export type DriverNotification = {
  id: string;
  tenant_id: string;
  driver_id: string;
  step_id: string | null;
  notification_type: "execution-instruction" | "status-update" | "system-alert";
  title: string;
  body: string | null;
  context_ref: string | null;
  requires_ack: boolean;
  status: "pending" | "acknowledged" | "blocked";
  acknowledged_at: string | null;
  created_at: string;
};

export type DecisionLogRow = {
  id: string;
  number: number;
  tenant_id: string;
  decision_type: string;
  actor_id: string | null;
  actor_role: string | null;
  recovery_id: string | null;
  alert_id: string | null;
  delivery_id: string | null;
  outcome: string | null;
  justification: string | null;
  details: Record<string, unknown>;
  created_at: string;
};

export type TenantPolicies = {
  tenant_id: string;
  vip_penalty_limit: number;
  cost_authorization_limit: number;
  max_shift_overrun_minutes: number;
  escalation_response_minutes: number;
  policy_version: string;
  updated_at: string;
};

export type PolicyCheck = {
  vip_exposure: number;
  vip_limit: number;
  cost_limit: number;
  requires_escalation: boolean;
};

type Table<Row, Required extends keyof Row> = {
  Row: Row;
  Insert: Partial<Row> & Pick<Row, Required>;
  Update: Partial<Row>;
  Relationships: [];
};

type Rpc<Args, Returns> = { Args: Args; Returns: Returns };

export type Database = {
  public: {
    Tables: {
      tenants: Table<Tenant, "name" | "slug">;
      profiles: Table<Profile, "id" | "email">;
      user_roles: Table<UserRole, "user_id" | "role">;
      tenant_status_history: Table<TenantStatusChange, "tenant_id" | "new_status">;
      plans: Table<Plan, "name" | "tier">;
      plan_versions: Table<PlanVersion, "plan_id" | "version">;
      support_tickets: Table<SupportTicket, "tenant_id" | "subject" | "category">;
      ticket_events: Table<TicketEvent, "ticket_id" | "action">;
      platform_settings: Table<PlatformSettings, never>;
      user_preferences: Table<UserPreferences, "user_id">;
      depots: Table<Depot, "tenant_id" | "code" | "name">;
      drivers: Table<Driver, "tenant_id" | "code" | "display_name">;
      vehicles: Table<Vehicle, "tenant_id" | "code">;
      routes: Table<RouteRow, "tenant_id" | "code">;
      stops: Table<
        Stop,
        "tenant_id" | "route_id" | "code" | "sequence" | "customer_name" | "sla_start" | "sla_end"
      >;
      deliveries: Table<Delivery, "tenant_id" | "stop_id" | "code">;
      alerts: Table<
        AlertRow,
        "tenant_id" | "alert_type" | "severity" | "entity_type" | "primary_risk_driver"
      >;
      alert_events: Table<AlertEvent, "alert_id" | "event">;
      recoveries: Table<Recovery, "tenant_id" | "trigger_source">;
      recovery_actions: Table<RecoveryAction, "recovery_id" | "action_type">;
      escalations: Table<Escalation, "tenant_id" | "recovery_id" | "justification">;
      commits: Table<CommitRow, "tenant_id" | "recovery_id" | "justification">;
      execution_steps: Table<
        ExecutionStep,
        "commit_id" | "sequence" | "description" | "target_type"
      >;
      driver_notifications: Table<DriverNotification, "tenant_id" | "driver_id" | "title">;
      decision_log: Table<DecisionLogRow, "tenant_id" | "decision_type">;
      tenant_policies: Table<TenantPolicies, "tenant_id">;
    };
    Views: Record<string, never>;
    Functions: {
      assign_role: Rpc<{ _user_id: string; _role: AppRole }, undefined>;
      revoke_role: Rpc<{ _user_id: string; _role: AppRole }, undefined>;
      set_user_active: Rpc<{ _user_id: string; _active: boolean }, undefined>;
      is_super_admin: Rpc<{ _user_id?: string }, boolean>;
      current_tenant_id: Rpc<Record<string, never>, string | null>;
      create_tenant: Rpc<{ _details: Record<string, unknown> }, string>;
      set_tenant_status: Rpc<
        { _tenant_id: string; _action: string; _reason: string },
        TenantStatus
      >;
      set_tenant_plan: Rpc<{ _tenant_id: string; _plan_id: string; _reason: string }, undefined>;
      set_tenant_ai: Rpc<{ _tenant_id: string; _allowed: boolean }, undefined>;
      save_plan: Rpc<
        {
          _plan_id: string | null;
          _name: string;
          _tier: PlanTier;
          _description: string;
          _features: PlanFeatures;
          _limits: PlanLimits;
          _enforcement: PlanEnforcement;
          _regions: string[];
          _price_monthly: number;
          _change_note: string;
        },
        string
      >;
      set_plan_status: Rpc<{ _plan_id: string; _status: Plan["status"] }, undefined>;
      ticket_action: Rpc<{ _ticket_id: string; _action: TicketAction; _reason: string }, undefined>;
      tenant_directory: Rpc<Record<string, never>, TenantDirectoryRow[]>;
      start_recovery: Rpc<{ _source: Recovery["trigger_source"]; _source_id: string }, string>;
      add_recovery_action: Rpc<
        {
          _recovery_id: string;
          _type: RecoveryActionType;
          _source_driver: string | null;
          _target_driver: string | null;
          _delivery_ids: string[];
          _note: string;
        },
        string
      >;
      remove_recovery_action: Rpc<{ _action_id: string }, undefined>;
      request_escalation: Rpc<
        {
          _recovery_id: string;
          _justification: string;
          _breach_type: Escalation["breach_type"];
          _policy_name: string;
          _threshold: number;
          _actual: number;
        },
        string
      >;
      decide_escalation: Rpc<
        {
          _escalation_id: string;
          _decision: "approved" | "rejected" | "clarify";
          _notes: string;
          _conditions: string[];
        },
        undefined
      >;
      respond_to_clarification: Rpc<{ _escalation_id: string; _response: string }, undefined>;
      commit_recovery: Rpc<
        {
          _recovery_id: string;
          _justification: string;
          _acknowledgments: Record<string, boolean>;
          _evidence: Record<string, unknown>;
        },
        string
      >;
      close_recovery: Rpc<
        { _recovery_id: string; _outcome: "successful" | "partial" | "failed"; _notes: string },
        undefined
      >;
      create_manual_alert: Rpc<
        {
          _entity_type: AlertRow["entity_type"];
          _entity_id: string;
          _severity: Severity;
          _risk: string;
          _description: string;
        },
        string
      >;
      vip_delivery_decision: Rpc<
        {
          _delivery_id: string;
          _decision: "accept-delay" | "reroute" | "escalate";
          _notes: string;
        },
        string | null
      >;
      acknowledge_notification: Rpc<{ _notification_id: string }, undefined>;
      recovery_policy_check: Rpc<{ _recovery_id: string }, PolicyCheck[]>;
      delivery_contact: Rpc<
        { _delivery_id: string },
        {
          contact_name: string | null;
          contact_phone: string | null;
          contact_email: string | null;
        }[]
      >;
    };
    Enums: {
      app_role: AppRole;
    };
    CompositeTypes: Record<string, never>;
  };
};
