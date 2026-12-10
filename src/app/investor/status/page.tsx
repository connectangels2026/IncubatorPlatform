'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Clock, Loader2, LogOut, XCircle } from 'lucide-react';
import { supabase } from '@/backend/lib/supabase';
import Logo from '@/frontend/components/ui/Logo';

export default function InvestorStatusPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<any>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session?.user) {
          router.replace('/login');
          return;
        }
        const { data } = await supabase
          .from('investor_profiles')
          .select('full_name, organization_name, investor_type, status, submitted_at')
          .eq('user_id', session.user.id)
          .maybeSingle();

        if (!active) return;
        if (!data || data.status === 'draft') {
          router.replace('/investor/onboarding');
          return;
        }
        setProfile(data);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [router]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.replace('/login');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f8fafc] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  const status = profile?.status || 'pending';

  return (
    <div className="relative min-h-screen bg-[#f8fafc] flex flex-col justify-between p-6 sm:p-10 overflow-hidden">
      <div className="relative z-10">
        <Logo size="md" href="/" />
      </div>

      <div className="relative z-10 max-w-lg w-full mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-center space-y-5">
        <div
          className={`w-14 h-14 rounded-2xl mx-auto flex items-center justify-center ${
            status === 'approved'
              ? 'bg-emerald-50 text-emerald-600'
              : status === 'rejected'
                ? 'bg-rose-50 text-rose-600'
                : 'bg-amber-50 text-amber-600'
          }`}
        >
          {status === 'approved' ? (
            <CheckCircle2 className="w-7 h-7" />
          ) : status === 'rejected' ? (
            <XCircle className="w-7 h-7" />
          ) : (
            <Clock className="w-7 h-7" />
          )}
        </div>

        <div className="space-y-1.5">
          <h1 className="text-xl font-extrabold text-slate-900">
            {status === 'approved'
              ? 'Investor Application Approved'
              : status === 'rejected'
                ? 'Application Not Approved'
                : 'Application Under Review'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            {status === 'approved'
              ? 'Your investor profile has been verified and approved by our team.'
              : status === 'rejected'
                ? 'Please contact support for more details regarding your investor application.'
                : 'Thank you for submitting your investor profile. Our admin team is reviewing your application and will notify you once approved.'}
          </p>
        </div>

        {profile && (
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 text-left text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-500">Applicant</span>
              <span className="font-semibold text-slate-900">{profile.full_name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Organization</span>
              <span className="font-semibold text-slate-900">
                {profile.organization_name} ({profile.investor_type})
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Status</span>
              <span className="font-semibold capitalize text-amber-700">{status}</span>
            </div>
          </div>
        )}

        <div className="flex items-center justify-center gap-3 pt-2 text-xs">
          <Link
            href="/"
            className="h-9 px-4 rounded-xl border border-slate-200 text-slate-700 font-semibold inline-flex items-center hover:bg-slate-50"
          >
            Back to Home
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            className="h-9 px-4 rounded-xl bg-slate-900 text-white font-semibold inline-flex items-center gap-1.5 hover:bg-slate-800 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      <div />
    </div>
  );
}
