"use client";

import React, { useEffect, useMemo, useState } from "react";
import { X, Search, Star, Users, Calendar, CheckCircle2 } from "lucide-react";
import { AllocatedMentor } from "./types";
import { apiClient } from "@/services/apiClient";

interface AllocateMentorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAllocate: (mentor: Omit<AllocatedMentor, "id">) => Promise<void> | void;
  startupName: string;
  selectedStartups?: { id: string; name: string }[];
  onRemoveStartup?: (id: string) => void;
}

interface LiveMentorOption {
  id: string;
  name: string;
  photo: string;
  domain: string;
  skills: string[];
  industries: string[];
  type: "General" | "SME";
  avgRating: number;
  currentCount: number;
  capacity: number;
  availabilityHint: string;
  matchedStartups: string[];
}

export const AllocateMentorModal: React.FC<AllocateMentorModalProps> = ({
  isOpen,
  onClose,
  onAllocate,
  startupName,
  selectedStartups,
  onRemoveStartup,
}) => {
  const [mentors, setMentors] = useState<LiveMentorOption[]>([]);
  const [loadingMentors, setLoadingMentors] = useState(false);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"All" | "General" | "SME">("All");
  const [domainFilter, setDomainFilter] = useState("All");
  const [selectedMentorId, setSelectedMentorId] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    async function loadMentors() {
      try {
        setLoadingMentors(true);
        const res = await apiClient.get("/mentors");
        const list = Array.isArray(res.data?.data) ? res.data.data : [];
        const mapped: LiveMentorOption[] = list.map((m: any) => {
          const u = m.user || {};
          const name =
            u.full_name ||
            [u.first_name, u.last_name].filter(Boolean).join(" ").trim() ||
            u.email?.split("@")[0] ||
            "Mentor";
          const primaryDomain =
            m.primary_expertise ||
            (Array.isArray(m.expertise_areas) && m.expertise_areas[0]) ||
            "Advisory";
          const isSme =
            String(m.mentor_type || "").toLowerCase().includes("sme") ||
            String(m.mentor_type || "").toLowerCase().includes("subject");
          const currentCount = Array.isArray(m.matched_startups)
            ? m.matched_startups.length
            : Number(m.current_startups_count || 0);
          const capacity = Number(m.max_startups || 5);
          const openSlots = Number(m.open_slots_count || 0);
          return {
            id: m.id,
            name,
            photo: m.photo_url || u.profile_picture_url || "",
            domain: primaryDomain,
            skills: Array.isArray(m.skills) ? m.skills : [],
            industries: Array.isArray(m.industries) ? m.industries : [],
            type: isSme ? "SME" : "General",
            avgRating: Number(m.average_rating || 0),
            currentCount,
            capacity,
            availabilityHint:
              openSlots > 0 ? `${openSlots} open slots` : "Accepting startups",
            matchedStartups: Array.isArray(m.matched_startups) ? m.matched_startups : [],
          };
        });
        if (active) {
          setMentors(mapped);
          const firstAvailable = mapped.find((x) => x.currentCount < x.capacity) || mapped[0];
          setSelectedMentorId(firstAvailable?.id || "");
        }
      } catch (err) {
        console.warn("Failed to load active mentors:", err);
        if (active) setMentors([]);
      } finally {
        if (active) setLoadingMentors(false);
      }
    }
    loadMentors();
    return () => {
      active = false;
    };
  }, [isOpen]);

  const domains = useMemo(() => {
    const set = new Set<string>();
    mentors.forEach((m) => {
      if (m.domain) set.add(m.domain);
    });
    return ["All", ...Array.from(set).sort()];
  }, [mentors]);

  const filteredMentors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return mentors.filter((m) => {
      if (typeFilter !== "All" && m.type !== typeFilter) return false;
      if (domainFilter !== "All" && m.domain !== domainFilter) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.domain.toLowerCase().includes(q) ||
        m.skills.some((s) => s.toLowerCase().includes(q)) ||
        m.industries.some((i) => i.toLowerCase().includes(q))
      );
    });
  }, [mentors, search, typeFilter, domainFilter]);

  if (!isOpen) return null;

  const isBulk = Array.isArray(selectedStartups) && selectedStartups.length > 0;
  const selectedMentor = mentors.find((item) => item.id === selectedMentorId);
  const selectedIsFull = selectedMentor
    ? selectedMentor.currentCount >= selectedMentor.capacity
    : false;
  const exceedsBulkCapacity =
    isBulk && selectedMentor
      ? selectedMentor.currentCount + selectedStartups!.length > selectedMentor.capacity
      : false;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !selectedMentor || selectedIsFull || exceedsBulkCapacity) return;
    setSubmitError(null);
    setSubmitting(true);
    try {
      await onAllocate({
        mentor_id: selectedMentor.id,
        name: selectedMentor.name,
        type: selectedMentor.type,
        domain: selectedMentor.domain || "Advisory",
        status: "pending",
        allocatedDate: new Date().toISOString().split("T")[0],
        feedback: notes.trim() || undefined,
      });
      setNotes("");
      setSearch("");
      onClose();
    } catch (err: any) {
      setSubmitError(
        err?.response?.data?.error || err?.message || "Failed to allocate mentor."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-xl shadow-2xl max-w-xl w-full overflow-hidden border border-slate-100 flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50 shrink-0">
          <div>
            <h3 className="font-semibold text-slate-800 text-base">
              {isBulk
                ? `Allocate mentor to ${selectedStartups!.length} startup${selectedStartups!.length === 1 ? "" : "s"}`
                : "Allocate Mentor"}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isBulk
                ? "Send one pending mentorship request per selected startup"
                : `Send a mentorship request to an active advisor for ${startupName}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          {isBulk && (
            <div className="flex flex-wrap gap-1.5 pb-1">
              {selectedStartups!.map((s) => (
                <span
                  key={s.id}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-medium border border-indigo-100"
                >
                  {s.name}
                  {onRemoveStartup && (
                    <button
                      type="button"
                      onClick={() => onRemoveStartup(s.id)}
                      className="hover:text-indigo-900 cursor-pointer"
                      aria-label={`Remove ${s.name}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
          )}
          {/* Search + Filters */}
          <div className="space-y-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, domain, skills, or industry..."
                className="w-full text-xs pl-8 pr-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(["All", "General", "SME"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`text-[11px] px-2.5 py-1 rounded-full border font-medium transition-colors cursor-pointer ${
                    typeFilter === t
                      ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {t === "All" ? "All Types" : t}
                </button>
              ))}
              <select
                value={domainFilter}
                onChange={(e) => setDomainFilter(e.target.value)}
                className="ml-auto text-[11px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 focus:outline-none"
              >
                {domains.map((d) => (
                  <option key={d} value={d}>
                    {d === "All" ? "All Domains" : d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Mentor List */}
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {loadingMentors ? (
              <div className="space-y-2">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-16 rounded-xl border border-slate-100 bg-slate-50 animate-pulse"
                  />
                ))}
              </div>
            ) : filteredMentors.length === 0 ? (
              <div className="py-6 px-4 text-center border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
                No active mentors match your search or filters.
              </div>
            ) : (
              filteredMentors.map((m) => {
                const isSelected = m.id === selectedMentorId;
                const isFull = m.currentCount >= m.capacity;
                const initials = m.name
                  .split(" ")
                  .map((p) => p[0])
                  .slice(0, 2)
                  .join("")
                  .toUpperCase();
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={isFull}
                    onClick={() => setSelectedMentorId(m.id)}
                    className={`w-full text-left p-3 rounded-xl border transition-all flex items-center gap-3 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
                      isSelected
                        ? "border-indigo-500 bg-indigo-50/50 ring-1 ring-indigo-500"
                        : "border-slate-200 hover:border-slate-300 bg-white"
                    }`}
                  >
                    {m.photo ? (
                      <img
                        src={m.photo}
                        alt={m.name}
                        className="w-10 h-10 rounded-full object-cover shrink-0 border border-slate-200"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-indigo-100 text-indigo-700 font-semibold text-xs flex items-center justify-center shrink-0">
                        {initials}
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-800 truncate">
                          {m.name}
                        </span>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded font-semibold shrink-0 ${
                            m.type === "SME"
                              ? "bg-purple-50 text-purple-700"
                              : "bg-blue-50 text-blue-700"
                          }`}
                        >
                          {m.type}
                        </span>
                        {isSelected && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 ml-auto shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">{m.domain}</p>
                      <div className="flex flex-wrap items-center gap-3 mt-1 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-0.5 text-amber-600 font-medium">
                          <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                          {m.avgRating > 0 ? m.avgRating.toFixed(1) : "New"}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3 h-3" />
                          {m.currentCount}/{m.capacity}
                          {isFull ? " (Full)" : ""}
                        </span>
                        <span className="inline-flex items-center gap-1 text-emerald-600">
                          <Calendar className="w-3 h-3" />
                          {m.availabilityHint}
                        </span>
                      </div>
                      {m.matchedStartups.length > 0 && (
                        <p className="text-[11px] text-indigo-600 truncate mt-1">
                          Assigned: {m.matchedStartups.join(", ")}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Allocation Goal / Notes */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Allocation Goal / Initial Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Focus on sprint validation and Q3 enterprise pilots..."
              className="w-full text-xs p-2.5 rounded-lg border border-slate-200 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {submitError && (
            <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-700">
              {submitError}
            </div>
          )}

          {exceedsBulkCapacity && selectedMentor && (
            <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-800">
              Warning: {selectedMentor.name} has {selectedMentor.capacity - selectedMentor.currentCount} slot(s) remaining, but {selectedStartups!.length} startups are selected.
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedMentor || selectedIsFull || exceedsBulkCapacity}
              className="px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
            >
              {submitting ? "Sending Request..." : "Confirm Allocation"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
