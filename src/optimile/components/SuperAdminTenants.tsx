import { useState } from "react";
import { SuperAdminTenantManagement } from "./SuperAdminTenantManagement";
import { SuperAdminTenantProfile } from "./SuperAdminTenantProfile";
import { UserAccessManagement } from "./UserAccessManagement";
import { FormMessage } from "./AuthShell";

export function SuperAdminTenants({
  initialTenantId = null,
  tenantCreationNotice = false,
  onAddTenant,
}: {
  initialTenantId?: string | null;
  tenantCreationNotice?: boolean;
  onAddTenant: () => void;
}) {
  // opened directly when arriving from another module (e.g. a support ticket)
  const [selectedTenantId, setSelectedTenantId] = useState<string | null>(initialTenantId);
  const [managingUsers, setManagingUsers] = useState<{ id: string; name: string } | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = () => setRefreshKey((k) => k + 1);

  const handleViewTenant = (tenantId: string) => {
    setSelectedTenantId(tenantId);
  };

  const handleCloseTenantProfile = () => {
    setSelectedTenantId(null);
  };

  if (managingUsers) {
    return (
      <UserAccessManagement
        tenantId={managingUsers.id}
        tenantName={managingUsers.name}
        onBack={() => {
          setManagingUsers(null);
          refresh();
        }}
      />
    );
  }

  return (
    <>
      {tenantCreationNotice && (
        <div className="mx-auto max-w-7xl px-4 pt-4 sm:px-6">
          <FormMessage tone="success">
            Tenant created in Requested status. Invitation sent to the Tenant Admin.
          </FormMessage>
        </div>
      )}
      <SuperAdminTenantManagement
        onViewTenant={handleViewTenant}
        onAddTenant={onAddTenant}
        refreshKey={refreshKey}
      />

      {selectedTenantId && (
        <SuperAdminTenantProfile
          tenantId={selectedTenantId}
          onClose={handleCloseTenantProfile}
          onChanged={refresh}
          onManageUsers={(id, name) => {
            setSelectedTenantId(null);
            setManagingUsers({ id, name });
          }}
        />
      )}
    </>
  );
}
