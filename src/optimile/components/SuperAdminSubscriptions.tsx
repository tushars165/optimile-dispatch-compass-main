import { useState } from 'react';
import { SuperAdminSubscriptionOverview } from './SuperAdminSubscriptionOverview';
import { SuperAdminPlanManagement } from './SuperAdminPlanManagement';
import { SuperAdminCreateEditPlan } from './SuperAdminCreateEditPlan';
import { FormMessage } from './AuthShell';

export function SuperAdminSubscriptions() {
  const [currentView, setCurrentView] = useState<'overview' | 'plans'>('overview');
  const [showCreateEditPlan, setShowCreateEditPlan] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  const handleViewPlans = () => {
    setCurrentView('plans');
  };

  const handleBackToOverview = () => {
    setCurrentView('overview');
  };

  const handleCreatePlan = () => {
    setNotice(null);
    setSelectedPlanId(null);
    setShowCreateEditPlan(true);
  };

  const handleViewPlan = (planId: string) => {
    setNotice(null);
    setSelectedPlanId(planId);
    setShowCreateEditPlan(true);
  };

  const handleClosePlan = () => {
    setShowCreateEditPlan(false);
    setSelectedPlanId(null);
  };

  const handleSavePlan = (message: string) => {
    setShowCreateEditPlan(false);
    setSelectedPlanId(null);
    setNotice(message);
    setRefreshKey((k) => k + 1);
  };

  return (
    <>
      {notice && (
        <div className="px-4 sm:px-6 pt-4 max-w-7xl mx-auto">
          <FormMessage tone="success">{notice}</FormMessage>
        </div>
      )}

      {currentView === 'overview' && (
        <SuperAdminSubscriptionOverview onViewPlans={handleViewPlans} refreshKey={refreshKey} />
      )}
      
      {currentView === 'plans' && (
        <SuperAdminPlanManagement 
          onBack={handleBackToOverview}
          onViewPlan={handleViewPlan}
          onCreatePlan={handleCreatePlan}
          refreshKey={refreshKey}
        />
      )}
      
      {showCreateEditPlan && (
        <SuperAdminCreateEditPlan 
          {...(selectedPlanId ? { planId: selectedPlanId } : {})}
          onClose={handleClosePlan}
          onSave={handleSavePlan}
        />
      )}
    </>
  );
}
