'use client';

import React from 'react';
import { useParams, useRouter } from 'next/navigation';
import MentorPortal from '@/frontend/components/mentor/MentorPortal';
import { MentorStartupDrawer } from '@/frontend/components/mentor/MentorStartupDrawer';

export default function MentorStartupDetailOverlayPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  return (
    <>
      <MentorPortal initialRoute="startups" />
      <MentorStartupDrawer
        startupId={id || null}
        onClose={() => router.push('/mentor/startups', { scroll: false })}
      />
    </>
  );
}
