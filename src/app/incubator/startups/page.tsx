'use client';

import React from 'react';
import { StartupsPage } from '@/frontend/components/startups/StartupsPage';

// Note: src/app/incubator/layout.tsx already wraps this route in <ProtectedRoute>.
export default function StartupsDirectoryRoute() {
  return <StartupsPage />;
}
