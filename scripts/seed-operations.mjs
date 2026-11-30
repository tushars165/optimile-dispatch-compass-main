// Fills the "Demo Logistics" tenant with a day of fictional operations data:
// depots, drivers, vehicles, today's routes with stops and deliveries, open
// alerts and a short alert / recovery history. Times are relative to now, so
// re-running refreshes the day. Development / staging only.
//
//   npm run seed:ops        (needs SUPABASE_SERVICE_ROLE_KEY in .env or the shell)
//
// Today's live governance items (pending escalations, a clarification, an
// execution in flight) are created through the real RPCs, signed in as the
// demo dispatch and operations users from `npm run seed:demo`.
//
// Every name is invented; phone numbers use the reserved 555-01xx range and
// email addresses use example.com.
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceRoleKey) {
  console.error("Needs VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}
const db = createClient(url, serviceRoleKey, { auth: { persistSession: false } });
const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const demoPassword = process.env.DEMO_PASSWORD ?? "OptiMile#Demo2026";

function check(error, what) {
  if (error) {
    console.error(`${what}: ${error.message}`);
    process.exit(1);
  }
}

// deterministic pseudo-random so every run produces the same day
let state = 2847;
const rand = () => (state = (state * 1103515245 + 12345) % 2147483648) / 2147483648;
const pick = (list) => list[Math.floor(rand() * list.length)];

const MIN = 60_000;
const now = Date.now();
const at = (offsetMinutes) => new Date(now + offsetMinutes * MIN).toISOString();

const { data: tenant, error: tenantError } = await db
  .from("tenants")
  .select("id")
  .eq("slug", "demo-logistics")
  .maybeSingle();
check(tenantError, "find demo tenant");
if (!tenant) {
  console.error("Demo Logistics tenant not found. Run `npm run seed:demo` first.");
  process.exit(1);
}
const T = tenant.id;

// ---------------------------------------------------------------------------
// Reset this tenant's operations data (children cascade)
// ---------------------------------------------------------------------------
for (const table of [
  "decision_log",
  "commits",
  "escalations",
  "recoveries",
  "alerts",
  "routes",
  "vehicles",
  "drivers",
  "depots",
]) {
  const { error } = await db.from(table).delete().eq("tenant_id", T);
  check(error, `clear ${table}`);
}

// ---------------------------------------------------------------------------
// Depots, drivers, vehicles
// ---------------------------------------------------------------------------
const { data: depots, error: depotError } = await db
  .from("depots")
  .insert([
    { tenant_id: T, code: "CEN", name: "Central Depot", region: "Northeast Region" },
    { tenant_id: T, code: "NTH", name: "North Station", region: "North Region" },
    { tenant_id: T, code: "EST", name: "East Terminal", region: "East District" },
  ])
  .select("id, code");
check(depotError, "insert depots");
const depot = Object.fromEntries(depots.map((d) => [d.code, d.id]));

const { data: driverUser } = await db
  .from("profiles")
  .select("id")
  .eq("email", "driver@example.com")
  .maybeSingle();

const DRIVER_SPECS = [
  // code, depot, zone, state, shift start/end offsets (min), capacity, hos
  ["DRV-247", "CEN", "Downtown Zone", "En Route", -320, 160, 45, "COMPLIANT"],
  ["DRV-312", "CEN", "Central District", "En Route", -300, 240, 45, "COMPLIANT"],
  ["DRV-189", "NTH", "North Corridor", "At Stop", -280, 200, 40, "AT_RISK"],
  ["DRV-156", "NTH", "North Corridor", "En Route", -260, 260, 45, "COMPLIANT"],
  ["DRV-203", "EST", "East District", "En Route", -310, 170, 50, "COMPLIANT"],
  ["DRV-278", "EST", "East District", "At Stop", -240, 280, 45, "COMPLIANT"],
  ["DRV-334", "CEN", "Downtown Zone", "En Route", -200, 320, 40, "COMPLIANT"],
  ["DRV-401", "NTH", "North Corridor", "En Route", -330, 150, 45, "AT_RISK"],
  ["DRV-415", "CEN", "Central District", "Available", -120, 360, 45, "COMPLIANT"],
  ["DRV-422", "EST", "East District", "Offline", -360, 120, 45, "BLOCKED"],
];
const { data: drivers, error: driverError } = await db
  .from("drivers")
  .insert(
    DRIVER_SPECS.map(([code, d, zone, execution_state, s, e, cap, hos], i) => ({
      tenant_id: T,
      code,
      display_name: `Driver #${code.slice(4)}`,
      user_id: code === "DRV-247" ? (driverUser?.id ?? null) : null,
      depot_id: depot[d],
      zone,
      execution_state,
      shift_start: at(s),
      shift_end: at(e),
      package_capacity: cap,
      last_signal_at: at(execution_state === "Offline" ? -48 : -Math.floor(rand() * 6)),
      last_location: pick([
        "Main St & 5th Ave",
        "Harbor Rd",
        "Elm St corridor",
        "Ring Rd exit 4",
        "Market St",
      ]),
      ack_avg_seconds: 20 + Math.floor(rand() * 140),
      offline_events_7d: Math.floor(rand() * 4),
      employee_id: `EMP-${1000 + i}`,
      license_type: pick(["Class B", "Class C"]),
      license_expiry: new Date(now + (200 + i * 40) * 86_400_000).toISOString().slice(0, 10),
      certifications: i % 3 === 0 ? ["Hazmat", "Cold Chain"] : ["Cold Chain"],
      hos_status: hos,
      hos_hours_remaining: hos === "BLOCKED" ? 0 : Math.round((e / 60) * 10) / 10,
      availability_intent: code === "DRV-422" ? "TEMP_UNAVAILABLE" : "AVAILABLE",
    })),
  )
  .select("id, code, shift_start");
check(driverError, "insert drivers");
const driver = Object.fromEntries(drivers.map((d) => [d.code, d]));

const { data: vehicles, error: vehicleError } = await db
  .from("vehicles")
  .insert(
    DRIVER_SPECS.map(([, d], i) => ({
      tenant_id: T,
      code: `VH-45${21 + i}`,
      registration_number: `DEMO-${100 + i}`,
      vehicle_type: i % 4 === 0 ? "Box Truck" : "Cargo Van",
      depot_id: depot[d],
      package_capacity: DRIVER_SPECS[i][6],
      weight_capacity_kg: i % 4 === 0 ? 3500 : 1400,
      volume_capacity_m3: i % 4 === 0 ? 18 : 9.5,
      special_equipment: i % 3 === 0 ? ["Refrigeration"] : [],
      maintenance_status: i === 9 ? "UNSCHEDULED_ISSUE" : "OPERATIONAL",
    })),
  )
  .select("id, code");
check(vehicleError, "insert vehicles");

// ---------------------------------------------------------------------------
// Routes, stops, deliveries
// ---------------------------------------------------------------------------
const ROUTE_SPECS = [
  // code, driver, delay (min), stops, risk context
  ["RT-2847", "DRV-247", 22, 23, "Heavy congestion on the Market St corridor"],
  ["RT-3124", "DRV-312", 0, 14, null],
  ["RT-2839", "DRV-189", 35, 16, "Extended dwell at a loading dock"],
  ["RT-2821", "DRV-156", 4, 15, null],
  ["RT-2856", "DRV-203", 12, 18, "Detour around road works"],
  ["RT-2863", "DRV-278", 0, 12, null],
  ["RT-2870", "DRV-334", 8, 13, null],
  ["RT-2878", "DRV-401", 48, 17, "Driver approaching hours-of-service limit"],
];
const BUSINESSES = [
  "Northwind Supply",
  "Bluefin Grocers",
  "Harbor Point Pharmacy",
  "Cedar Office Park",
  "Summit Electronics",
  "Riverside Bakery",
  "Orchard Medical Clinic",
  "Atlas Hardware",
  "Lumen Labs",
  "Granite Fitness",
  "Willow Florist",
  "Beacon Books",
  "Maple Street Cafe",
  "Ironwood Auto Parts",
  "Juniper Pet Care",
  "Silverline Printing",
  "Copperleaf Dental",
  "Starling Apparel",
  "Meridian Hotel",
  "Pinecrest School",
];
const STREETS = [
  "Main St",
  "Harbor Rd",
  "Elm St",
  "Market St",
  "Oak Ave",
  "Ridge Way",
  "Lake Blvd",
  "Mill Ln",
];
const VIP_REASONS = [
  "Tier 1 contract",
  "SLA penalty clause",
  "Regulatory compliance (medical)",
  "Key account",
];

let deliveryNumber = 8500; // above the hand-picked DEL-8472
const allDeliveries = [];
for (const [code, driverCode, delay, stopCount, riskContext] of ROUTE_SPECS) {
  const drv = driver[driverCode];
  const vehicle = vehicles[DRIVER_SPECS.findIndex((d) => d[0] === driverCode)];
  const { data: route, error: routeError } = await db
    .from("routes")
    .insert({
      tenant_id: T,
      code,
      depot_id: depot[DRIVER_SPECS.find((d) => d[0] === driverCode)[1]],
      driver_id: drv.id,
      vehicle_id: vehicle.id,
      delay_minutes: delay,
      risk_context: riskContext,
      last_activity_at: at(-Math.floor(rand() * 8)),
    })
    .select("id")
    .single();
  check(routeError, `insert route ${code}`);

  const shiftStart = (new Date(drv.shift_start).getTime() - now) / MIN;
  const stops = [];
  for (let i = 1; i <= stopCount; i++) {
    const windowStart = shiftStart + 30 + i * 22;
    const planned = windowStart + 20;
    const done = planned + delay < -5;
    const failed = done && rand() < 0.06;
    stops.push({
      tenant_id: T,
      route_id: route.id,
      code: `ST-${code.slice(3)}-${String(i).padStart(2, "0")}`,
      sequence: i,
      customer_ref: `C-${8400 + Math.floor(rand() * 600)}`,
      customer_name: pick(BUSINESSES),
      address: `${100 + Math.floor(rand() * 800)} ${pick(STREETS)}`,
      city: "Demo City",
      postal_code: `9${String(4100 + Math.floor(rand() * 90))}`,
      geo_context: pick(["Urban - High Density", "Urban - Mixed Use", "Suburban"]),
      access_restrictions: rand() < 0.2 ? "Loading dock closes 30 min after window end" : null,
      special_instructions: rand() < 0.2 ? "Deliver to rear receiving entrance" : null,
      sla_start: at(windowStart),
      sla_end: at(windowStart + 60),
      planned_eta: at(planned),
      current_eta: done ? null : at(planned + delay),
      status: failed ? "failed" : done ? "completed" : "pending",
      completed_at: done ? at(planned + delay) : null,
      failure_reason: failed ? "Customer unavailable" : null,
      risk_note: !done && planned + delay > windowStart + 60 ? "Projected after SLA window" : null,
      map_x: 8 + ((i * 37) % 84),
      map_y: 10 + ((i * 53 + code.charCodeAt(5)) % 80),
    });
  }
  // first not-yet-done stop is the one in progress
  const current = stops.find((s) => s.status === "pending");
  if (current) current.status = "in_progress";

  const { data: insertedStops, error: stopError } = await db
    .from("stops")
    .insert(stops)
    .select("id, status, code");
  check(stopError, `insert stops for ${code}`);

  const deliveries = insertedStops.map((s, idx) => {
    const roll = rand();
    const priority = roll < 0.12 ? "vip" : roll < 0.3 ? "high" : "standard";
    deliveryNumber += 1;
    return {
      tenant_id: T,
      stop_id: s.id,
      code: code === "RT-2847" && idx === 7 ? "DEL-8472" : `DEL-${deliveryNumber}`,
      priority: code === "RT-2847" && idx === 7 ? "vip" : priority,
      priority_reason: priority === "standard" ? null : pick(VIP_REASONS),
      package_count: 1 + Math.floor(rand() * 4),
      package_weight_kg: Math.round((2 + rand() * 25) * 10) / 10,
      status:
        s.status === "completed"
          ? "delivered"
          : s.status === "failed"
            ? "failed"
            : s.status === "in_progress"
              ? "in-progress"
              : "pending",
      penalty_exposure:
        priority === "vip" || (code === "RT-2847" && idx === 7)
          ? 1500 + Math.floor(rand() * 10) * 100
          : priority === "high"
            ? 400
            : 0,
      contract_value: priority === "vip" ? 100000 + Math.floor(rand() * 10) * 10000 : null,
      contact_name: "Receiving Desk",
      contact_phone: `555-01${String(Math.floor(rand() * 100)).padStart(2, "0")}`,
      contact_email: `receiving${Math.floor(rand() * 90) + 10}@example.com`,
    };
  });
  const { data: insertedDeliveries, error: deliveryError } = await db
    .from("deliveries")
    .insert(deliveries)
    .select("id, code, priority, status, stop_id, penalty_exposure");
  check(deliveryError, `insert deliveries for ${code}`);
  allDeliveries.push(
    ...insertedDeliveries.map((d) => ({
      ...d,
      penalty_exposure: Number(d.penalty_exposure),
      route: route.id,
      routeCode: code,
      driverCode,
    })),
  );
  console.log(`ok  ${code}: ${stopCount} stops`);
}

// ---------------------------------------------------------------------------
// Alerts (open now) and history (closed over the last 30 days)
// ---------------------------------------------------------------------------
const routeIds = Object.fromEntries(
  (await db.from("routes").select("id, code").eq("tenant_id", T)).data.map((r) => [r.code, r.id]),
);
const vipOpen = allDeliveries.find((d) => d.code === "DEL-8472");
const openAlerts = [
  {
    alert_type: "sla-risk",
    severity: "critical",
    entity_type: "route",
    route_id: routeIds["RT-2847"],
    primary_risk_driver: "Traffic congestion delaying 3 VIP stops",
    description:
      "Route RT-2847 is running 22 minutes behind with VIP deliveries due within the hour.",
    breach_at: at(18),
    detected_at: at(-12),
    key_signals: [
      {
        label: "Current delay",
        value: "22 min",
        severity: "high",
        explanation: "Behind plan since stop 12",
      },
      {
        label: "VIP stops at risk",
        value: "3",
        severity: "critical",
        explanation: "Windows close within 60 minutes",
      },
    ],
  },
  {
    alert_type: "sla-risk",
    severity: "critical",
    entity_type: "delivery",
    delivery_id: vipOpen?.id,
    route_id: routeIds["RT-2847"],
    primary_risk_driver: "VIP delivery projected after window",
    description: "DEL-8472 is projected to arrive after its SLA window.",
    breach_at: at(18),
    detected_at: at(-9),
  },
  {
    alert_type: "driver-issue",
    severity: "high",
    entity_type: "driver",
    driver_id: driver["DRV-401"].id,
    route_id: routeIds["RT-2878"],
    primary_risk_driver: "Approaching hours-of-service limit",
    description: "Driver #401 has 2.5 hours of driving time left with 9 stops remaining.",
    breach_at: at(45),
    detected_at: at(-20),
  },
  {
    alert_type: "route-delay",
    severity: "high",
    entity_type: "route",
    route_id: routeIds["RT-2839"],
    primary_risk_driver: "Extended dwell at loading dock",
    description: "Route RT-2839 is 35 minutes behind after a long dock wait.",
    breach_at: at(40),
    detected_at: at(-25),
  },
  {
    alert_type: "route-delay",
    severity: "medium",
    entity_type: "route",
    route_id: routeIds["RT-2856"],
    primary_risk_driver: "Detour around road works",
    description: "Route RT-2856 detoured; 12 minutes behind.",
    breach_at: at(95),
    detected_at: at(-31),
  },
  {
    alert_type: "data-issue",
    severity: "medium",
    entity_type: "driver",
    driver_id: driver["DRV-422"].id,
    primary_risk_driver: "GPS signal lost; location data stale",
    description: "No device signal from Driver #422 for 48 minutes.",
    detected_at: at(-48),
  },
  {
    alert_type: "sla-risk",
    severity: "low",
    entity_type: "route",
    route_id: routeIds["RT-2870"],
    primary_risk_driver: "Minor slippage on afternoon stops",
    description: "Route RT-2870 is 8 minutes behind.",
    breach_at: at(140),
    detected_at: at(-7),
  },
];
const { data: alerts, error: alertError } = await db
  .from("alerts")
  .insert(
    openAlerts.map((a) => ({
      tenant_id: T,
      key_signals: [],
      delivery_id: null,
      driver_id: null,
      route_id: null,
      breach_at: null,
      ...a,
    })),
  )
  .select("id, detected_at, description, route_id, driver_id, delivery_id");
check(alertError, "insert open alerts");
await db.from("alert_events").insert(
  alerts.flatMap((a) => [
    {
      alert_id: a.id,
      event: "Alert Detected",
      description: "SLA risk monitor",
      created_at: a.detected_at,
    },
    {
      alert_id: a.id,
      event: "Notification Sent",
      description: "Dispatch notified",
      created_at: new Date(new Date(a.detected_at).getTime() + MIN).toISOString(),
    },
  ]),
);

const HISTORY = [
  [
    "sla-risk",
    "critical",
    "resolved",
    "met",
    "Backup driver assigned; all VIP stops delivered on time",
    0,
  ],
  ["route-delay", "high", "resolved", "met", "Stops resequenced around closure", 0],
  [
    "driver-issue",
    "high",
    "escalated",
    "breached",
    "Vehicle breakdown; two deliveries missed",
    4200,
  ],
  ["data-issue", "medium", "auto-resolved", "met", "Signal restored after 6 minutes", 0],
  ["sla-risk", "medium", "resolved", "at-risk", "Customer accepted a 15 minute delay", 0],
  ["route-delay", "low", "closed", "met", "Delay recovered without intervention", 0],
  ["manual-exception", "high", "resolved", "met", "Access issue cleared with site security", 0],
  ["sla-risk", "critical", "escalated", "breached", "Penalty accepted after approval", 2500],
  ["route-delay", "medium", "resolved", "met", "Load transferred to a nearby driver", 0],
  ["driver-issue", "medium", "closed", "met", "Driver break rescheduled", 0],
  ["sla-risk", "high", "resolved", "met", "Rescue driver dispatched", 0],
  ["data-issue", "low", "auto-resolved", "met", "Duplicate event discarded", 0],
];
const routeList = Object.values(routeIds);
const { data: history, error: historyError } = await db.from("alerts").insert(
  HISTORY.map(([alert_type, severity, outcome, sla_outcome, resolution_notes, cost], i) => {
    const detected = -(60 * 24 * (1 + i * 2) + 90);
    const minutes = 20 + Math.floor(rand() * 120);
    return {
      tenant_id: T,
      alert_type,
      severity,
      status: "closed",
      entity_type: "route",
      route_id: routeList[i % routeList.length],
      primary_risk_driver: resolution_notes.split(";")[0],
      description: resolution_notes,
      is_manual: alert_type === "manual-exception",
      detected_at: at(detected),
      closed_at: at(detected + minutes),
      outcome,
      sla_outcome,
      resolution_notes,
      cost_impact: cost || null,
    };
  }),
).select("id, alert_type, severity, outcome, sla_outcome, detected_at, closed_at, resolution_notes, cost_impact, route_id");
check(historyError, "insert alert history");

// ---------------------------------------------------------------------------
// Governance history: closed recoveries with commits, escalations and the
// decision log (direct inserts; nothing here touches today's manifest)
// ---------------------------------------------------------------------------
const userId = async (email) =>
  (await db.from("profiles").select("id").eq("email", email).maybeSingle()).data?.id ?? null;
const dispatchId = await userId("dispatch@example.com");
const opsId = await userId("operations@example.com");
const iso = (t) => new Date(t).toISOString();

// two alerts resolved earlier today, so "decided today" has data
const { data: todays, error: todayError } = await db
  .from("alerts")
  .insert(
    [
      [-330, -262, "route-delay", "high", "met", "Stops moved to a nearby driver after a road closure", 0, "RT-2821"],
      [-250, -170, "sla-risk", "critical", "at-risk", "Rescue approved late; one window missed by 10 minutes", 900, "RT-2863"],
    ].map(([d, c, alert_type, severity, sla_outcome, notes, cost, route]) => ({
      tenant_id: T,
      alert_type,
      severity,
      status: "closed",
      entity_type: "route",
      route_id: routeIds[route],
      primary_risk_driver: notes.split(";")[0],
      description: notes,
      detected_at: at(d),
      closed_at: at(c),
      outcome: "resolved",
      sla_outcome,
      resolution_notes: notes,
      cost_impact: cost || null,
    })),
  )
  .select("id, alert_type, severity, outcome, sla_outcome, detected_at, closed_at, resolution_notes, cost_impact, route_id");
check(todayError, "insert today's closed alerts");

const POLICIES = [
  ["cost", "VIP Customer Protection", 2000],
  ["sla", "Penalty Exposure Authorization", 500],
  ["cross-zone", "Multi-Zone Coordination", 500],
];
const ACTIONS = ["reassign", "rescue", "transfer", "reassign", "resequence"];
const driverIds = drivers.map((d) => d.id);
const closedHistory = [...history, ...todays].filter((a) => a.outcome === "resolved" || a.outcome === "escalated");
let govCount = 0;
for (const [i, a] of closedHistory.entries()) {
  const detected = new Date(a.detected_at).getTime();
  const closed = new Date(a.closed_at).getTime();
  const outcome = a.sla_outcome === "met" ? "successful" : a.sla_outcome === "at-risk" ? "partial" : "failed";
  const created = detected + 4 * MIN;
  const { data: rec, error: recError } = await db
    .from("recoveries")
    .insert({
      tenant_id: T,
      trigger_source: "alert",
      alert_id: a.id,
      route_id: a.route_id,
      severity: a.severity,
      status: "closed",
      closure_outcome: outcome,
      closure_notes: a.resolution_notes,
      closed_at: a.closed_at,
      created_by: dispatchId,
      created_at: iso(created),
      updated_at: a.closed_at,
    })
    .select("id")
    .single();
  check(recError, "insert historical recovery");
  const type = ACTIONS[i % ACTIONS.length];
  const moved = 1 + (i % 4);
  await db.from("recovery_actions").insert({
    recovery_id: rec.id,
    action_type: type,
    source_driver_id: driverIds[i % driverIds.length],
    target_driver_id: driverIds[(i + 3) % driverIds.length],
    delivery_ids: [],
    note: `${moved} deliveries (historical)`,
    created_by: dispatchId,
    created_at: iso(created + 2 * MIN),
  });

  const log = [];
  const escalated = a.outcome === "escalated" || i % 3 === 0;
  let commitAt = created + 9 * MIN;
  if (escalated) {
    const [breach, policy, limit] = POLICIES[i % POLICIES.length];
    const actual = limit + 300 + i * 175;
    const requested = created + 5 * MIN;
    const rejected = i === 3;
    const decided = requested + (12 + i * 3) * MIN;
    commitAt = decided + 3 * MIN;
    const notes = rejected
      ? "Exposure too high for a cross-zone move; keep the work inside the depot"
      : "Approved: penalty exposure justifies the exception";
    await db.from("escalations").insert({
      tenant_id: T,
      recovery_id: rec.id,
      status: rejected ? "rejected" : "approved",
      breach_type: breach,
      severity: a.severity === "critical" ? "critical" : a.severity === "high" ? "high" : "standard",
      policy_name: policy,
      threshold_value: limit,
      actual_value: actual,
      justification: `${a.resolution_notes}. Exception requested to protect at-risk windows.`,
      requested_by: dispatchId,
      requested_at: iso(requested),
      decided_by: opsId,
      decided_at: iso(decided),
      decision_notes: notes,
    });
    const details = { policy, threshold: limit, actual };
    log.push(
      { decision_type: "escalation-request", actor_id: dispatchId, actor_role: "dispatch-manager", outcome: "pending", justification: "Exception requested to protect at-risk windows", details, created_at: iso(requested) },
      { decision_type: rejected ? "escalation-rejection" : "escalation-approval", actor_id: opsId, actor_role: "operations-manager", outcome: rejected ? "rejected" : "approved", justification: notes, details, created_at: iso(decided) },
    );
  }

  const status = outcome === "successful" ? "completed" : outcome === "partial" ? "partially-failed" : "failed";
  const penalty = 400 + moved * 650;
  const { data: commit, error: commitError } = await db
    .from("commits")
    .insert({
      tenant_id: T,
      recovery_id: rec.id,
      status,
      severity: a.severity === "critical" ? "critical" : a.severity === "high" ? "high" : "standard",
      description: `${type === "resequence" ? "Resequence" : "Move"} ${moved} deliveries`,
      justification: a.resolution_notes,
      evidence: {
        escalationRequired: escalated,
        deliveriesMoved: moved,
        vipMoved: i % 2,
        penaltyProtected: outcome === "failed" ? 0 : penalty,
        atRiskBefore: moved + 2,
        atRiskAfter: outcome === "successful" ? 2 : moved + 1,
      },
      failure_reason: outcome === "failed" ? "Route update rejected by the routing service" : null,
      committed_by: dispatchId,
      committed_at: iso(commitAt),
      completed_at: a.closed_at,
    })
    .select("id")
    .single();
  check(commitError, "insert historical commit");
  const stepTime = (n) => iso(Math.min(commitAt + n * MIN, closed));
  await db.from("execution_steps").insert([
    { commit_id: commit.id, sequence: 1, description: "Update source route", target_type: "route", target_label: "source route", status: outcome === "failed" ? "failed" : "success", executed_at: outcome === "failed" ? null : stepTime(1), failure_type: outcome === "failed" ? "technical" : null, technical_details: outcome === "failed" ? "Routing service timeout" : null },
    { commit_id: commit.id, sequence: 2, description: "Assign deliveries to receiving driver", target_type: "driver", target_label: "receiving driver", status: outcome === "failed" ? "pending" : "success", executed_at: outcome === "failed" ? null : stepTime(2) },
    { commit_id: commit.id, sequence: 3, description: "Driver acknowledgment", target_type: "driver", target_label: "receiving driver", status: outcome === "partial" ? "failed" : outcome === "failed" ? "pending" : "success", executed_at: outcome === "successful" ? stepTime(4) : null, failure_type: outcome === "partial" ? "human" : null, ack_status: outcome === "partial" ? "timeout" : outcome === "successful" ? "acknowledged" : "pending" },
  ]);
  log.push(
    { decision_type: "recovery-commit", actor_id: dispatchId, actor_role: "dispatch-manager", outcome: "committed", justification: a.resolution_notes, details: { escalationRequired: escalated, penaltyProtected: outcome === "failed" ? 0 : penalty }, created_at: iso(commitAt) },
    { decision_type: "recovery-closed", actor_id: dispatchId, actor_role: "dispatch-manager", outcome, justification: a.resolution_notes, details: {}, created_at: a.closed_at },
  );
  const { error: logError } = await db
    .from("decision_log")
    .insert(log.map((l) => ({ tenant_id: T, recovery_id: rec.id, alert_id: a.id, ...l })));
  check(logError, "insert decision log");
  govCount++;
}

// ---------------------------------------------------------------------------
// Today's live governance items, through the real RPCs
// ---------------------------------------------------------------------------
async function signedIn(email) {
  const client = createClient(url, publishableKey, { auth: { persistSession: false } });
  const { error } = await client.auth.signInWithPassword({ email, password: demoPassword });
  return error ? null : client;
}
const asDispatch = publishableKey && dispatchId ? await signedIn("dispatch@example.com") : null;
const asOps = publishableKey && opsId ? await signedIn("operations@example.com") : null;
let live = "skipped (needs VITE_SUPABASE_PUBLISHABLE_KEY and the demo users)";
if (asDispatch && asOps) {
  const rpc = async (client, fn, args, what) => {
    const { data, error } = await client.rpc(fn, args);
    check(error, what);
    return data;
  };
  const alertOn = (routeCode) => alerts.find((a) => a.route_id === routeIds[routeCode] && !a.delivery_id);
  // open deliveries on a route, VIP and high priority first
  const openDeliveries = (routeCode, n, priorities = ["vip", "high", "standard"]) =>
    allDeliveries
      .filter((d) => d.routeCode === routeCode && priorities.includes(d.priority) && d.status === "pending")
      .sort((x, y) => priorities.indexOf(x.priority) - priorities.indexOf(y.priority))
      .slice(0, n);

  const plan = async (routeCode, type, source, target, n, note, priorities) => {
    const recovery = await rpc(asDispatch, "start_recovery", { _source: "alert", _source_id: alertOn(routeCode).id }, `start recovery ${routeCode}`);
    const picked = openDeliveries(routeCode, n, priorities);
    await rpc(asDispatch, "add_recovery_action", {
      _recovery_id: recovery,
      _type: type,
      _source_driver: driver[source].id,
      _target_driver: driver[target].id,
      _delivery_ids: picked.map((d) => d.id),
      _note: note,
    }, `add action ${routeCode}`);
    return { recovery, picked };
  };
  const escalate = async (recovery, picked, [breach, policy], justification, minutesAgo) => {
    const vip = picked.filter((d) => d.priority === "vip").reduce((s, d) => s + d.penalty_exposure, 0);
    const all = picked.reduce((s, d) => s + d.penalty_exposure, 0);
    const threshold = breach === "cost" ? 2000 : 500;
    // SLA-penalty columns are $0 on standard-priority stops; a non-VIP breach is
    // reported against the dispatcher's own cost-to-recover estimate instead, which
    // always exceeds the threshold here (that's why an escalation was raised).
    const actual = breach === "cost" ? vip : Math.max(all, threshold + 180 + picked.length * 210);
    const id = await rpc(asDispatch, "request_escalation", {
      _recovery_id: recovery,
      _justification: justification,
      _breach_type: breach,
      _policy_name: policy,
      _threshold: threshold,
      _actual: actual,
    }, `escalate ${policy}`);
    const when = at(-minutesAgo);
    await db.from("escalations").update({ requested_at: when }).eq("id", id);
    await db.from("decision_log").update({ created_at: when }).eq("recovery_id", recovery).eq("decision_type", "escalation-request");
    return id;
  };

  // 1. overdue: dock dwell on RT-2839, VIP stops to a same-depot driver
  const a = await plan("RT-2839", "reassign", "DRV-189", "DRV-156", 3, "Dock dwell; move the earliest windows");
  await escalate(a.recovery, a.picked, POLICIES[1].slice(0, 2), "Route is 35 minutes behind after the dock wait; moving the three earliest windows to Driver #156 protects them, but the penalty exposure is above the authorised limit.", 41);
  // 2. pending: hours-of-service on RT-2878, rescue from another depot
  const b = await plan("RT-2878", "rescue", "DRV-401", "DRV-415", 4, "Driver #401 near hours limit");
  await escalate(b.recovery, b.picked, POLICIES[2].slice(0, 2), "Driver #401 runs out of driving hours before the last stops. Driver #415 is free at Central Depot and can take four stops, which crosses depot zones.", 18);
  // 3. clarification: detour on RT-2856, ops asked a question
  const c = await plan("RT-2856", "reassign", "DRV-203", "DRV-278", 2, "Detour around road works");
  const cEsc = await escalate(c.recovery, c.picked, POLICIES[1].slice(0, 2), "Detour adds 12 minutes; moving two high-priority stops to Driver #278 keeps them inside their windows but exceeds the exposure limit.", 30);
  await rpc(asOps, "decide_escalation", { _escalation_id: cEsc, _decision: "clarify", _notes: "Has Driver #278 confirmed the extra stops fit before their own afternoon windows?", _conditions: [] }, "request clarification");
  await db.from("escalations").update({ decided_at: at(-12) }).eq("id", cEsc);
  // 4. execution in flight: slippage on RT-2870, standard stops only (no approval needed)
  const d = await plan("RT-2870", "reassign", "DRV-334", "DRV-312", 2, "Minor slippage", ["standard"]);
  await rpc(asDispatch, "commit_recovery", {
    _recovery_id: d.recovery,
    _justification: "Move two standard stops to Driver #312 to absorb the slippage",
    _acknowledgments: { irreversible: true, impact: true, evidence: true },
    _evidence: { escalationRequired: false, deliveriesMoved: d.picked.length, vipMoved: 0, penaltyProtected: d.picked.reduce((s, x) => s + x.penalty_exposure, 0) },
  }, "commit RT-2870 recovery");
  live = "2 pending escalations (1 overdue), 1 awaiting clarification, 1 execution in progress";
  await asDispatch.auth.signOut();
  await asOps.auth.signOut();
}

console.log(
  `ok  ${drivers.length} drivers, ${vehicles.length} vehicles, ${allDeliveries.length} deliveries`,
);
console.log(`ok  ${alerts.length} open alerts, ${HISTORY.length + todays.length} historical alerts`);
console.log(`ok  ${govCount} closed recoveries with commits and decision log`);
console.log(`ok  live governance: ${live}`);
