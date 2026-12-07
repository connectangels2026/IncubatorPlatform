'use client';

import React from 'react';
import ProtectedRoute from '@/frontend/components/ProtectedRoute';
import MentorPortal from '@/frontend/components/mentor/MentorPortal';

export default function MentorPoliciesPage() {
  return (
    <ProtectedRoute>
      <MentorPortal initialRoute="policies" />
    </ProtectedRoute>
  );
}
