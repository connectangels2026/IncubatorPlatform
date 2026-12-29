'use client';

import React from 'react';
import ProtectedRoute from '@/frontend/components/ProtectedRoute';
import { useAuth } from '@/frontend/context/AuthContext';
import { useIncubatorRealtime } from '@/frontend/lib/incubatorCache';

function IncubatorLiveSync() {
  const { user, organization } = useAuth();
  useIncubatorRealtime(organization?.id || (user as any)?.organization_id);
  return null;
}

export default function DashboardLayoutWrapper({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute>
      <IncubatorLiveSync />
      {children}
    </ProtectedRoute>
  );
}
