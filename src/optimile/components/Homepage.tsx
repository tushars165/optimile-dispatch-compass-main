// @ts-nocheck -- imported prototype code; strict-mode fixes pending
import { useState } from "react";
import { motion } from "motion/react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Building2,
  CheckCircle2,
  Clock3,
  Radio,
  Route,
  Shield,
  Truck,
  Users,
} from "lucide-react";
import { OptiMileLogo } from "./OptiMileLogo";
import { ThemeToggle } from "./ThemeToggle";

interface HomepageProps {
  onGetStarted: () => void;
}

const capabilities = [
  {
    title: "Live Execution Monitoring",
    description:
      "See route, stop, and driver status together. Surface SLA exposure early enough to take corrective action.",
    icon: Activity,
    span: "md:col-span-2",
  },
  {
    title: "Intelligent Recovery Workflows",
    description:
      "Compare recovery choices by service impact, capacity, and operational effort before committing resources.",
    icon: Route,
    span: "md:row-span-2",
  },
  {
    title: "SLA Risk & Escalation Oversight",
    description:
      "Prioritize exceptions by business impact and bring the right decision-maker in when approval is needed.",
    icon: AlertTriangle,
    span: "",
  },
  {
    title: "Fleet & Driver Coordination",
    description:
      "Align dispatch and fleet teams on availability, ownership, and next actions across the delivery lifecycle.",
    icon: Truck,
    span: "",
  },
  {
    title: "Multi-Tenant Governance & Audit",
    description:
      "Apply role-based access and retain decision history across teams, tenants, and operational workflows.",
    icon: Building2,
    span: "md:col-span-3",
  },
];

const workflowSteps = [
  {
    label: "Detect",
    title: "See risk before it breaks your SLA",
    description:
      "Alerts and risk signals surface the moment they emerge, ranked by operational impact so nothing critical gets buried.",
    icon: AlertTriangle,
  },
  {
    label: "Decide",
    title: "Weigh every recovery option",
    description:
      "Build a recovery plan, preview its impact, and escalate for approval when a decision needs another set of eyes.",
    icon: Route,
  },
  {
    label: "Resolve",
    title: "Commit, execute, and confirm",
    description:
      "Commit the plan, monitor execution in real time, and close the loop with a full, audit-ready decision trail.",
    icon: CheckCircle2,
  },
];

// Only roles with a real, live workspace today — see WIRED_ROLES / HIDDEN_ROLES
// in auth/api.ts. Add a role back here once its screens ship.
const roles = [
  { name: "Super Admin", icon: Shield },
  { name: "Tenant Admin", icon: Users },
  { name: "Dispatch Manager", icon: Radio },
  { name: "Operations Manager", icon: BarChart3 },
];

const fadeUp = {
  initial: { opacity: 0, y: 24 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-80px" },
  transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] as const },
};

const previewViews = [
  {
    label: "Control tower",
    heading: "Network health",
    description: "A live view of delivery execution across your operation.",
    icon: Activity,
    metrics: [
      { label: "Routes in progress", value: "1,284", detail: "Across 12 depots" },
      { label: "On-time forecast", value: "96.8%", detail: "↑ 2.4 pts vs. last week" },
      { label: "Needs attention", value: "08", detail: "3 high priority" },
    ],
    signals: [
      { title: "North hub · Route 204", detail: "Late departure · 18 min", state: "At risk" },
      {
        title: "Central hub · Route 118",
        detail: "Driver reassignment suggested",
        state: "Review",
      },
      {
        title: "West hub · Route 076",
        detail: "Recovery confirmed · ETA protected",
        state: "Resolved",
      },
    ],
  },
  {
    label: "Exception recovery",
    heading: "Resolve with confidence",
    description: "Compare recovery actions before they impact a customer promise.",
    icon: Route,
    metrics: [
      { label: "Open exceptions", value: "08", detail: "Ranked by SLA exposure" },
      { label: "Recovery options", value: "03", detail: "Compared side by side" },
      { label: "Approval required", value: "01", detail: "Awaiting manager review" },
    ],
    signals: [
      {
        title: "Reassign to Route 211",
        detail: "Protects 14 deliveries · +6 min",
        state: "Recommended",
      },
      {
        title: "Hold for next dispatch",
        detail: "4 deliveries exposed · +32 min",
        state: "Higher risk",
      },
      {
        title: "Escalate to supervisor",
        detail: "Approval and audit trail included",
        state: "Available",
      },
    ],
  },
  {
    label: "Business outcomes",
    heading: "Performance you can act on",
    description: "Give leaders a clear view of service, risk, and operational follow-through.",
    icon: BarChart3,
    metrics: [
      { label: "SLA attainment", value: "96.8%", detail: "Current operating period" },
      { label: "Exceptions closed", value: "92%", detail: "Within the response target" },
      { label: "Decisions recorded", value: "100%", detail: "Complete audit coverage" },
    ],
    signals: [
      { title: "Service performance", detail: "Trend and depot comparisons", state: "On track" },
      {
        title: "Exception response",
        detail: "Time to detect, assign, and resolve",
        state: "Monitoring",
      },
      { title: "Governance coverage", detail: "Approval history and ownership", state: "Complete" },
    ],
  },
];

function ControlTowerPreview() {
  const [activeView, setActiveView] = useState(0);
  const view = previewViews[activeView];

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-2xl shadow-slate-950/10 dark:border-slate-700 dark:bg-slate-900">
      <div className="flex flex-col gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between sm:px-7">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
            <view.icon className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {view.heading}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{view.description}</p>
          </div>
        </div>
        <div className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          Sample workspace
        </div>
      </div>

      <div className="grid gap-0 lg:grid-cols-[210px_1fr]">
        <div
          role="tablist"
          aria-label="Product preview"
          className="flex gap-2 overflow-x-auto border-b border-slate-200 p-3 dark:border-slate-800 lg:flex-col lg:border-b-0 lg:border-r lg:p-4"
        >
          {previewViews.map((item, index) => (
            <button
              key={item.label}
              id={`preview-tab-${index}`}
              type="button"
              role="tab"
              aria-selected={activeView === index}
              aria-controls="preview-panel"
              onClick={() => setActiveView(index)}
              className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 lg:w-full ${
                activeView === index
                  ? "bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white"
                  : "text-slate-500 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-white"
              }`}
            >
              <item.icon className="h-4 w-4" />
              {item.label}
              {activeView === index && (
                <ArrowRight className="ml-auto hidden h-3.5 w-3.5 lg:block" />
              )}
            </button>
          ))}
        </div>

        <div
          id="preview-panel"
          role="tabpanel"
          aria-labelledby={`preview-tab-${activeView}`}
          className="min-w-0 p-4 sm:p-6"
        >
          <div className="grid gap-3 sm:grid-cols-3">
            {view.metrics.map((metric, index) => (
              <motion.div
                key={`${activeView}-${metric.label}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: index * 0.04 }}
                className="rounded-xl border border-slate-200 p-4 dark:border-slate-800"
              >
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {metric.label}
                </p>
                <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">
                  {metric.value}
                </p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {metric.detail}
                </p>
              </motion.div>
            ))}
          </div>

          <div className="mt-5">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Priority signals
              </p>
              <span className="text-[11px] text-slate-400">Illustrative data</span>
            </div>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {view.signals.map((signal, index) => (
                <div key={signal.title} className="flex items-center gap-3 px-3 py-3 sm:px-4">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${index === 0 ? "bg-amber-500" : index === 1 ? "bg-blue-500" : "bg-emerald-500"}`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                      {signal.title}
                    </p>
                    <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {signal.detail}
                    </p>
                  </div>
                  <span className="hidden shrink-0 text-[11px] font-medium text-slate-500 dark:text-slate-400 sm:block">
                    {signal.state}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Homepage({ onGetStarted }: HomepageProps) {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 relative overflow-x-hidden">
      {/* Ambient background pattern (shared visual language with Role Selection) */}
      {/* <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <svg className="absolute inset-0 w-full h-full opacity-[0.06] dark:opacity-[0.03]" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern id="homeRoutePattern" x="0" y="0" width="200" height="200" patternUnits="userSpaceOnUse">
              <circle cx="20" cy="20" r="2" fill="currentColor" className="text-blue-700 dark:text-blue-300" />
              <circle cx="60" cy="40" r="2" fill="currentColor" className="text-blue-700 dark:text-blue-300" />
              <circle cx="100" cy="30" r="2" fill="currentColor" className="text-blue-700 dark:text-blue-300" />
              <circle cx="140" cy="50" r="2" fill="currentColor" className="text-blue-700 dark:text-blue-300" />
              <circle cx="180" cy="35" r="2" fill="currentColor" className="text-blue-700 dark:text-blue-300" />
              <path d="M 20 20 Q 40 30, 60 40" stroke="currentColor" strokeWidth="1" fill="none" strokeDasharray="3,3" className="text-blue-700 dark:text-blue-300" />
              <path d="M 60 40 Q 80 35, 100 30" stroke="currentColor" strokeWidth="1" fill="none" strokeDasharray="3,3" className="text-blue-700 dark:text-blue-300" />
              <path d="M 100 30 Q 120 40, 140 50" stroke="currentColor" strokeWidth="1" fill="none" strokeDasharray="3,3" className="text-blue-700 dark:text-blue-300" />
              <path d="M 140 50 Q 160 42, 180 35" stroke="currentColor" strokeWidth="1" fill="none" strokeDasharray="3,3" className="text-blue-700 dark:text-blue-300" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#homeRoutePattern)" />
        </svg>
        <div className="absolute top-1/4 left-0 w-full h-px bg-gradient-to-r from-transparent via-blue-300 dark:via-blue-700 to-transparent opacity-20 animate-pulse" style={{ animationDuration: '3s' }} />
        <div className="absolute top-2/3 left-0 w-full h-px bg-gradient-to-r from-transparent via-teal-300 dark:via-teal-700 to-transparent opacity-20 animate-pulse" style={{ animationDuration: '4s', animationDelay: '1s' }} />
        <div className="absolute -top-32 -right-32 w-[32rem] h-[32rem] bg-blue-400/10 dark:bg-blue-500/10 rounded-full blur-3xl" />
        <div className="absolute top-1/2 -left-40 w-[28rem] h-[28rem] bg-teal-400/10 dark:bg-teal-500/10 rounded-full blur-3xl" />
      </div> */}

      {/* Nav */}
      <header className="sticky top-0 z-50 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between gap-3">
          <div className="min-w-0 shrink">
            <OptiMileLogo size="default" />
          </div>
          <nav className="hidden md:flex items-center gap-8">
            <a
              href="#capabilities"
              className="text-sm font-medium text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 transition-colors"
            >
              Capabilities
            </a>
            <a
              href="#workflow"
              className="text-sm font-medium text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 transition-colors"
            >
              Workflow
            </a>
            <a
              href="#roles"
              className="text-sm font-medium text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 transition-colors"
            >
              Roles
            </a>
          </nav>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              onClick={onGetStarted}
              className="inline-flex items-center gap-1.5 sm:gap-2 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-lg shadow-sm hover:shadow-md transition-all duration-200 whitespace-nowrap"
            >
              Get Started
              <ArrowRight className="w-4 h-4" />
            </button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="relative">
        {/* Hero */}
        <section className="px-5 pb-20 pt-16 sm:px-6 md:pb-28 md:pt-24">
          <div className="mx-auto max-w-7xl">
            <div className="grid items-end gap-12 lg:grid-cols-[1.15fr_0.85fr] lg:gap-16">
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              >
                <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-blue-800 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-300">
                  <Activity className="h-3.5 w-3.5" />
                  Last-mile operations control tower
                </div>
                <h1 className="max-w-3xl text-[clamp(2.7rem,5.6vw,5rem)] font-semibold leading-[1.02] tracking-[-0.045em] text-slate-950 dark:text-white">
                  Protect delivery promises.{" "}
                  <span className="text-blue-700 dark:text-blue-400">
                    Control the cost of exceptions.
                  </span>
                </h1>
                <p className="mt-6 max-w-2xl text-base leading-7 text-slate-600 dark:text-slate-300 md:text-lg md:leading-8">
                  Give dispatch, fleet, and operations leaders one place to spot service risk,
                  compare recovery options, and hold execution accountable—before a disruption
                  becomes a missed commitment.
                </p>
                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                  <button
                    onClick={onGetStarted}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950"
                  >
                    Enter your workspace
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <a
                    href="#product-preview"
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition hover:border-slate-400 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                  >
                    Explore the control tower
                  </a>
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
                className="grid grid-cols-2 gap-3 sm:gap-4"
              >
                <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <Shield className="mb-7 h-5 w-5 text-blue-700 dark:text-blue-400" />
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    Protect service levels
                  </p>
                  <p className="mt-1.5 text-xs leading-5 text-slate-500 dark:text-slate-400">
                    Surface SLA exposure early and prioritize the deliveries that need action.
                  </p>
                </div>
                <div className="mt-8 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:mt-10">
                  <Route className="mb-7 h-5 w-5 text-blue-700 dark:text-blue-400" />
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    Reduce recovery waste
                  </p>
                  <p className="mt-1.5 text-xs leading-5 text-slate-500 dark:text-slate-400">
                    Compare operational impact before committing people and vehicles.
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <Clock3 className="mb-7 h-5 w-5 text-blue-700 dark:text-blue-400" />
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    Shorten time to action
                  </p>
                  <p className="mt-1.5 text-xs leading-5 text-slate-500 dark:text-slate-400">
                    Route exceptions to the right owner with clear next steps.
                  </p>
                </div>
                <div className="mt-8 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:mt-10">
                  <CheckCircle2 className="mb-7 h-5 w-5 text-blue-700 dark:text-blue-400" />
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    Prove what happened
                  </p>
                  <p className="mt-1.5 text-xs leading-5 text-slate-500 dark:text-slate-400">
                    Keep approvals, decisions, and outcomes connected in one audit trail.
                  </p>
                </div>
              </motion.div>
            </div>

            <motion.div
              id="product-preview"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="mt-16 scroll-mt-24 md:mt-20"
            >
              <ControlTowerPreview />
              <p className="mt-3 text-center text-[11px] text-slate-500 dark:text-slate-400">
                Product preview uses illustrative sample data.
              </p>
            </motion.div>
          </div>
        </section>

        {/* Capabilities */}
        <section
          id="capabilities"
          className="px-6 py-24 md:py-32 scroll-mt-20 border-t border-gray-200 dark:border-gray-800"
        >
          <div className="max-w-7xl mx-auto">
            <motion.div {...fadeUp} className="text-center mb-16">
              <h2 className="text-3xl md:text-4xl font-bold text-gray-900 dark:text-gray-100 mb-4 tracking-tight">
                One operating picture. Clear ownership at every step.
              </h2>
              <p className="text-lg text-gray-600 dark:text-gray-400 max-w-2xl mx-auto leading-relaxed">
                Connect service performance, exception recovery, and fleet execution to the outcomes
                leaders manage.
              </p>
            </motion.div>

            <div className="grid grid-cols-1 md:grid-cols-3 auto-rows-[minmax(180px,auto)] gap-5 grid-flow-dense">
              {capabilities.map((capability, index) => (
                <motion.div
                  key={capability.title}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-80px" }}
                  transition={{ duration: 0.5, delay: (index % 3) * 0.08, ease: [0.16, 1, 0.3, 1] }}
                  className={`group relative flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-white p-7 transition-colors duration-200 hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-800 ${capability.span}`}
                >
                  <div>
                    <div className="mb-5 inline-flex rounded-lg bg-slate-100 p-3 text-blue-700 dark:bg-slate-800 dark:text-blue-300">
                      <capability.icon className="h-5 w-5" />
                    </div>
                    <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
                      {capability.title}
                    </h3>
                    <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
                      {capability.description}
                    </p>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Workflow */}
        <section
          id="workflow"
          className="px-6 py-24 md:py-32 scroll-mt-20 bg-white/50 dark:bg-gray-900/30 border-y border-gray-200 dark:border-gray-800"
        >
          <div className="max-w-6xl mx-auto">
            <motion.div {...fadeUp} className="text-center mb-16">
              <h2 className="text-3xl md:text-4xl font-bold text-gray-900 dark:text-gray-100 mb-4 tracking-tight">
                A controlled exception lifecycle
              </h2>
              <p className="text-lg text-gray-600 dark:text-gray-400 max-w-2xl mx-auto leading-relaxed">
                Move from detection to an approved recovery and verified outcome—with clear owners
                and traceability at each handoff.
              </p>
            </motion.div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-6 relative">
              {workflowSteps.map((step, index) => (
                <motion.div
                  key={step.label}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-80px" }}
                  transition={{ duration: 0.5, delay: index * 0.12, ease: [0.16, 1, 0.3, 1] }}
                  className="relative rounded-xl border border-slate-200 bg-white p-7 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex items-center gap-3 mb-5">
                    <div className="rounded-lg bg-slate-100 p-3 text-blue-700 dark:bg-slate-800 dark:text-blue-300">
                      <step.icon className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-semibold tracking-wide uppercase text-blue-700 dark:text-blue-300">
                      {step.label}
                    </span>
                  </div>
                  <h3 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-3">
                    {step.title}
                  </h3>
                  <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
                    {step.description}
                  </p>
                  {index < workflowSteps.length - 1 && (
                    <div className="hidden md:flex absolute top-1/2 -right-6 -translate-y-1/2 z-10 items-center justify-center w-6 h-6 text-gray-300 dark:text-gray-600">
                      <ArrowRight className="w-5 h-5" />
                    </div>
                  )}
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Roles */}
        <section id="roles" className="px-6 py-24 md:py-32 scroll-mt-20">
          <div className="max-w-6xl mx-auto text-center">
            <motion.div {...fadeUp}>
              <h2 className="text-3xl md:text-4xl font-bold text-gray-900 dark:text-gray-100 mb-4 tracking-tight">
                Built for every seat in the operation
              </h2>
              <p className="text-lg text-gray-600 dark:text-gray-400 max-w-2xl mx-auto leading-relaxed mb-14">
                From dispatch to the boardroom, OptiMile adapts to what each role needs to see and
                do.
              </p>
            </motion.div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-14">
              {roles.map((role, index) => (
                <motion.div
                  key={role.name}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-80px" }}
                  transition={{ duration: 0.45, delay: index * 0.05, ease: [0.16, 1, 0.3, 1] }}
                  className="flex flex-col items-center gap-3 bg-white dark:bg-gray-800 rounded-xl p-5 border border-gray-100 dark:border-gray-700 hover:border-blue-200 dark:hover:border-blue-800 hover:-translate-y-1 transition-all duration-300"
                >
                  <div className="p-3 rounded-lg bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-700 dark:to-gray-800 text-gray-700 dark:text-gray-300">
                    <role.icon className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-medium text-gray-700 dark:text-gray-300 text-center leading-snug">
                    {role.name}
                  </span>
                </motion.div>
              ))}
            </div>

            <motion.button
              {...fadeUp}
              onClick={onGetStarted}
              className="inline-flex items-center justify-center gap-2 bg-blue-700 hover:bg-blue-800 text-white font-semibold px-7 py-3.5 rounded-xl shadow-lg shadow-blue-700/20 hover:shadow-xl hover:shadow-blue-700/30 hover:-translate-y-0.5 transition-all duration-200"
            >
              Sign In
              <ArrowRight className="w-4 h-4" />
            </motion.button>
          </div>
        </section>

        {/* Final CTA */}
        <section className="px-6 pb-24 md:pb-32">
          <motion.div
            {...fadeUp}
            className="max-w-5xl mx-auto rounded-3xl bg-gradient-to-br from-blue-700 to-blue-900 dark:from-blue-800 dark:to-gray-950 px-8 py-16 md:py-20 text-center relative overflow-hidden"
          >
            <div className="absolute inset-0 opacity-10 pointer-events-none">
              <div className="absolute -top-16 -right-16 w-72 h-72 bg-white rounded-full blur-3xl" />
              <div className="absolute -bottom-16 -left-16 w-72 h-72 bg-teal-300 rounded-full blur-3xl" />
            </div>
            <div className="relative">
              <h2 className="text-3xl md:text-4xl font-bold text-white mb-4 tracking-tight">
                Ready to see it in action?
              </h2>
              <p className="text-lg text-blue-100 max-w-xl mx-auto leading-relaxed mb-8">
                Sign in with your organization account. Every role you hold is one click away.
              </p>
              <button
                onClick={onGetStarted}
                className="inline-flex items-center justify-center gap-2 bg-white hover:bg-blue-50 text-blue-800 font-semibold px-7 py-3.5 rounded-xl shadow-lg hover:-translate-y-0.5 transition-all duration-200"
              >
                Get Started
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        </section>
      </main>

      {/* Footer */}
      <footer className="relative bg-white/60 dark:bg-gray-900/60 backdrop-blur-sm border-t border-gray-200 dark:border-gray-700 px-6 py-6">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row justify-between items-center gap-4 text-xs text-gray-500 dark:text-gray-400">
            <div className="flex items-center gap-2">
              <Shield className="w-3.5 h-3.5" />
              <span>Enterprise-grade security and compliance enabled</span>
            </div>
            <div>© 2025 OptiMile. All rights reserved.</div>
          </div>
        </div>
      </footer>
    </div>
  );
}
