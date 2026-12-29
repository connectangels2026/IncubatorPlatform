"use client";

import React, { useState } from "react";
import { Users, DollarSign, Award, ChevronRight, UserCheck, TrendingUp, Handshake, Mail, CheckCircle, Check, LayoutDashboard, CalendarDays } from "lucide-react";
import { StartupItem } from "./types";
import StartupLogo from "@/frontend/components/ui/StartupLogo";
import { apiClient } from "@/services/apiClient";
import { FUNDING_COMPLIANCE_THRESHOLD, normalizeEntityType, isAllowedEntityType } from "@/shared/compliance";

interface StartupCardProps {
  startup: StartupItem;
  onSelect: (startup: StartupItem) => void;
  onAllocateMentorClick?: (startup: StartupItem) => void;
  onAllocateInvestorClick?: (startup: StartupItem) => void;
  onCoIncubatorClick?: (startup: StartupItem) => void;
  onStatusChange?: (startup: StartupItem, status: 'Pending' | 'Active' | 'Inactive' | 'Exited') => void;
  onInviteFounder?: (startup: StartupItem) => void;
  onAssignDashboard?: (startup: StartupItem) => void;
  isSelected?: boolean;
  onToggleSelect?: (id: string) => void;
}

export const StartupCard: React.FC<StartupCardProps> = ({
  startup,
  onSelect,
  onAllocateMentorClick,
  onAllocateInvestorClick,
  onCoIncubatorClick,
  onStatusChange,
  onInviteFounder,
  onAssignDashboard,
  isSelected = false,
  onToggleSelect,
}) => {
  const [isInviting, setIsInviting] = useState(false);
  const [showAllMissing, setShowAllMissing] = useState(false);
  const [invited, setInvited] = useState(
    Boolean(startup.invited_at || startup.invite_status === "invited")
  );
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

  const registeredDate = startup.incubation_start_date
    ? new Date(`${String(startup.incubation_start_date).slice(0, 10)}T00:00:00`)
    : null;
  const registeredLabel = registeredDate && !Number.isNaN(registeredDate.getTime())
    ? registeredDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    : null;

  const showToast = (message: string, type: "success" | "error") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const handleAssignDashboard = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (startup.admission_status === 'dashboard_assigned') return;
    if (onAssignDashboard) {
      onAssignDashboard(startup);
    }
  };

  const handleInviteFounder = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isInviting || invited) return;
    setIsInviting(true);
    try {
      const orgId = typeof window !== 'undefined' ? localStorage.getItem('org_id') : null;
      const res = await apiClient.post(
        `/startups/${startup.id}/invite-founder`,
        {},
        { headers: orgId ? { 'x-org-id': orgId } : undefined }
      );
      const data = res.data || {};
      if (data.success && (data.emailSent || data.email_sent)) {
        setInvited(true);
        showToast(
          data.message ||
            `Invitation email sent to ${startup.founderEmail || startup.founder_email || "founder"}!`,
          "success"
        );
        if (onInviteFounder) onInviteFounder(startup);
      } else {
        showToast(data.error || data.emailError || "Failed to send invitation", "error");
      }
    } catch (err: any) {
      const errMsg = err?.response?.data?.error || err?.message || "Failed to send invitation. Please try again.";
      showToast(errMsg, "error");
    } finally {
      setIsInviting(false);
    }
  };
  const getStageBadgeColor = (stage: string) => {
    switch (stage?.toLowerCase()) {
      case "idea":
        return "bg-slate-100 text-slate-700 border-slate-200";
      case "mvp":
        return "bg-amber-50 text-amber-700 border-amber-200";
      case "early stage":
      case "early":
        return "bg-blue-50 text-blue-700 border-blue-200";
      case "growth":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "scale":
        return "bg-indigo-50 text-indigo-700 border-indigo-200";
      default:
        return "bg-slate-100 text-slate-700 border-slate-200";
    }
  };

  const getHealthBadge = (health?: string) => {
    switch (health?.toLowerCase()) {
      case "high":
      case "strong":
        return <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200">High Growth</span>;
      case "moderate":
      case "medium":
        return <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 font-semibold border border-amber-200">Moderate</span>;
      case "at risk":
      case "low":
        return <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 font-semibold border border-rose-200">Needs Focus</span>;
      default:
        return null;
    }
  };

  const getStatusStyle = (status?: string) => {
    const s = (status || 'pending').toLowerCase();
    switch (s) {
      case 'active':
        return 'bg-emerald-50 text-emerald-700 border-emerald-300';
      case 'inactive':
        return 'bg-slate-100 text-slate-700 border-slate-300';
      case 'exited':
        return 'bg-purple-50 text-purple-700 border-purple-300';
      case 'pending':
      default:
        return 'bg-amber-50 text-amber-700 border-amber-300';
    }
  };

  const currentStatus = (): 'Pending' | 'Active' | 'Inactive' | 'Exited' => {
    const s = (startup.status || 'pending').toLowerCase();
    if (s === 'active') return 'Active';
    if (s === 'inactive') return 'Inactive';
    if (s === 'exited') return 'Exited';
    return 'Pending';
  };

  return (
    <div
      onClick={() => onSelect(startup)}
      className={`group bg-white rounded-xl border hover:shadow-md transition-all duration-200 cursor-pointer flex flex-col justify-between overflow-hidden relative ${
        isSelected ? "border-indigo-500 ring-1 ring-indigo-500 bg-indigo-50/20" : "border-slate-200 hover:border-indigo-300"
      }`}
    >
      {/* Toast */}
      {toast && (
        <div
          className={`absolute top-2 left-2 right-2 z-10 flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium shadow-md ${toast.type === "success" ? "bg-emerald-600 text-white" : "bg-red-600 text-white"
            }`}
        >
          {toast.type === "success" && <CheckCircle className="w-3.5 h-3.5 shrink-0" />}
          <span>{toast.message}</span>
        </div>
      )}
      <div className="p-5">
        {/* Top Header */}
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-3 min-w-0">
            {onToggleSelect && (
              <input
                type="checkbox"
                aria-label={`Select ${startup.name}`}
                checked={isSelected}
                onChange={() => onToggleSelect(startup.id)}
                onClick={(e) => e.stopPropagation()}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0"
              />
            )}
            <StartupLogo
              name={startup.name}
              logoUrl={(startup as any).logo_url}
              logoColor={(startup as any).logo_color}
              initials={(startup as any).initials}
              className="w-10 h-10 rounded-lg text-xs shrink-0 border border-slate-200/80 shadow-xs"
            />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900 truncate group-hover:text-indigo-600 transition-colors">
                {startup.name}
              </h3>
              <p className="text-xs text-slate-500 truncate">
                {startup.industry || startup.sector || <span className="text-slate-400">Not provided</span>}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
            {(() => {
              const adm = String(startup.admission_status || '').toLowerCase();
              const isAdmitted = adm === 'dashboard_assigned' || adm === 'admitted' || adm === 'accepted';
              return (
                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                    isAdmitted
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  {isAdmitted ? 'Admitted' : 'Not Admitted'}
                </span>
              );
            })()}
            {startup.is_registered && (
              <span
                title={startup.entity_type ? `Legally Registered (${startup.entity_type})` : "Legally Registered"}
                className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200"
              >
                <CheckCircle className="w-2.5 h-2.5 text-blue-600" />
                Registered
              </span>
            )}
            <span className={`text-[11px] font-medium px-2 py-0.5 rounded-md border ${getStageBadgeColor(startup.stage)}`}>
              {startup.stage}
            </span>
            {onStatusChange ? (
              <select
                value={currentStatus()}
                onChange={(e) => onStatusChange(startup, e.target.value as any)}
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border transition cursor-pointer focus:outline-none ${getStatusStyle(startup.status)}`}
              >
                <option value="Pending">Pending</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
                <option value="Exited">Exited</option>
              </select>
            ) : (
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getStatusStyle(startup.status)}`}>
                {currentStatus()}
              </span>
            )}
          </div>
        </div>

        {/* Pitch / Tagline */}
        <p className="text-xs text-slate-600 line-clamp-2 mb-4 leading-relaxed">
          {startup.pitch || startup.tagline || (
            <span className="text-slate-400">Not provided</span>
          )}
        </p>

        {/* Key Metrics Pill Grid */}
        <div className="grid grid-cols-2 gap-2 py-2.5 px-3 bg-slate-50/70 rounded-lg border border-slate-100 text-xs mb-3">
          <div>
            <span className="text-[10px] text-slate-500 block font-medium">Cohort</span>
            <span className="text-slate-800 font-medium truncate block">
              {startup.cohort || <span className="text-slate-400 font-normal">Not provided</span>}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-slate-500 block font-medium">Funding</span>
            <span className="text-emerald-700 font-semibold truncate block">{startup.fundingRaised || "$0"}</span>
          </div>
          <div className="col-span-2 flex items-center justify-between pt-1.5 border-t border-slate-100">
            <span className="text-[10px] text-slate-500 font-medium inline-flex items-center gap-1">
              <CalendarDays className="w-3 h-3 text-indigo-500" />
              Incubation registered
            </span>
            <span className="text-slate-800 font-medium">
              {registeredLabel || <span className="text-slate-400 font-normal">Not provided</span>}
            </span>
          </div>
        </div>

        {/* Merch & Missing Compliance Badges */}
        {(() => {
          const funding = Number(startup.funding_raised || 0);
          const stageLower = String(startup.stage || "").toLowerCase();
          const isRegisteredContext =
            Boolean(startup.is_registered || startup.legally_registered) ||
            funding >= FUNDING_COMPLIANCE_THRESHOLD;
          const missingChips: string[] = [];

          if (!startup.has_tshirt) missingChips.push("No T-shirt");
          if (!startup.has_waistcoat) missingChips.push("No Waistcoat");
          if (!startup.logo_url || !String(startup.logo_url).trim()) missingChips.push("No Logo");
          if (!startup.pitch_deck_url || !String(startup.pitch_deck_url).trim()) missingChips.push("No Pitch Deck");
          if (
            isRegisteredContext &&
            stageLower !== "idea" &&
            !String(startup.registration_certificate_url || startup.reg_doc_url || "").trim()
          ) {
            missingChips.push("No Reg. Cert");
          }
          if (startup.mou_signed === false) {
            missingChips.push("No MOU");
          }
          if (funding >= FUNDING_COMPLIANCE_THRESHOLD) {
            if (!isAllowedEntityType(startup.registration_type)) missingChips.push("Entity missing");
            if (!startup.business_plan_url) missingChips.push("Business plan missing");
            if (!startup.legally_registered) missingChips.push("Registered missing");
          }

          const visibleMissing = missingChips.slice(0, 4);
          const hiddenMissingCount = Math.max(0, missingChips.length - 4);

          return (
            <div className="flex items-center gap-1.5 flex-wrap mb-3 relative">
              {startup.has_tshirt && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium border bg-emerald-50 text-emerald-700 border-emerald-200">
                  T-shirt ✓
                </span>
              )}
              {startup.has_waistcoat && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium border bg-emerald-50 text-emerald-700 border-emerald-200">
                  Waistcoat ✓
                </span>
              )}
              {isAllowedEntityType(startup.registration_type) && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium border bg-blue-50 text-blue-700 border-blue-200">
                  {normalizeEntityType(startup.registration_type)}
                </span>
              )}
              {funding >= FUNDING_COMPLIANCE_THRESHOLD && startup.business_plan_url && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium border bg-emerald-50 text-emerald-700 border-emerald-200">
                  Business plan ✓
                </span>
              )}
              {funding >= FUNDING_COMPLIANCE_THRESHOLD && startup.legally_registered && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium border bg-emerald-50 text-emerald-700 border-emerald-200">
                  Registered ✓
                </span>
              )}

              {visibleMissing.map((label) => (
                <span
                  key={label}
                  className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium border bg-rose-50 text-rose-700 border-rose-200"
                >
                  {label}
                </span>
              ))}

              {hiddenMissingCount > 0 && (
                <div
                  className="relative"
                  onMouseEnter={() => setShowAllMissing(true)}
                  onMouseLeave={() => setShowAllMissing(false)}
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowAllMissing((v) => !v);
                  }}
                >
                  <button
                    type="button"
                    title={missingChips.join(", ")}
                    className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border bg-rose-50 text-rose-700 border-rose-200 cursor-pointer"
                  >
                    +{hiddenMissingCount}
                  </button>
                  {showAllMissing && (
                    <div className="absolute left-0 bottom-full mb-1.5 z-20 w-52 rounded-lg bg-white border border-slate-200 shadow-lg p-2.5 text-[11px] text-slate-700">
                      <div className="font-semibold text-rose-700 mb-1">Missing items ({missingChips.length})</div>
                      <ul className="space-y-0.5">
                        {missingChips.map((item) => (
                          <li key={item} className="flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })()}

        {/* Allocations summary counters */}
        <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1 text-[11px]" title="Allocated Mentors">
              <UserCheck className="w-3.5 h-3.5 text-indigo-500" />
              <span>{startup.mentor_count === null ? "–" : typeof startup.mentor_count === "number" ? startup.mentor_count : (startup.allocatedMentors?.length || 0)}</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[11px]" title="Allocated Investors">
              <TrendingUp className="w-3.5 h-3.5 text-teal-500" />
              <span>{startup.investor_count === null ? "–" : typeof startup.investor_count === "number" ? startup.investor_count : (startup.allocatedInvestors?.length || 0)}</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[11px]" title="Co-Incubators">
              <Handshake className="w-3.5 h-3.5 text-amber-500" />
              <span>{startup.co_incubation_count === null ? "–" : typeof startup.co_incubation_count === "number" ? startup.co_incubation_count : (startup.coIncubators?.length || 0)}</span>
            </span>
          </div>
          {getHealthBadge(startup.healthScore)}
        </div>
      </div>

      {/* Footer / Quick Actions Bar */}
      <div className="px-5 py-3 bg-slate-50/50 border-t border-slate-100 flex items-center justify-between text-xs">
        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          {onAllocateMentorClick && (
            <button
              onClick={() => onAllocateMentorClick(startup)}
              title="Allocate Mentor"
              className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-white rounded-md border border-transparent hover:border-slate-200 transition-colors"
            >
              <UserCheck className="w-3.5 h-3.5" />
            </button>
          )}
          {onAllocateInvestorClick && (
            <button
              onClick={() => onAllocateInvestorClick(startup)}
              title="Allocate Investor"
              className="p-1.5 text-slate-500 hover:text-teal-600 hover:bg-white rounded-md border border-transparent hover:border-slate-200 transition-colors"
            >
              <TrendingUp className="w-3.5 h-3.5" />
            </button>
          )}
          {onCoIncubatorClick && (
            <button
              onClick={() => onCoIncubatorClick(startup)}
              title="Add Co-Incubator"
              className="p-1.5 text-slate-500 hover:text-amber-600 hover:bg-white rounded-md border border-transparent hover:border-slate-200 transition-colors"
            >
              <Handshake className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Invite Founder / Invited / Registered */}
          {startup.founder_registered ? (
            <span
              title="Founder already registered"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-600 text-[10px] font-medium border border-emerald-200 cursor-default select-none"
            >
              <CheckCircle className="w-3 h-3" />
              Registered
            </span>
          ) : invited ? (
            <span
              title="Invitation sent"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-medium border border-emerald-200 cursor-default select-none"
            >
              <CheckCircle className="w-3 h-3" />
              Invited
            </span>
          ) : (
            <button
              onClick={handleInviteFounder}
              disabled={isInviting}
              title="Invite Founder to set password"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-600 hover:bg-indigo-100 text-[10px] font-medium border border-indigo-200 cursor-pointer transition-colors disabled:opacity-60 disabled:cursor-wait"
            >
              <Mail className="w-3 h-3" />
              {isInviting ? "Sending…" : "Invite"}
            </button>
          )}

          {/* Assign Dashboard Button / Badge */}
          {startup.admission_status === 'dashboard_assigned' ? (
            <span
              title="Dashboard Assigned"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-600 text-[10px] font-medium border border-emerald-200 cursor-default select-none"
            >
              <Check className="w-3 h-3 text-emerald-600" />
              Dashboard Assigned
            </span>
          ) : (
            <button
              onClick={handleAssignDashboard}
              title="Assign Dashboard Access"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-600 hover:bg-indigo-100 text-[10px] font-medium border border-indigo-200 cursor-pointer transition-colors"
            >
              <LayoutDashboard className="w-3 h-3" />
              Assign Dashboard
            </button>
          )}
        </div>
        <span className="inline-flex items-center gap-1 text-indigo-600 font-medium group-hover:translate-x-0.5 transition-transform">
          View Profile <ChevronRight className="w-3.5 h-3.5" />
        </span>
      </div>
    </div>
  );
};
