import { SuperAdminContact } from './SuperAdminContact';

export function SuperAdminSupport({ onNavigateToTenant }: { onNavigateToTenant?: (tenantId: string) => void }) {
  return <SuperAdminContact {...(onNavigateToTenant ? { onNavigateToTenant } : {})} />;
}
