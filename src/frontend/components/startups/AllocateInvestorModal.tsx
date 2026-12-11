import React, { useState, useEffect } from "react";
import { X, DollarSign, TrendingUp, Briefcase } from "lucide-react";
import { AllocatedInvestor } from "./types";
import { supabase } from "@/backend/lib/supabase";

interface AllocateInvestorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAllocate: (investor: Omit<AllocatedInvestor, "id">) => void;
  startupName: string;
}

interface InvestorOption {
  id: string;
  name: string;
  company: string;
  focus: string[];
}

export const AllocateInvestorModal: React.FC<AllocateInvestorModalProps> = ({
  isOpen,
  onClose,
  onAllocate,
  startupName,
}) => {
  const [investorList, setInvestorList] = useState<InvestorOption[]>([]);
  const [selectedInvestor, setSelectedInvestor] = useState("");
  const [loadingInvestors, setLoadingInvestors] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [interestLevel, setInterestLevel] = useState<AllocatedInvestor["interestLevel"]>("Warm Lead");
  const [ticketSize, setTicketSize] = useState("$250K - $500K");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const fetchInvestors = async () => {
      setLoadingInvestors(true);
      setFetchError(null);
      try {
        const { data, error } = await supabase
          .from("investor_profiles")
          .select("id, full_name, organization_name, investor_type, sectors")
          .order("created_at", { ascending: false });

        if (!active) return;
        if (error) {
          console.error("[AllocateInvestorModal] Failed to load investor_profiles:", error);
          setFetchError(error.message || "Failed to load investors");
          setInvestorList([]);
          setSelectedInvestor("");
          return;
        }
        const mapped: InvestorOption[] = (data || []).map((inv: any) => ({
          id: inv.id,
          name: inv.full_name || inv.organization_name || "Investor",
          company: inv.organization_name || inv.investor_type || "Independent",
          focus: Array.isArray(inv.sectors) && inv.sectors.length > 0 ? inv.sectors : ["General"],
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

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const investor = investorList.find((i) => i.id === selectedInvestor);
    if (!investor) return;
    setSubmitting(true);
    setTimeout(() => {
      onAllocate({
        name: investor.name,
        company: investor.company,
        focusAreas: investor.focus,
        interestLevel,
        allocationDate: new Date().toISOString().split("T")[0],
        ticketSize,
        notes: notes || undefined,
      });
      setSubmitting(false);
      onClose();
    }, 200);
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-100">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div>
            <h3 className="font-semibold text-slate-800 text-base">Allocate Investor</h3>
            <p className="text-xs text-slate-500 mt-0.5">Assign potential investor to {startupName}</p>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {fetchError && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {fetchError}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Select Investor Firm / Partner</label>
            <select
              value={selectedInvestor}
              disabled={loadingInvestors || investorList.length === 0}
              onChange={(e) => setSelectedInvestor(e.target.value)}
              className="w-full text-sm rounded-lg border-slate-200 border px-3 py-2 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:bg-slate-50 disabled:text-slate-400"
            >
              {loadingInvestors ? (
                <option value="">Loading investors...</option>
              ) : investorList.length === 0 ? (
                <option value="">No investors found in directory</option>
              ) : (
                investorList.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.name} · {inv.company}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Initial Interest Level</label>
            <div className="grid grid-cols-2 gap-2">
              {(["Warm Lead", "Active", "Offer", "Invested"] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setInterestLevel(lvl)}
                  className={`text-xs px-3 py-2 rounded-lg border font-medium text-left transition-all cursor-pointer ${
                    interestLevel === lvl
                      ? "border-teal-500 bg-teal-50 text-teal-700 font-semibold ring-1 ring-teal-500"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Target Ticket Size</label>
            <div className="relative">
              <DollarSign className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={ticketSize}
                onChange={(e) => setTicketSize(e.target.value)}
                placeholder="$250K - $500K"
                className="w-full text-sm pl-8 pr-3 py-2 rounded-lg border border-slate-200 text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Investment Thesis / Allocation Note</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Fits their fintech seed fund criteria, partner intro requested..."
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
              disabled={submitting || loadingInvestors || !selectedInvestor}
              className="px-4 py-2 text-xs font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
            >
              {submitting ? "Allocating..." : "Confirm Allocation"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
