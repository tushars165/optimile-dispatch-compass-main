import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { createTenantWithAdmin, listPlans } = vi.hoisted(() => ({
  createTenantWithAdmin: vi.fn(),
  listPlans: vi.fn(),
}));

vi.mock("../optimile/api/superAdmin", () => ({
  createTenantWithAdmin,
  listPlans,
}));

import { SuperAdminAddTenant } from "../optimile/components/SuperAdminAddTenant";

describe("Super Admin tenant provisioning", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listPlans.mockResolvedValue([
      {
        id: "basic-plan",
        name: "Basic",
        tier: "Basic",
        status: "active",
        current: { price_monthly: 49 },
        description: "For smaller delivery operations",
      },
      {
        id: "pro-plan",
        name: "Pro",
        tier: "Pro",
        status: "active",
        current: { price_monthly: 149 },
        description: "For growing delivery operations",
      },
      {
        id: "enterprise-plan",
        name: "Enterprise",
        tier: "Enterprise",
        status: "active",
        current: { price_monthly: 499 },
        description: "For large delivery operations",
      },
    ]);
    createTenantWithAdmin.mockResolvedValue(undefined);
  });

  it("requires valid information at each step before creating a tenant", async () => {
    const onSubmit = vi.fn();
    render(<SuperAdminAddTenant onClose={vi.fn()} onSubmit={onSubmit} />);
    await act(async () => {
      await Promise.resolve();
    });

    fireEvent.click(screen.getByRole("button", { name: "Continue to Location" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a legal company name");
    expect(screen.getByRole("heading", { name: "Business details" })).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("Enter legal company name"), {
      target: { value: "Northstar Logistics" },
    });
    fireEvent.change(screen.getByPlaceholderText("John"), { target: { value: "Jordan" } });
    fireEvent.change(screen.getByPlaceholderText("Doe"), { target: { value: "Lee" } });
    fireEvent.change(screen.getByPlaceholderText("john.doe@company.com"), {
      target: { value: "jordan@northstar.example" },
    });
    fireEvent.change(screen.getByPlaceholderText("+1 (555) 123-4567"), {
      target: { value: "+1 555 123 4567" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Continue to Location" }));

    fireEvent.click(screen.getByRole("button", { name: "Continue to Operations" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Select the tenant’s primary operating country",
    );
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "Canada" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue to Operations" }));

    fireEvent.click(screen.getByRole("button", { name: "Continue to Plan & access" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Select either an organization size or an expected delivery volume",
    );
    fireEvent.click(screen.getByLabelText(/Medium \(21-100 staff\)/));
    fireEvent.click(screen.getByRole("button", { name: "Continue to Plan & access" }));

    await waitFor(() => expect(screen.getByRole("radio", { name: /Basic/ })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("radio", { name: /Basic/ }));
    fireEvent.click(screen.getByRole("button", { name: "Continue to Review" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Add a reason for overriding the recommended subscription plan",
    );

    fireEvent.change(
      screen.getByPlaceholderText("Explain why you're overriding the system recommendation..."),
      {
        target: { value: "Initial rollout is limited to one depot." },
      },
    );
    fireEvent.click(screen.getByRole("button", { name: "Continue to Review" }));
    expect(screen.getByRole("heading", { name: "Review tenant setup" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Create tenant" }));
    await waitFor(() => expect(createTenantWithAdmin).toHaveBeenCalledOnce());
    expect(onSubmit).toHaveBeenCalledOnce();
  });
});
