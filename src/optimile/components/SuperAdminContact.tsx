import { useState } from 'react';
import { SuperAdminContactOverview } from './SuperAdminContactOverview';
import { SuperAdminTicketList } from './SuperAdminTicketList';
import { SuperAdminTicketDetail } from './SuperAdminTicketDetail';

interface SuperAdminContactProps {
  onNavigateToTenant?: (tenantId: string) => void;
}

export function SuperAdminContact({ onNavigateToTenant }: SuperAdminContactProps) {
  const [currentView, setCurrentView] = useState<'overview' | 'tickets'>('overview');
  const [showTicketDetail, setShowTicketDetail] = useState(false);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const handleViewTickets = () => {
    setCurrentView('tickets');
  };

  const handleBackToOverview = () => {
    setCurrentView('overview');
  };

  const handleViewTicket = (ticketId: string) => {
    setSelectedTicketId(ticketId);
    setShowTicketDetail(true);
  };

  const handleCloseTicket = () => {
    setShowTicketDetail(false);
    setSelectedTicketId(null);
  };

  const handleNavigateToTenant = (tenantId: string) => {
    setShowTicketDetail(false);
    onNavigateToTenant?.(tenantId);
  };

  return (
    <>
      {currentView === 'overview' && (
        <SuperAdminContactOverview onViewTickets={handleViewTickets} refreshKey={refreshKey} />
      )}
      
      {currentView === 'tickets' && (
        <SuperAdminTicketList 
          onBack={handleBackToOverview}
          onViewTicket={handleViewTicket}
          refreshKey={refreshKey}
        />
      )}
      
      {showTicketDetail && selectedTicketId && (
        <SuperAdminTicketDetail 
          ticketId={selectedTicketId}
          onClose={handleCloseTicket}
          onNavigateToTenant={handleNavigateToTenant}
          onChanged={() => setRefreshKey((k) => k + 1)}
        />
      )}
    </>
  );
}
