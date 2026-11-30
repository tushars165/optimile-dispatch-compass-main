import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  CreditCard,
  MapPin,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { createTenantWithAdmin, listPlans, type PlanSummary } from "../api/superAdmin";

interface SuperAdminAddTenantProps {
  onClose: () => void;
  onSubmit: () => void;
}

export function SuperAdminAddTenant({ onClose, onSubmit }: SuperAdminAddTenantProps) {
  const [currentTab, setCurrentTab] = useState(0);
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());
  const [stepErrors, setStepErrors] = useState<string[]>([]);
  const [plans, setPlans] = useState<PlanSummary[]>([]);
  const [plansError, setPlansError] = useState<string | null>(null);
  const [plansLoading, setPlansLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    // Tab 1: Business Details
    companyName: "",
    website: "",
    industry: "",
    firstName: "",
    lastName: "",
    email: "",
    phone: "",

    // Tab 2: Location
    country: "",
    language: "",
    currency: "",
    timezone: "",
    address: "",
    city: "",
    state: "",
    zipCode: "",

    // Tab 3: Operational Scale
    staffSize: "",
    expectedVolume: "",
    multiRegion: false,

    // Tab 4: Subscription & AI
    suggestedPlan: "Pro",
    selectedPlan: "Pro",
    overrideReason: "",
    aiAllowed: true,
  });

  const tabs = [
    { id: 0, label: "Business", description: "Organization & contact", icon: Building2 },
    { id: 1, label: "Location", description: "Regional configuration", icon: MapPin },
    { id: 2, label: "Operations", description: "Scale & volume", icon: Truck },
    { id: 3, label: "Plan & access", description: "Subscription controls", icon: CreditCard },
    { id: 4, label: "Review", description: "Verify & provision", icon: ClipboardCheck },
  ];

  const navigateToStep = (step: number) => {
    setCurrentTab(step);
    setStepErrors([]);
    setSubmitError(null);
  };

  const updateField = <K extends keyof typeof formData>(field: K, value: (typeof formData)[K]) => {
    setFormData((previous) => ({ ...previous, [field]: value }));
    setStepErrors([]);
    setCompletedSteps((previous) => new Set([...previous].filter((step) => step < currentTab)));
    setSubmitError(null);
  };

  const validateStep = (step: number): string[] => {
    const errors: string[] = [];

    if (step === 0) {
      if (formData.companyName.trim().length < 2)
        errors.push("Enter a legal company name with at least 2 characters.");
      if (!formData.firstName.trim()) errors.push("Enter the primary contact’s first name.");
      if (!formData.lastName.trim()) errors.push("Enter the primary contact’s last name.");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim()))
        errors.push("Enter a valid business email address.");
      if (formData.phone.replace(/\D/g, "").length < 7)
        errors.push("Enter a valid phone number with at least 7 digits.");
      if (formData.website.trim()) {
        try {
          const website = new URL(formData.website.trim());
          if (!["http:", "https:"].includes(website.protocol))
            errors.push("Enter a valid company website starting with http:// or https://.");
        } catch {
          errors.push("Enter a valid company website starting with http:// or https://.");
        }
      }
    }

    if (step === 1 && !formData.country) {
      errors.push("Select the tenant’s primary operating country.");
    }

    if (step === 2 && !formData.staffSize && !formData.expectedVolume) {
      errors.push("Select either an organization size or an expected delivery volume.");
    }

    if (step === 3) {
      if (plansLoading) errors.push("Wait for the subscription plans to finish loading.");
      else if (plansError)
        errors.push(
          "Subscription plans could not be loaded. Resolve the plan catalog issue before continuing.",
        );
      else if (!plans.some((plan) => plan.name === formData.selectedPlan))
        errors.push("Select an available subscription plan.");
      if (formData.selectedPlan !== formData.suggestedPlan && !formData.overrideReason.trim()) {
        errors.push("Add a reason for overriding the recommended subscription plan.");
      }
    }

    return errors;
  };

  const handleNext = () => {
    const errors = validateStep(currentTab);
    if (errors.length > 0) {
      setStepErrors(errors);
      setSubmitError(null);
      return;
    }
    setCompletedSteps((previous) => new Set(previous).add(currentTab));
    setStepErrors([]);
    if (currentTab < tabs.length - 1) {
      setCurrentTab(currentTab + 1);
    }
  };

  const handlePrevious = () => {
    if (currentTab > 0) {
      navigateToStep(currentTab - 1);
    }
  };

  useEffect(() => {
    let active = true;
    listPlans()
      .then((all) => {
        if (active) setPlans(all.filter((p) => p.status === "active" && p.current));
      })
      .catch((err) => {
        if (active) setPlansError(err instanceof Error ? err.message : "Could not load plans");
      })
      .finally(() => {
        if (active) setPlansLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Recommend a tier from the operational scale answers, then map it to a plan
  const suggestedTier =
    formData.multiRegion || formData.staffSize === "100+" || formData.expectedVolume === "High"
      ? "Enterprise"
      : formData.staffSize === "1-20" || formData.expectedVolume === "Low"
        ? "Basic"
        : "Pro";
  const suggestedPlan =
    plans.find((p) => p.tier === suggestedTier)?.name ?? plans[0]?.name ?? formData.suggestedPlan;

  useEffect(() => {
    setFormData((prev) => ({
      ...prev,
      suggestedPlan,
      // follow the recommendation until the user deliberately picks something else
      selectedPlan:
        prev.selectedPlan === prev.suggestedPlan || !plans.some((p) => p.name === prev.selectedPlan)
          ? suggestedPlan
          : prev.selectedPlan,
    }));
  }, [suggestedPlan, plans]);

  const handleSubmit = async () => {
    for (let step = 0; step < tabs.length - 1; step += 1) {
      const errors = validateStep(step);
      if (errors.length > 0) {
        setCurrentTab(step);
        setStepErrors(errors);
        setSubmitError(null);
        return;
      }
    }
    setStepErrors([]);
    setSubmitError(null);
    setSubmitting(true);
    try {
      await createTenantWithAdmin({
        name: formData.companyName.trim(),
        website: formData.website.trim(),
        industry: formData.industry,
        country: formData.country,
        language: formData.language,
        currency: formData.currency,
        timezone: formData.timezone,
        address_line: formData.address.trim(),
        city: formData.city.trim(),
        region: formData.state.trim(),
        postal_code: formData.zipCode.trim(),
        staff_size: formData.staffSize,
        expected_volume: formData.expectedVolume,
        multi_region: formData.multiRegion,
        ai_allowed: formData.aiAllowed,
        plan_id: plans.find((p) => p.name === formData.selectedPlan)?.id ?? "",
        plan_override_reason:
          formData.selectedPlan !== formData.suggestedPlan ? formData.overrideReason : "",
        admin: {
          firstName: formData.firstName.trim(),
          lastName: formData.lastName.trim(),
          email: formData.email.trim(),
          phone: formData.phone.trim(),
        },
      });
      onSubmit();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Could not create the tenant");
    } finally {
      setSubmitting(false);
    }
  };

  // Auto-derive values when country is selected
  const handleCountryChange = (country: string) => {
    const countryDefaults: Record<
      string,
      { language: string; currency: string; timezone: string }
    > = {
      "United States": { language: "English (US)", currency: "USD", timezone: "America/New_York" },
      "United Kingdom": { language: "English (UK)", currency: "GBP", timezone: "Europe/London" },
      Canada: { language: "English (CA)", currency: "CAD", timezone: "America/Toronto" },
      Australia: { language: "English (AU)", currency: "AUD", timezone: "Australia/Sydney" },
      Germany: { language: "German", currency: "EUR", timezone: "Europe/Berlin" },
      France: { language: "French", currency: "EUR", timezone: "Europe/Paris" },
      Spain: { language: "Spanish", currency: "EUR", timezone: "Europe/Madrid" },
    };

    const defaults = countryDefaults[country];
    setFormData((previous) => ({
      ...previous,
      country,
      language: defaults?.language ?? "",
      currency: defaults?.currency ?? "",
      timezone: defaults?.timezone ?? "",
    }));
    setStepErrors([]);
    setCompletedSteps((previous) => new Set([...previous].filter((step) => step < currentTab)));
  };

  return (
    <div className="min-h-full bg-slate-50/80 dark:bg-slate-950/60">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
          <div>
            <button
              type="button"
              onClick={onClose}
              className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to tenants
            </button>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700 dark:text-blue-400">
              Platform governance
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Provision a tenant
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Configure the organization, operating profile, and access controls.
            </p>
          </div>
          <div className="hidden items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs text-muted-foreground sm:flex">
            <ShieldCheck className="h-4 w-4 text-blue-700 dark:text-blue-400" />
            Admin-controlled setup
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-5 py-6 sm:px-8 sm:py-8 md:grid-cols-[250px_minmax(0,1fr)] md:gap-8">
        <aside className="md:sticky md:top-6 md:self-start">
          <div className="mb-3 flex items-center justify-between px-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Setup progress
            </p>
            <p className="text-xs font-medium text-muted-foreground">
              Step {currentTab + 1} of {tabs.length}
            </p>
          </div>
          <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-blue-600 transition-all duration-300"
              style={{ width: `${(currentTab / (tabs.length - 1)) * 100}%` }}
            />
          </div>
          <nav
            aria-label="Tenant setup steps"
            className="flex gap-2 overflow-x-auto pb-2 md:flex-col md:overflow-visible md:pb-0"
          >
            {tabs.map((tab, index) => {
              const StepIcon = tab.icon;
              const isCurrent = currentTab === index;
              const isComplete = completedSteps.has(index);
              const isAvailable = index <= currentTab || isComplete;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={isCurrent ? "step" : undefined}
                  aria-disabled={!isAvailable}
                  disabled={!isAvailable}
                  onClick={() => {
                    if (isAvailable) {
                      navigateToStep(index);
                    }
                  }}
                  className={`flex min-w-[145px] items-center gap-3 rounded-xl border p-3 text-left transition-colors md:min-w-0 md:p-3.5 ${
                    isCurrent
                      ? "border-blue-300 bg-blue-50 shadow-sm dark:border-blue-900 dark:bg-blue-950/50"
                      : isComplete
                        ? "border-emerald-200 bg-white hover:bg-emerald-50 dark:border-emerald-950 dark:bg-slate-900 dark:hover:bg-emerald-950/30"
                        : "border-border bg-card text-muted-foreground"
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      isCurrent
                        ? "bg-blue-700 text-white"
                        : isComplete
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                          : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {isComplete ? <Check className="h-4 w-4" /> : <StepIcon className="h-4 w-4" />}
                  </span>
                  <span className="min-w-0">
                    <span
                      className={`block truncate text-xs font-semibold ${isCurrent ? "text-blue-950 dark:text-blue-100" : "text-foreground"}`}
                    >
                      {tab.label}
                    </span>
                    <span className="mt-0.5 hidden text-[11px] text-muted-foreground md:block">
                      {tab.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </nav>
          <div className="mt-5 hidden rounded-xl border border-border bg-card p-4 md:block">
            <div className="flex items-center gap-2 text-sm font-medium text-foreground">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Controlled provisioning
            </div>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              Tenant access and plan assignment are recorded as part of the platform governance
              process.
            </p>
          </div>
        </aside>

        <main className="min-w-0">
          <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
            <div className="border-b border-border px-5 py-5 sm:px-8">
              <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
                Step {currentTab + 1} / {tabs.length}
              </p>
              <h2 className="mt-1 text-xl font-semibold text-foreground">
                {currentTab === 0 && "Business details"}
                {currentTab === 1 && "Location & regional settings"}
                {currentTab === 2 && "Operational scale"}
                {currentTab === 3 && "Subscription & AI access"}
                {currentTab === 4 && "Review tenant setup"}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {tabs[currentTab]?.description ?? ""}
              </p>
            </div>

            {stepErrors.length > 0 && (
              <div
                role="alert"
                aria-live="polite"
                className="mx-5 mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200 sm:mx-8"
              >
                <p className="font-semibold">Complete this step before continuing:</p>
                <ul className="mt-1 list-inside list-disc space-y-0.5">
                  {stepErrors.map((error) => (
                    <li key={error}>{error}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="space-y-6 p-5 sm:p-8">
              {/* TAB 1: BUSINESS DETAILS */}
              {currentTab === 0 && (
                <div className="space-y-6">
                  <div>
                    <h3 className="text-foreground mb-4">Business Information</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="md:col-span-2">
                        <label className="block text-sm text-foreground mb-2">
                          Legal Company Name <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={formData.companyName}
                          onChange={(e) => updateField("companyName", e.target.value)}
                          required
                          className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                          placeholder="Enter legal company name"
                        />
                      </div>

                      <div>
                        <label className="block text-sm text-foreground mb-2">
                          Company Website
                        </label>
                        <input
                          type="url"
                          value={formData.website}
                          onChange={(e) => updateField("website", e.target.value)}
                          className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                          placeholder="https://example.com"
                        />
                      </div>

                      <div>
                        <label className="block text-sm text-foreground mb-2">
                          Business Type / Industry{" "}
                          <span className="text-muted-foreground">(Optional)</span>
                        </label>
                        <select
                          value={formData.industry}
                          onChange={(e) => updateField("industry", e.target.value)}
                          className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          <option value="">Select industry</option>
                          <option value="logistics">Logistics & Transportation</option>
                          <option value="ecommerce">E-Commerce & Retail</option>
                          <option value="food">Food & Beverage Delivery</option>
                          <option value="healthcare">Healthcare Delivery</option>
                          <option value="other">Other</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-foreground mb-4">Primary Contact</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm text-foreground mb-2">
                          First Name <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={formData.firstName}
                          onChange={(e) => updateField("firstName", e.target.value)}
                          required
                          className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                          placeholder="John"
                        />
                      </div>

                      <div>
                        <label className="block text-sm text-foreground mb-2">
                          Last Name <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={formData.lastName}
                          onChange={(e) => updateField("lastName", e.target.value)}
                          required
                          className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                          placeholder="Doe"
                        />
                      </div>

                      <div>
                        <label className="block text-sm text-foreground mb-2">
                          Business Email <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="email"
                          value={formData.email}
                          onChange={(e) => updateField("email", e.target.value)}
                          required
                          className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                          placeholder="john.doe@company.com"
                        />
                      </div>

                      <div>
                        <label className="block text-sm text-foreground mb-2">
                          Phone Number <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="tel"
                          value={formData.phone}
                          onChange={(e) => updateField("phone", e.target.value)}
                          required
                          className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                          placeholder="+1 (555) 123-4567"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: LOCATION & REGIONAL SETTINGS */}
              {currentTab === 1 && (
                <div className="space-y-6">
                  <div>
                    <h3 className="text-foreground mb-4">Regional Configuration</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="md:col-span-2">
                        <label className="block text-sm text-foreground mb-2">
                          Country <span className="text-red-500">*</span>
                        </label>
                        <select
                          value={formData.country}
                          onChange={(e) => handleCountryChange(e.target.value)}
                          required
                          className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          <option value="">Select country</option>
                          <option value="United States">United States</option>
                          <option value="United Kingdom">United Kingdom</option>
                          <option value="Canada">Canada</option>
                          <option value="Australia">Australia</option>
                          <option value="Germany">Germany</option>
                          <option value="France">France</option>
                          <option value="Spain">Spain</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-sm text-foreground mb-2">
                          Default Language{" "}
                          <span className="text-muted-foreground">(Auto-derived)</span>
                        </label>
                        <input
                          type="text"
                          value={formData.language}
                          onChange={(e) => updateField("language", e.target.value)}
                          className="w-full px-3 py-2 border border-border rounded-lg bg-muted"
                          placeholder="Auto-filled based on country"
                        />
                      </div>

                      <div>
                        <label className="block text-sm text-foreground mb-2">
                          Currency <span className="text-muted-foreground">(Auto-derived)</span>
                        </label>
                        <input
                          type="text"
                          value={formData.currency}
                          onChange={(e) => updateField("currency", e.target.value)}
                          className="w-full px-3 py-2 border border-border rounded-lg bg-muted"
                          placeholder="Auto-filled based on country"
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-sm text-foreground mb-2">
                          Time Zone <span className="text-muted-foreground">(Auto-derived)</span>
                        </label>
                        <input
                          type="text"
                          value={formData.timezone}
                          onChange={(e) => updateField("timezone", e.target.value)}
                          className="w-full px-3 py-2 border border-border rounded-lg bg-muted"
                          placeholder="Auto-filled based on country"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-foreground mb-4">Structured Address</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="md:col-span-2">
                        <label className="block text-sm text-foreground mb-2">Address Line</label>
                        <input
                          type="text"
                          value={formData.address}
                          onChange={(e) => updateField("address", e.target.value)}
                          className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                          placeholder="123 Main Street"
                        />
                      </div>

                      <div>
                        <label className="block text-sm text-foreground mb-2">City</label>
                        <input
                          type="text"
                          value={formData.city}
                          onChange={(e) => updateField("city", e.target.value)}
                          className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                          placeholder="New York"
                        />
                      </div>

                      <div>
                        <label className="block text-sm text-foreground mb-2">
                          State / Province
                        </label>
                        <input
                          type="text"
                          value={formData.state}
                          onChange={(e) => updateField("state", e.target.value)}
                          className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                          placeholder="NY"
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-sm text-foreground mb-2">
                          Zip / Postal Code
                        </label>
                        <input
                          type="text"
                          value={formData.zipCode}
                          onChange={(e) => updateField("zipCode", e.target.value)}
                          className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                          placeholder="10001"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: OPERATIONAL SCALE */}
              {currentTab === 2 && (
                <div className="space-y-6">
                  <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                    <p className="text-blue-900 text-sm">
                      <strong>Note:</strong> This information is used to recommend the appropriate
                      subscription plan. It does not configure operational settings.
                    </p>
                  </div>

                  <div>
                    <h3 className="text-foreground mb-4">Organization Size</h3>
                    <div className="space-y-3">
                      <label className="flex items-center gap-3 p-4 border border-border rounded-lg cursor-pointer hover:bg-accent transition-colors">
                        <input
                          type="radio"
                          name="staffSize"
                          value="1-20"
                          checked={formData.staffSize === "1-20"}
                          onChange={(e) => {
                            updateField("staffSize", e.target.value);
                            setFormData((previous) => ({ ...previous, expectedVolume: "" }));
                          }}
                          className="w-4 h-4"
                        />
                        <div>
                          <p className="text-foreground">Small (1-20 staff)</p>
                          <p className="text-muted-foreground text-sm">
                            Early-stage or small operations
                          </p>
                        </div>
                      </label>

                      <label className="flex items-center gap-3 p-4 border border-border rounded-lg cursor-pointer hover:bg-accent transition-colors">
                        <input
                          type="radio"
                          name="staffSize"
                          value="21-100"
                          checked={formData.staffSize === "21-100"}
                          onChange={(e) => {
                            updateField("staffSize", e.target.value);
                            setFormData((previous) => ({ ...previous, expectedVolume: "" }));
                          }}
                          className="w-4 h-4"
                        />
                        <div>
                          <p className="text-foreground">Medium (21-100 staff)</p>
                          <p className="text-muted-foreground text-sm">
                            Growing business with regional operations
                          </p>
                        </div>
                      </label>

                      <label className="flex items-center gap-3 p-4 border border-border rounded-lg cursor-pointer hover:bg-accent transition-colors">
                        <input
                          type="radio"
                          name="staffSize"
                          value="100+"
                          checked={formData.staffSize === "100+"}
                          onChange={(e) => {
                            updateField("staffSize", e.target.value);
                            setFormData((previous) => ({ ...previous, expectedVolume: "" }));
                          }}
                          className="w-4 h-4"
                        />
                        <div>
                          <p className="text-foreground">Large (100+ staff)</p>
                          <p className="text-muted-foreground text-sm">
                            Enterprise-scale operations
                          </p>
                        </div>
                      </label>
                    </div>
                  </div>

                  <div className="text-center text-muted-foreground">OR</div>

                  <div>
                    <h3 className="text-foreground mb-4">Expected Volume</h3>
                    <div className="space-y-3">
                      <label className="flex items-center gap-3 p-4 border border-border rounded-lg cursor-pointer hover:bg-accent transition-colors">
                        <input
                          type="radio"
                          name="expectedVolume"
                          value="Low"
                          checked={formData.expectedVolume === "Low"}
                          onChange={(e) => {
                            updateField("expectedVolume", e.target.value);
                            setFormData((previous) => ({ ...previous, staffSize: "" }));
                          }}
                          className="w-4 h-4"
                        />
                        <div>
                          <p className="text-foreground">Low Volume</p>
                          <p className="text-muted-foreground text-sm">
                            &lt; 1,000 deliveries/month
                          </p>
                        </div>
                      </label>

                      <label className="flex items-center gap-3 p-4 border border-border rounded-lg cursor-pointer hover:bg-accent transition-colors">
                        <input
                          type="radio"
                          name="expectedVolume"
                          value="Medium"
                          checked={formData.expectedVolume === "Medium"}
                          onChange={(e) => {
                            updateField("expectedVolume", e.target.value);
                            setFormData((previous) => ({ ...previous, staffSize: "" }));
                          }}
                          className="w-4 h-4"
                        />
                        <div>
                          <p className="text-foreground">Medium Volume</p>
                          <p className="text-muted-foreground text-sm">
                            1,000 - 10,000 deliveries/month
                          </p>
                        </div>
                      </label>

                      <label className="flex items-center gap-3 p-4 border border-border rounded-lg cursor-pointer hover:bg-accent transition-colors">
                        <input
                          type="radio"
                          name="expectedVolume"
                          value="High"
                          checked={formData.expectedVolume === "High"}
                          onChange={(e) => {
                            updateField("expectedVolume", e.target.value);
                            setFormData((previous) => ({ ...previous, staffSize: "" }));
                          }}
                          className="w-4 h-4"
                        />
                        <div>
                          <p className="text-foreground">High Volume</p>
                          <p className="text-muted-foreground text-sm">
                            &gt; 10,000 deliveries/month
                          </p>
                        </div>
                      </label>
                    </div>
                  </div>

                  <div>
                    <label className="flex items-center gap-3 p-4 border border-border rounded-lg cursor-pointer hover:bg-accent transition-colors">
                      <input
                        type="checkbox"
                        checked={formData.multiRegion}
                        onChange={(e) => updateField("multiRegion", e.target.checked)}
                        className="w-4 h-4"
                      />
                      <div>
                        <p className="text-foreground">Multi-region operations</p>
                        <p className="text-muted-foreground text-sm">
                          Operates across multiple geographic regions
                        </p>
                      </div>
                    </label>
                  </div>
                </div>
              )}

              {/* TAB 4: SUBSCRIPTION & AI ACCESS */}
              {currentTab === 3 && (
                <div className="space-y-6">
                  <div>
                    <h3 className="text-foreground mb-4">Subscription Plan</h3>

                    <div className="p-4 bg-green-50 border border-green-200 rounded-lg mb-4">
                      <p className="text-green-900 text-sm mb-2">
                        <strong>System Recommendation:</strong> Based on provided information
                      </p>
                      <p className="text-green-700">
                        Suggested Plan: <strong>{formData.suggestedPlan}</strong>
                      </p>
                      <p className="text-green-600 text-sm mt-1">
                        Currency: {formData.currency || "USD"}
                      </p>
                    </div>

                    <div className="space-y-3">
                      {plans.length === 0 && (
                        <p className="text-muted-foreground text-sm">
                          {plansError ??
                            (plansLoading
                              ? "Loading plans…"
                              : "No active subscription plans are available.")}
                        </p>
                      )}
                      {plans.map((plan) => {
                        const selected = formData.selectedPlan === plan.name;
                        const price = plan.current?.price_monthly ?? 0;
                        return (
                          <label
                            key={plan.id}
                            className={`flex items-center gap-3 p-4 border-2 rounded-lg cursor-pointer transition-colors ${
                              selected
                                ? "border-green-500 bg-green-50"
                                : "border-border hover:bg-accent"
                            }`}
                          >
                            <input
                              type="radio"
                              name="plan"
                              value={plan.name}
                              checked={selected}
                              onChange={(e) => updateField("selectedPlan", e.target.value)}
                              className="w-4 h-4"
                            />
                            <div className="flex-1">
                              <div className="flex items-center justify-between mb-1">
                                <p className="text-foreground">
                                  {plan.name}
                                  {plan.name === suggestedPlan && " (Recommended)"}
                                </p>
                                <p className="text-foreground">
                                  {price > 0 ? `$${price.toLocaleString()}/month` : "Price not set"}
                                </p>
                              </div>
                              <p className="text-muted-foreground text-sm">
                                {plan.description ?? `${plan.tier} tier`}
                              </p>
                            </div>
                          </label>
                        );
                      })}
                    </div>

                    {formData.selectedPlan !== formData.suggestedPlan && (
                      <div className="mt-4">
                        <label className="block text-sm text-foreground mb-2">
                          Override Reason <span className="text-red-500">*</span>
                        </label>
                        <textarea
                          value={formData.overrideReason}
                          onChange={(e) => updateField("overrideReason", e.target.value)}
                          className="w-full px-3 py-2 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                          rows={3}
                          placeholder="Explain why you're overriding the system recommendation..."
                        />
                      </div>
                    )}
                  </div>

                  <div>
                    <h3 className="text-foreground mb-4">AI Access Control</h3>

                    <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg mb-4">
                      <p className="text-amber-900 text-sm">
                        <strong>Important:</strong> If AI is disabled, the Tenant Admin cannot
                        re-enable it. This is a platform-level restriction.
                      </p>
                    </div>

                    <div className="space-y-3">
                      <label className="flex items-center gap-3 p-4 border-2 border-green-500 bg-green-50 rounded-lg cursor-pointer">
                        <input
                          type="radio"
                          name="aiAllowed"
                          checked={formData.aiAllowed === true}
                          onChange={() => updateField("aiAllowed", true)}
                          className="w-4 h-4"
                        />
                        <div>
                          <p className="text-foreground">AI Allowed (Default)</p>
                          <p className="text-muted-foreground text-sm">
                            Tenant can use AI features globally
                          </p>
                        </div>
                      </label>

                      <label className="flex items-center gap-3 p-4 border-2 border-border rounded-lg cursor-pointer hover:bg-accent transition-colors">
                        <input
                          type="radio"
                          name="aiAllowed"
                          checked={formData.aiAllowed === false}
                          onChange={() => updateField("aiAllowed", false)}
                          className="w-4 h-4"
                        />
                        <div>
                          <p className="text-foreground">AI Disabled</p>
                          <p className="text-muted-foreground text-sm">
                            AI features disabled globally for this tenant
                          </p>
                        </div>
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 5: REVIEW & CREATE */}
              {currentTab === 4 && (
                <div className="space-y-6">
                  <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                    <p className="text-blue-900 text-sm">
                      Review all information before creating the tenant. Once created, a Tenant
                      Admin invitation will be sent automatically.
                    </p>
                  </div>

                  <div className="space-y-6">
                    {/* Business Details Summary */}
                    <div className="border border-border rounded-lg p-4">
                      <h3 className="text-foreground mb-3 flex items-center justify-between">
                        Business Details
                        <button
                          type="button"
                          onClick={() => navigateToStep(0)}
                          className="text-blue-600 hover:text-blue-800 text-sm"
                        >
                          Edit
                        </button>
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                        <div>
                          <p className="text-muted-foreground">Company Name</p>
                          <p className="text-foreground">{formData.companyName || "-"}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Website</p>
                          <p className="text-foreground">{formData.website || "-"}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Primary Contact</p>
                          <p className="text-foreground">
                            {formData.firstName} {formData.lastName}
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Email</p>
                          <p className="text-foreground">{formData.email || "-"}</p>
                        </div>
                      </div>
                    </div>

                    {/* Location Summary */}
                    <div className="border border-border rounded-lg p-4">
                      <h3 className="text-foreground mb-3 flex items-center justify-between">
                        Location & Regional Settings
                        <button
                          type="button"
                          onClick={() => navigateToStep(1)}
                          className="text-blue-600 hover:text-blue-800 text-sm"
                        >
                          Edit
                        </button>
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                        <div>
                          <p className="text-muted-foreground">Country</p>
                          <p className="text-foreground">{formData.country || "-"}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Language</p>
                          <p className="text-foreground">{formData.language || "-"}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Currency</p>
                          <p className="text-foreground">{formData.currency || "-"}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Time Zone</p>
                          <p className="text-foreground">{formData.timezone || "-"}</p>
                        </div>
                      </div>
                    </div>

                    {/* Scale Summary */}
                    <div className="border border-border rounded-lg p-4">
                      <h3 className="text-foreground mb-3 flex items-center justify-between">
                        Operational Scale
                        <button
                          type="button"
                          onClick={() => navigateToStep(2)}
                          className="text-blue-600 hover:text-blue-800 text-sm"
                        >
                          Edit
                        </button>
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                        <div>
                          <p className="text-muted-foreground">Scale Indicator</p>
                          <p className="text-foreground">
                            {formData.staffSize && `Staff Size: ${formData.staffSize}`}
                            {formData.expectedVolume && `Volume: ${formData.expectedVolume}`}
                            {!formData.staffSize && !formData.expectedVolume && "-"}
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Multi-region</p>
                          <p className="text-foreground">{formData.multiRegion ? "Yes" : "No"}</p>
                        </div>
                      </div>
                    </div>

                    {/* Subscription Summary */}
                    <div className="border border-border rounded-lg p-4">
                      <h3 className="text-foreground mb-3 flex items-center justify-between">
                        Subscription & AI Access
                        <button
                          type="button"
                          onClick={() => navigateToStep(3)}
                          className="text-blue-600 hover:text-blue-800 text-sm"
                        >
                          Edit
                        </button>
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                        <div>
                          <p className="text-muted-foreground">Subscription Plan</p>
                          <p className="text-foreground">{formData.selectedPlan}</p>
                          {formData.selectedPlan !== formData.suggestedPlan && (
                            <p className="text-amber-700 text-xs mt-1">
                              (Override from {formData.suggestedPlan})
                            </p>
                          )}
                        </div>
                        <div>
                          <p className="text-muted-foreground">AI Access</p>
                          <p className="text-foreground">
                            {formData.aiAllowed ? "Allowed" : "Disabled"}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
                    <p className="text-green-900 text-sm">
                      <strong>Next Steps:</strong>
                    </p>
                    <ul className="list-disc list-inside text-green-700 text-sm mt-2 space-y-1">
                      <li>Tenant will be created in "Requested" status</li>
                      <li>Tenant Admin invitation sent to {formData.email}</li>
                      <li>Status history entry recorded</li>
                      <li>You can activate the tenant after creation</li>
                    </ul>
                  </div>
                </div>
              )}
            </div>

            {submitError && (
              <div
                role="alert"
                className="border-t border-red-200 bg-red-50 px-5 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200 sm:px-8"
              >
                {submitError}
              </div>
            )}

            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/40 px-5 py-4 sm:px-8">
              <button
                type="button"
                onClick={handlePrevious}
                disabled={currentTab === 0 || submitting}
                className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground transition hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </button>

              {currentTab < tabs.length - 1 ? (
                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                >
                  Continue to {tabs[currentTab + 1]?.label ?? "next step"}
                  <ChevronRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Check className="h-4 w-4" />
                  {submitting ? "Creating tenant…" : "Create tenant"}
                </button>
              )}
            </footer>
          </section>
        </main>
      </div>
    </div>
  );
}
