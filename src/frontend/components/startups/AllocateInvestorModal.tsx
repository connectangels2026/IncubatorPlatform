import React, { useState, useEffect } from "react";
import { X, Search, ShieldCheck, Upload, CheckCircle2, Loader2 } from "lucide-react";
import { AllocatedInvestor } from "./types";
import { supabase } from "@/backend/lib/supabase";
import { useAuth } from "@/frontend/context/AuthContext";

interface AllocateInvestorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAllocate: (investor: Omit<AllocatedInvestor, "id">) => void;
  startupName: string;
  startupId?: string;
}

interface InvestorOption {
  id: string;
  name: string;
  company: string;
  type: string;
  sectors: string[];
  stages: string[];
  ticketMin: number | null;
  ticketMax: number | null;
}

const SECTION_OPTIONS = ["Overview", "Team", "Funding", "Business", "Documents"];

export const AllocateInvestorModal: React.FC<AllocateInvestorModalProps> = ({
  isOpen,
  onClose,
  onAllocate,
  startupName,
  startupId,
}) => {
  const { organization, user } = useAuth();
  const incubatorId =
    organization?.id ||
    (user as any)?.organization_id ||
    (typeof window !== "undefined" ? localStorage.getItem("org_id") : null);

  const [investorList, setInvestorList] = useState<InvestorOption[]>([]);
  const [investorSearch, setInvestorSearch] = useState("");
  const [selectedInvestor, setSelectedInvestor] = useState("");
  const [loadingInvestors, setLoadingInvestors] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [sharedSections, setSharedSections] = useState<string[]>(["Overview", "Team"]);
  const [mouFile, setMouFile] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const showToast = (msg: string, type: "success" | "error" = "success") => {
    setToast({ message: msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setInvestorSearch("");
    setSharedSections(["Overview", "Team"]);
    setMouFile(null);
    setMessage("");

    const fetchInvestors = async () => {
      setLoadingInvestors(true);
      setFetchError(null);
      try {
        let resolvedStartupId = startupId;
        if (!resolvedStartupId && incubatorId) {
          const { data: stRow } = await supabase
            .from("startups")
            .select("id")
            .eq("organization_id", incubatorId)
            .ilike("name", startupName)
            .is("deleted_at", null)
            .limit(1)
            .maybeSingle();
          resolvedStartupId = stRow?.id;
        }

        const [invRes, dealsRes] = await Promise.all([
          supabase
            .from("investor_profiles")
            .select("id, full_name, organization_name, investor_type, sectors, stages, ticket_size_min, ticket_size_max")
            .order("created_at", { ascending: false }),
          resolvedStartupId
            ? supabase
                .from("deals")
                .select("investor_id, status")
                .eq("startup_id", resolvedStartupId)
            : Promise.resolve({ data: [] as any[], error: null }),
        ]);

        if (!active) return;
        if (invRes.error) {
          console.error("[AllocateInvestorModal] Failed to load investor_profiles:", invRes.error);
          setFetchError(invRes.error.message || "Failed to load investors");
          setInvestorList([]);
          setSelectedInvestor("");
          return;
        }

        const activeInvestorIds = new Set(
          (dealsRes.data || [])
            .filter((d: any) => !["rejected", "expired", "cancelled"].includes(d.status))
            .map((d: any) => d.investor_id)
        );

        const mapped: InvestorOption[] = (invRes.data || [])
          .filter((inv: any) => !activeInvestorIds.has(inv.id))
          .map((inv: any) => ({
            id: inv.id,
            name: inv.full_name || inv.organization_name || "Investor",
            company: inv.organization_name || "Independent",
            type: inv.investor_type || "Investor",
            sectors: Array.isArray(inv.sectors) ? inv.sectors : [],
            stages: Array.isArray(inv.stages) ? inv.stages : [],
            ticketMin: inv.ticket_size_min ?? null,
            ticketMax: inv.ticket_size_max ?? null,
          }));
        setInvestorList(mapped);
        setSelectedInvestor(mapped[0]?.id || "");
      } catch (err: any) {
        console.error("[AllocateInvestorModal] Unexpected error:", err);
        if (active) setFetchError(err?.message || "Failed to load investors");
      } finally {
        if (active) setLoadingInvestors(false);
      }
    };
    fetchInvestors();
    return () => {
      active = false;
    };
  }, [isOpen]);

  const filteredInvestors = investorList.filter((inv) => {
    const q = investorSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      inv.name.toLowerCase().includes(q) ||
      inv.company.toLowerCase().includes(q) ||
      inv.type.toLowerCase().includes(q)
    );
  });

  useEffect(() => {
    if (
      filteredInvestors.length > 0 &&
      !filteredInvestors.some((i) => i.id === selectedInvestor)
    ) {
      setSelectedInvestor(filteredInvestors[0].id);
    }
  }, [filteredInvestors, selectedInvestor]);

  if (!isOpen) return null;

  const activeInvestor = investorList.find((i) => i.id === selectedInvestor) || null;

  const toggleSection = (sec: string) => {
    setSharedSections((prev) =>
      prev.includes(sec) ? prev.filter((s) => s !== sec) : [...prev, sec]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInvestor) {
      showToast("Please select an investor", "error");
      return;
    }
    if (sharedSections.length === 0) {
      showToast("Select at least one section to share", "error");
      return;
    }
    if (!mouFile) {
      showToast("Please upload an MOU PDF", "error");
      return;
    }
    const isPdf =
      mouFile.type === "application/pdf" || mouFile.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      showToast("MOU must be a PDF file", "error");
      return;
    }
    if (mouFile.size > 10 * 1024 * 1024) {
      showToast("MOU PDF must be 10 MB or less", "error");
      return;
    }
    if (!incubatorId) {
      showToast("Incubator organization ID not found", "error");
      return;
    }

    setSubmitting(true);
    try {
      let resolvedStartupId = startupId;
      if (!resolvedStartupId) {
        const { data: stRow } = await supabase
          .from("startups")
          .select("id")
          .eq("organization_id", incubatorId)
          .ilike("name", startupName)
          .is("deleted_at", null)
          .limit(1)
          .maybeSingle();
        resolvedStartupId = stRow?.id;
      }

      if (!resolvedStartupId) {
        showToast("Startup record not found in database", "error");
        return;
      }

      const { data: existingDeal } = await supabase
        .from("deals")
        .select("id")
        .eq("investor_id", activeInvestor.id)
        .eq("startup_id", resolvedStartupId)
        .maybeSingle();

      if (existingDeal?.id) {
        showToast("This investor has already been introduced to this startup", "error");
        return;
      }

      const nowIso = new Date().toISOString();
      const { data: created, error: insertErr } = await supabase
        .from("deals")
        .insert({
          investor_id: activeInvestor.id,
          startup_id: resolvedStartupId,
          incubator_id: incubatorId,
          message: message.trim() || null,
          shared_sections: sharedSections,
          nda_required: true,
          mou_url: null,
          status: "invited",
          created_at: nowIso,
          updated_at: nowIso,
        })
        .select("id")
        .single();

      if (insertErr) {
        if (insertErr.code === "23505") {
          showToast("This investor has already been introduced to this startup", "error");
          return;
        }
        throw insertErr;
      }

      if (created?.id) {
        const path = `${created.id}/mou.pdf`;
        const { error: upErr } = await supabase.storage
          .from("deal-docs")
          .upload(path, mouFile, { upsert: true, contentType: "application/pdf" });
        if (upErr) {
          throw new Error(`MOU upload failed: ${upErr.message}`);
        }
        const { error: updErr } = await supabase
          .from("deals")
          .update({ mou_url: path, updated_at: new Date().toISOString() })
          .eq("id", created.id);
        if (updErr) throw updErr;
      }

      const ticketLabel =
        activeInvestor.ticketMin || activeInvestor.ticketMax
          ? `$${Number(activeInvestor.ticketMin || 0).toLocaleString()} - $${Number(
              activeInvestor.ticketMax || 0
            ).toLocaleString()}`
          : "—";

      onAllocate({
        name: activeInvestor.name,
        company: activeInvestor.company,
        focusAreas: activeInvestor.sectors.length > 0 ? activeInvestor.sectors : ["General"],
        interestLevel: "Warm Lead",
        allocationDate: nowIso.split("T")[0],
        ticketSize: ticketLabel,
        notes: message.trim() || undefined,
      });

      const { data: { session } } = await supabase.auth.getSession();
      fetch(`/api/v1/investor/deals?investor_id=${activeInvestor.id}`, {
        method: "DELETE",
        headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
      }).catch(() => {});

      showToast("Introduction sent to investor");
      setTimeout(() => onClose(), 400);
    } catch (err: any) {
      showToast(err?.message || "Failed to send introduction", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-100 max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50 shrink-0">
          <div>
            <h3 className="font-semibold text-slate-800 text-base">Introduce Investor</h3>
            <p className="text-xs text-slate-500 mt-0.5">Introduce {startupName} to an investor</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto text-xs">
          {fetchError && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-medium">
              {fetchError}
            </div>
          )}

          {/* Searchable Investor Dropdown */}
          <div className="space-y-1.5">
            <label className="block font-medium text-slate-700">Select Investor *</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={investorSearch}
                onChange={(e) => setInvestorSearch(e.target.value)}
                placeholder="Search by name, org, or type..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <select
              value={selectedInvestor}
              disabled={loadingInvestors || filteredInvestors.length === 0}
              onChange={(e) => setSelectedInvestor(e.target.value)}
              className="w-full text-xs rounded-lg border-slate-200 border px-3 py-2 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-50 disabled:text-slate-400"
            >
              {loadingInvestors ? (
                <option value="">Loading investors...</option>
              ) : filteredInvestors.length === 0 ? (
                <option value="">No more investors available</option>
              ) : (
                filteredInvestors.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.name} · {inv.company} · {inv.type}
                  </option>
                ))
              )}
            </select>
          </div>

          {/* Read-only Investor Summary */}
          {activeInvestor && (
            <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3 space-y-2 text-[11px]">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Ticket Range:</span>
                <span className="font-semibold text-slate-800 tabular-nums">
                  {activeInvestor.ticketMin || activeInvestor.ticketMax
                    ? `$${Number(activeInvestor.ticketMin || 0).toLocaleString()} – $${Number(
                        activeInvestor.ticketMax || 0
                      ).toLocaleString()}`
                    : "—"}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 shrink-0">Sectors:</span>
                <span className="font-semibold text-slate-800 text-right">
                  {activeInvestor.sectors.length > 0 ? activeInvestor.sectors.join(", ") : "—"}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 shrink-0">Stages:</span>
                <span className="font-semibold text-slate-800 text-right">
                  {activeInvestor.stages.length > 0 ? activeInvestor.stages.join(", ") : "—"}
                </span>
              </div>
            </div>
          )}

          {/* Sections to share */}
          <div>
            <label className="block font-medium text-slate-700 mb-1.5">
              Sections to share *
            </label>
            <div className="flex flex-wrap gap-2">
              {SECTION_OPTIONS.map((sec) => {
                const checked = sharedSections.includes(sec);
                return (
                  <label
                    key={sec}
                    className={`px-2.5 py-1.5 rounded-lg border cursor-pointer font-medium inline-flex items-center gap-1.5 ${
                      checked
                        ? "border-teal-500 bg-teal-50 text-teal-700 font-semibold"
                        : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSection(sec)}
                      className="sr-only"
                    />
                    <span>{sec}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Required MOU PDF Upload */}
          <div className="rounded-lg border border-slate-200 p-3 space-y-2 bg-slate-50/50">
            <label className="font-medium text-slate-700 inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-teal-600" />
              <span>MOU Document (PDF, max 10 MB) *</span>
            </label>
            <label className="flex items-center justify-between p-2.5 rounded-lg border border-dashed border-slate-300 bg-white hover:bg-slate-50 cursor-pointer">
              <span className="truncate text-slate-600">
                {mouFile ? mouFile.name : "Upload MOU PDF *"}
              </span>
              <Upload className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                type="file"
                accept=".pdf,application/pdf"
                className="hidden"
                onChange={(e) => setMouFile(e.target.files?.[0] || null)}
              />
            </label>
          </div>

          {/* Message to investor */}
          <div>
            <label className="block font-medium text-slate-700 mb-1.5">
              Message to investor
            </label>
            <textarea
              rows={2}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="e.g., Fits their fintech seed fund criteria..."
              className="w-full text-xs p-2.5 rounded-lg border border-slate-200 text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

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
              disabled={
                submitting ||
                loadingInvestors ||
                !selectedInvestor ||
                sharedSections.length === 0 ||
                !mouFile
              }
              className="px-4 py-2 text-xs font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors shadow-sm disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{submitting ? "Sending..." : "Send Introduction"}</span>
            </button>
          </div>
        </form>
      </div>

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-[120] px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold text-white flex items-center gap-2 ${
            toast.type === "success" ? "bg-slate-900" : "bg-rose-600"
          }`}
        >
          {toast.type === "success" && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
};
