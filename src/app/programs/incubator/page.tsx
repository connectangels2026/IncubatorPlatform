'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, CheckCircle, AlertCircle, Loader2 } from 'lucide-react';
import { Button } from '@/frontend/components/ui/button';
import { supabase } from '@/backend/lib/supabase';
import { ProgramFormShell, ProgramStepDef } from '@/frontend/components/programs/ProgramFormShell';

const INCUBATOR_STEPS: ProgramStepDef[] = [
  { title: 'Idea Evaluation', subtitle: 'Define your startup idea, target market, and validation.' },
  { title: 'Market Fit Validation', subtitle: 'Describe customer problems, feedback, and research.' },
  { title: 'Scalability Validation', subtitle: 'Outline growth projections, challenges, and metrics.' },
  { title: 'Product Validation', subtitle: 'Share product status, differentiation, and roadmap.' },
  { title: 'Business Model Validation', subtitle: 'Detail revenue model, unit economics, and profitability.' },
  { title: 'Financial Projection', subtitle: 'Provide revenue projections and funding requirements.' },
  { title: 'Founder Skills Validation', subtitle: 'Highlight founder background, team, and leadership.' },
];

const INCUBATOR_DRAFT_KEY = 'incubator_app_draft_v1';

type FormStep = 1 | 2 | 3 | 4 | 5 | 6 | 7;

interface FormData {
  // Section 1 - Idea Evaluation
  businessName: string;
  businessDescription: string;
  website?: string;
  is_registered: boolean | null;
  registration_number: string;
  problemSolved: string;
  targetMarket: string;
  ideaStage: string;
  ideaValidation: string[];

  // Section 2 - Market Fit Validation
  customerProblems: string;
  customerSolutions: string;
  productMarketFit: string;
  customerFeedback: string;
  marketResearch: string[];

  // Section 3 - Scalability Validation
  scalabilityPlan: string;
  scalingChallenges: string;
  resourcesNeeded: string;
  growthProjection: string;
  scalabilityMetrics: string;

  // Section 4 - Product Validation
  productStatus: string;
  productFeatures: string;
  productDifferentiation: string;
  userTesting: string;
  productRoadmap: string;

  // Section 5 - Business Model Validation
  revenueModel: string;
  customerAcquisitionCost: string;
  lifetimeValue: string;
  profitabilityTimeline: string;
  businessModelValidation: string;

  // Section 6 - Financial Projection
  projectedRevenue6M: string;
  projectedRevenue12M: string;
  fundingRequired: string;
  fundingUse: string[];
  financialAssumptions: string;

  // Section 7 - Founder Skills Validation
  fullName?: string;
  founderBackground: string;
  founderExpertise: string;
  teamCompletion: string;
  skillGaps: string[];
  leadershipExperience: string;
}

const INITIAL_FORM_DATA: FormData = {
  businessName: "",
  businessDescription: "",
  website: "",
  is_registered: null,
  registration_number: "",
  problemSolved: "",
  targetMarket: "",
  ideaStage: "",
  ideaValidation: [],

  customerProblems: "",
  customerSolutions: "",
  productMarketFit: "",
  customerFeedback: "",
  marketResearch: [],

  scalabilityPlan: "",
  scalingChallenges: "",
  resourcesNeeded: "",
  growthProjection: "",
  scalabilityMetrics: "",

  productStatus: "",
  productFeatures: "",
  productDifferentiation: "",
  userTesting: "",
  productRoadmap: "",

  revenueModel: "",
  customerAcquisitionCost: "",
  lifetimeValue: "",
  profitabilityTimeline: "",
  businessModelValidation: "",

  projectedRevenue6M: "",
  projectedRevenue12M: "",
  fundingRequired: "",
  fundingUse: [],
  financialAssumptions: "",

  fullName: "",
  founderBackground: "",
  founderExpertise: "",
  teamCompletion: "",
  skillGaps: [],
  leadershipExperience: "",
};

export default function IncubatorForm() {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState<FormStep>(1);
  const [formData, setFormData] = useState<FormData>(INITIAL_FORM_DATA);
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [mounted, setMounted] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [isAutoSaving, setIsAutoSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [prefilledFields, setPrefilledFields] = useState<Record<string, boolean>>({});

  const sanitizeDecimal = (raw: string): string => {
    const cleaned = raw.replace(/[^0-9.]/g, '');
    const firstDot = cleaned.indexOf('.');
    if (firstDot === -1) return cleaned;
    return cleaned.slice(0, firstDot + 1) + cleaned.slice(firstDot + 1).replace(/\./g, '');
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  useEffect(() => {
    setMounted(true);
    try {
      const saved = localStorage.getItem(INCUBATOR_DRAFT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.formData) {
          setFormData((prev) => ({ ...prev, ...parsed.formData }));
          if (parsed.currentStep) setCurrentStep(parsed.currentStep);
          showToast('Loaded your saved draft');
        }
      }
    } catch {}
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        const authHeaders: Record<string, string> = session.access_token
          ? { Authorization: `Bearer ${session.access_token}` }
          : {};
        fetch('/api/v1/auth/me', { headers: authHeaders })
          .then((res) => (res.ok ? res.json() : null))
          .then((data) => {
            const name = data?.user?.full_name || session.user.user_metadata?.full_name || '';
            if (name) {
              setFormData((prev) => ({ ...prev, fullName: prev.fullName || name }));
            }
          })
          .catch(() => {});

        fetch('/api/v1/startups/me', { headers: authHeaders })
          .then((res) => (res.ok ? res.json() : null))
          .then((resData) => {
            const s = resData?.data;
            if (!s) return;
            const nextPrefilled: Record<string, boolean> = {};
            const patch: Partial<FormData> = {};
            const sName = (s.startup_name || s.name || '').trim();
            const sDesc = (s.description || '').trim();
            const sWeb = (s.website || '').trim();
            const sFounder = (s.founder_name || '').trim();
            if (sName) {
              patch.businessName = sName;
              nextPrefilled.businessName = true;
            }
            if (sDesc) {
              patch.businessDescription = sDesc;
              nextPrefilled.businessDescription = true;
            }
            if (sWeb) {
              patch.website = sWeb;
              nextPrefilled.website = true;
            }
            if (sFounder && sFounder.toLowerCase() !== 'founder') {
              patch.fullName = sFounder;
              nextPrefilled.fullName = true;
            }
            if (Object.keys(patch).length > 0) {
              setPrefilledFields(nextPrefilled);
              setFormData((prev) => ({ ...prev, ...patch }));
            }
          })
          .catch(() => {});
      }
    });
  }, []);

  useEffect(() => {
    if (!mounted || submitted) return;
    setIsAutoSaving(true);
    const t = setTimeout(() => {
      try {
        localStorage.setItem(INCUBATOR_DRAFT_KEY, JSON.stringify({ formData, currentStep }));
        setLastSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      } catch {}
      setIsAutoSaving(false);
    }, 1000);
    return () => clearTimeout(t);
  }, [formData, currentStep, mounted, submitted]);

  const saveDraft = () => {
    try {
      localStorage.setItem(INCUBATOR_DRAFT_KEY, JSON.stringify({ formData, currentStep }));
      setLastSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      showToast('Draft saved');
    } catch {}
  };

  const handleNext = () => {
    if (validateStep(currentStep)) {
      setCurrentStep((prev) => (Math.min(7, prev + 1)) as FormStep);
      window.scrollTo(0, 0);
    }
  };

  const handlePrev = () => {
    setCurrentStep((prev) => (Math.max(1, prev - 1)) as FormStep);
    window.scrollTo(0, 0);
  };

  const validateStep = (step: FormStep): boolean => {
    const newErrors: Record<string, string> = {};

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const urlRegex = /^(https?:\/\/)?([\da-z\.-]+)\.([a-z\.]{2,6})([\/\w \.-]*)*\/?$/;

    switch (step) {
      case 1:
        if (!formData.businessName) {
          newErrors.businessName = "Please tell us your business name";
        } else if (formData.businessName.length < 2) {
          newErrors.businessName = "Business name must be at least 2 characters";
        } else if (formData.businessName.length > 100) {
          newErrors.businessName = "Business name must be less than 100 characters";
        }

        if (!formData.businessDescription) {
          newErrors.businessDescription = "Please describe your business";
        } else if (formData.businessDescription.length < 30) {
          newErrors.businessDescription = "Please provide a more detailed description (minimum 30 characters)";
        } else if (formData.businessDescription.length > 1000) {
          newErrors.businessDescription = "Business description must be less than 1000 characters";
        }

        if (!formData.problemSolved) {
          newErrors.problemSolved = "Please describe the problem you are solving";
        } else if (formData.problemSolved.length < 20) {
          newErrors.problemSolved = "Problem description must be at least 20 characters";
        }

        if (!formData.targetMarket) {
          newErrors.targetMarket = "Please describe your target market";
        } else if (formData.targetMarket.length < 20) {
          newErrors.targetMarket = "Target market description must be at least 20 characters";
        }

        if (!formData.ideaStage) newErrors.ideaStage = "Please select your business stage";
        if (formData.is_registered !== true && formData.is_registered !== false) {
          newErrors.is_registered = "Please select whether your startup is registered";
        }
        if (formData.ideaValidation.length === 0) newErrors.ideaValidation = "Please select at least one validation method";
        break;

      case 2:
        if (!formData.customerProblems) {
          newErrors.customerProblems = "Please describe customer problems";
        } else if (formData.customerProblems.length < 20) {
          newErrors.customerProblems = "Customer problems must be at least 20 characters";
        }

        if (!formData.customerSolutions) {
          newErrors.customerSolutions = "Please describe how customers currently solve this";
        } else if (formData.customerSolutions.length < 20) {
          newErrors.customerSolutions = "Solutions must be at least 20 characters";
        }

        if (!formData.productMarketFit) newErrors.productMarketFit = "Please rate your product-market fit";
        if (!formData.customerFeedback) {
          newErrors.customerFeedback = "Please share customer feedback";
        } else if (formData.customerFeedback.length < 20) {
          newErrors.customerFeedback = "Feedback must be at least 20 characters";
        }

        if (formData.marketResearch.length === 0) newErrors.marketResearch = "Please select your market research methods";
        break;

      case 3:
        if (!formData.scalabilityPlan) {
          newErrors.scalabilityPlan = "Please describe your scalability plan";
        } else if (formData.scalabilityPlan.length < 30) {
          newErrors.scalabilityPlan = "Scalability plan must be at least 30 characters";
        }

        if (!formData.scalingChallenges) {
          newErrors.scalingChallenges = "Please describe potential scaling challenges";
        } else if (formData.scalingChallenges.length < 20) {
          newErrors.scalingChallenges = "Scaling challenges must be at least 20 characters";
        }

        if (!formData.resourcesNeeded) {
          newErrors.resourcesNeeded = "Please describe resources needed for scaling";
        } else if (formData.resourcesNeeded.length < 20) {
          newErrors.resourcesNeeded = "Resources needed must be at least 20 characters";
        }

        if (!formData.growthProjection) {
          newErrors.growthProjection = "Please share your growth projection";
        } else if (formData.growthProjection.length < 20) {
          newErrors.growthProjection = "Growth projection must be at least 20 characters";
        }

        if (!formData.scalabilityMetrics) newErrors.scalabilityMetrics = "Please select your scalability metrics";
        break;

      case 4:
        if (!formData.productStatus) newErrors.productStatus = "Please select your product status";

        if (!formData.productFeatures) {
          newErrors.productFeatures = "Please describe your key product features";
        } else if (formData.productFeatures.length < 20) {
          newErrors.productFeatures = "Product features must be at least 20 characters";
        }

        if (!formData.productDifferentiation) {
          newErrors.productDifferentiation = "Please describe what makes your product unique";
        } else if (formData.productDifferentiation.length < 20) {
          newErrors.productDifferentiation = "Product differentiation must be at least 20 characters";
        }

        if (!formData.userTesting) {
          newErrors.userTesting = "Please share your user testing results";
        } else if (formData.userTesting.length < 20) {
          newErrors.userTesting = "User testing results must be at least 20 characters";
        }

        if (!formData.productRoadmap) {
          newErrors.productRoadmap = "Please describe your product roadmap";
        } else if (formData.productRoadmap.length < 20) {
          newErrors.productRoadmap = "Product roadmap must be at least 20 characters";
        }
        break;

      case 5:
        if (!formData.revenueModel) {
          newErrors.revenueModel = "Please describe your revenue model";
        } else if (formData.revenueModel.length < 20) {
          newErrors.revenueModel = "Revenue model must be at least 20 characters";
        }

        if (!formData.customerAcquisitionCost) {
          newErrors.customerAcquisitionCost = "Please estimate your customer acquisition cost";
        } else if (!/^\d+(\.\d+)?$/.test(formData.customerAcquisitionCost.trim())) {
          newErrors.customerAcquisitionCost = "Please provide a valid estimate";
        }

        if (!formData.lifetimeValue) {
          newErrors.lifetimeValue = "Please estimate customer lifetime value";
        } else if (!/^\d+(\.\d+)?$/.test(formData.lifetimeValue.trim())) {
          newErrors.lifetimeValue = "Please provide a valid estimate";
        }

        if (!formData.profitabilityTimeline) newErrors.profitabilityTimeline = "Please select your profitability timeline";

        if (!formData.businessModelValidation) {
          newErrors.businessModelValidation = "Please describe your business model validation";
        } else if (formData.businessModelValidation.length < 20) {
          newErrors.businessModelValidation = "Validation must be at least 20 characters";
        }
        break;

      case 6:
        if (!formData.projectedRevenue6M) {
          newErrors.projectedRevenue6M = "Please project your 6-month revenue";
        } else if (!/^\d+(\.\d+)?$/.test(formData.projectedRevenue6M.trim())) {
          newErrors.projectedRevenue6M = "Please provide a valid projection";
        }

        if (!formData.projectedRevenue12M) {
          newErrors.projectedRevenue12M = "Please project your 12-month revenue";
        } else if (!/^\d+(\.\d+)?$/.test(formData.projectedRevenue12M.trim())) {
          newErrors.projectedRevenue12M = "Please provide a valid projection";
        }

        if (!formData.fundingRequired) {
          newErrors.fundingRequired = "Please specify funding required";
        } else if (!/^\d+(\.\d+)?$/.test(formData.fundingRequired.trim())) {
          newErrors.fundingRequired = "Please provide a valid amount";
        }

        if (formData.fundingUse.length === 0) newErrors.fundingUse = "Please select how you will use the funding";

        if (!formData.financialAssumptions) {
          newErrors.financialAssumptions = "Please describe your financial assumptions";
        } else if (formData.financialAssumptions.length < 20) {
          newErrors.financialAssumptions = "Assumptions must be at least 20 characters";
        }
        break;

      case 7:
        if (!formData.founderBackground) {
          newErrors.founderBackground = "Please describe your background";
        } else if (formData.founderBackground.length < 20) {
          newErrors.founderBackground = "Background must be at least 20 characters";
        }

        if (!formData.founderExpertise) {
          newErrors.founderExpertise = "Please describe your expertise";
        } else if (formData.founderExpertise.length < 20) {
          newErrors.founderExpertise = "Expertise must be at least 20 characters";
        }

        if (!formData.teamCompletion) {
          newErrors.teamCompletion = "Please describe your team";
        } else if (formData.teamCompletion.length < 20) {
          newErrors.teamCompletion = "Team description must be at least 20 characters";
        }

        if (formData.skillGaps.length === 0) newErrors.skillGaps = "Please select skills you need to develop";

        if (!formData.leadershipExperience) {
          newErrors.leadershipExperience = "Please describe your leadership experience";
        } else if (formData.leadershipExperience.length < 20) {
          newErrors.leadershipExperience = "Leadership experience must be at least 20 characters";
        }
        break;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (formData.is_registered !== true && formData.is_registered !== false) {
      setErrors((prev) => ({ ...prev, is_registered: 'Please select whether your startup is registered' }));
      setCurrentStep(1);
      window.scrollTo(0, 0);
      return;
    }
    if (validateStep(7)) {
      if (isSubmitting) return;
      setIsSubmitting(true);
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (session?.access_token) {
          headers['Authorization'] = `Bearer ${session.access_token}`;
        }
        const applicantEmail = session?.user?.email || (typeof window !== 'undefined' ? localStorage.getItem('user_email') || '' : '');
        const applicantName = (formData.fullName || '').trim() || session?.user?.user_metadata?.full_name || 'Founder';

        const res = await fetch('/api/v1/applications', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            application_type: 'incubator',
            applicant_name: applicantName,
            applicant_email: applicantEmail,
            startup_name: formData.businessName,
            pitch: formData.businessDescription,
            is_registered: formData.is_registered,
            registration_number:
              formData.is_registered && formData.registration_number.trim()
                ? formData.registration_number.trim()
                : null,
            form_data: {
              ...formData,
              fullName: applicantName,
              email: applicantEmail,
              startupName: formData.businessName,
            },
          }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok) {
          showToast(json?.error || 'Failed to submit application');
          setIsSubmitting(false);
          return;
        }
        const createdId = json?.data?.id || json?.id || json?.application?.id || '';
        setIsSubmitting(false);
        router.push(`/programs/incubator/status${createdId ? `?id=${createdId}` : ''}`);
        return;
      } catch (err) {
        console.warn('Error submitting incubator application:', err);
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  if (!mounted) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-100 via-slate-50 to-slate-100 text-slate-900 flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-cyan-400"></div>
          <p className="mt-4 text-slate-500">Loading form...</p>
        </div>
      </div>
    );
  }

  if (submitted) {
    return <SubmissionSuccess />;
  }

  return (
    <ProgramFormShell
      steps={INCUBATOR_STEPS}
      currentStep={currentStep}
      backHref="/startup/application"
      lastSavedAt={lastSavedAt}
      isAutoSaving={isAutoSaving}
      onSaveDraft={saveDraft}
      toastMessage={toastMessage}
      isStepCompleted={(stepNum) => stepNum < currentStep}
      onGoToStep={(stepNum) => {
        if (stepNum <= currentStep) {
          setCurrentStep(stepNum as FormStep);
          window.scrollTo(0, 0);
        }
      }}
      hasValidationError={Object.keys(errors).length > 0}
      onPrev={handlePrev}
      onNext={handleNext}
      onSubmit={handleSubmit}
      isSubmitting={isSubmitting}
      submitted={submitted}
    >
      <form onSubmit={(e) => e.preventDefault()} className="space-y-6">
        {renderFormSection(currentStep, formData, setFormData, errors, prefilledFields, sanitizeDecimal)}
      </form>
    </ProgramFormShell>
  );
}

function getSectionTitle(step: FormStep): string {
  const titles: Record<FormStep, string> = {
    1: "Idea Evaluation",
    2: "Market Fit Validation",
    3: "Scalability Validation",
    4: "Product Validation",
    5: "Business Model Validation",
    6: "Financial Projection",
    7: "Founder Skills Validation",
  };
  return titles[step];
}

function renderFormSection(
  step: FormStep,
  formData: FormData,
  setFormData: (data: FormData) => void,
  errors: Record<string, string>,
  prefilledFields: Record<string, boolean>,
  sanitizeDecimal: (raw: string) => string
): React.ReactNode {
  switch (step) {
    case 1:
      return <Section1 formData={formData} setFormData={setFormData} errors={errors} prefilledFields={prefilledFields} />;
    case 2:
      return <Section2 formData={formData} setFormData={setFormData} errors={errors} />;
    case 3:
      return <Section3 formData={formData} setFormData={setFormData} errors={errors} />;
    case 4:
      return <Section4 formData={formData} setFormData={setFormData} errors={errors} />;
    case 5:
      return <Section5 formData={formData} setFormData={setFormData} errors={errors} sanitizeDecimal={sanitizeDecimal} />;
    case 6:
      return <Section6 formData={formData} setFormData={setFormData} errors={errors} sanitizeDecimal={sanitizeDecimal} />;
    case 7:
      return <Section7 formData={formData} setFormData={setFormData} errors={errors} prefilledFields={prefilledFields} />;
    default:
      return null;
  }
}

// Form Components
function FormInput({
  label,
  error,
  required = true,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label?: string; error?: string; required?: boolean }) {
  return (
    <div>
      {label && (
        <label className="block text-xs font-medium text-slate-700 mb-1.5">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
      )}
      <input
        {...props}
        className={`w-full px-3.5 py-2.5 text-sm bg-white border rounded-lg focus:outline-none transition ${
          error
            ? "border-rose-400 focus:border-rose-500 focus:ring-1 focus:ring-rose-500"
            : "border-slate-300 focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
        } text-slate-900 placeholder:text-slate-400`}
      />
      {error && <p className="text-rose-600 text-xs mt-1">{error}</p>}
    </div>
  );
}

function FormTextarea({
  label,
  error,
  required = true,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string; error?: string; required?: boolean }) {
  return (
    <div>
      {label && (
        <label className="block text-xs font-medium text-slate-700 mb-1.5">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
      )}
      <textarea
        {...props}
        className={`w-full px-3.5 py-2.5 text-sm bg-white border rounded-lg focus:outline-none transition resize-none ${
          error
            ? "border-rose-400 focus:border-rose-500 focus:ring-1 focus:ring-rose-500"
            : "border-slate-300 focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
        } text-slate-900 placeholder:text-slate-400`}
      />
      {error && <p className="text-rose-600 text-xs mt-1">{error}</p>}
    </div>
  );
}

function FormSelect({
  label,
  error,
  required = true,
  options,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string; error?: string; required?: boolean; options: { value: string; label: string }[] }) {
  return (
    <div>
      {label && (
        <label className="block text-sm font-medium mb-2">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
      )}
      <select
        {...props}
        className={`w-full px-4 py-2 bg-white border rounded-lg focus:outline-none transition ${
          error ? "border-red-400 focus:border-red-500" : "border-slate-300 focus:border-cyan-400"
        } text-slate-900`}
      >
        <option value="">Select an option</option>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {error && <p className="text-red-500 text-sm mt-1">{error}</p>}
    </div>
  );
}

function FormCheckboxGroup({
  label,
  error,
  required = true,
  options,
  value,
  onChange,
  max,
}: {
  label?: string;
  error?: string;
  required?: boolean;
  options: { value: string; label: string }[];
  value: string[];
  onChange: (values: string[]) => void;
  max?: number;
}) {
  const handleChange = (optValue: string) => {
    if (value.includes(optValue)) {
      onChange(value.filter((v) => v !== optValue));
    } else {
      if (max && value.length >= max) return;
      onChange([...value, optValue]);
    }
  };

  return (
    <div>
      {label && (
        <label className="block text-sm font-medium mb-3">
          {label} {required && <span className="text-red-500">*</span>}
          {max && <span className="text-slate-500 font-normal"> (Select up to {max})</span>}
        </label>
      )}
      <div className="space-y-2">
        {options.map((opt) => (
          <label key={opt.value} className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={value.includes(opt.value)}
              onChange={() => handleChange(opt.value)}
              disabled={!!(max && value.length >= max && !value.includes(opt.value))}
              className="w-4 h-4 rounded border-slate-300 bg-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            />
            <span>{opt.label}</span>
          </label>
        ))}
      </div>
      {error && <p className="text-red-500 text-sm mt-2">{error}</p>}
    </div>
  );
}

function FormRadioGroup({
  label,
  error,
  required = true,
  options,
  value,
  onChange,
}: {
  label?: string;
  error?: string;
  required?: boolean;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      {label && (
        <label className="block text-sm font-medium mb-3">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
      )}
      <div className="space-y-2">
        {options.map((opt) => (
          <label key={opt.value} className="flex items-center gap-3 cursor-pointer">
            <input
              type="radio"
              name={label}
              checked={value === opt.value}
              onChange={() => onChange(opt.value)}
              className="w-4 h-4 rounded-full border-slate-300 bg-white cursor-pointer"
            />
            <span>{opt.label}</span>
          </label>
        ))}
      </div>
      {error && <p className="text-red-500 text-sm mt-2">{error}</p>}
    </div>
  );
}

// Section 1 - Idea Evaluation
function Section1({ formData, setFormData, errors, prefilledFields = {} }: any) {
  return (
    <div className="space-y-6">
      {!prefilledFields.businessName && (
        <FormInput
          label="Business Name"
          value={formData.businessName}
          onChange={(e) => setFormData({ ...formData, businessName: e.target.value })}
          placeholder="Your business name"
          error={errors.businessName}
        />
      )}

      {!prefilledFields.businessDescription && (
        <FormTextarea
          label="Business Description"
          rows={4}
          value={formData.businessDescription}
          onChange={(e) => setFormData({ ...formData, businessDescription: e.target.value })}
          placeholder="Describe what your business does in detail..."
          error={errors.businessDescription}
        />
      )}

      {!prefilledFields.website && (
        <FormInput
          label="Website or Product Link"
          required={false}
          value={formData.website || ''}
          onChange={(e) => setFormData({ ...formData, website: e.target.value })}
          placeholder="https://yourstartup.com (optional)"
          error={errors.website}
        />
      )}

      <div className="space-y-3">
        <FormRadioGroup
          label="Is your startup registered?"
          value={formData.is_registered === true ? 'yes' : formData.is_registered === false ? 'no' : ''}
          onChange={(val) =>
            setFormData({
              ...formData,
              is_registered: val === 'yes',
              registration_number: val === 'yes' ? formData.registration_number : '',
            })
          }
          options={[
            { value: 'yes', label: 'Yes' },
            { value: 'no', label: 'No' },
          ]}
          error={errors.is_registered}
        />

        {formData.is_registered === true && (
          <FormInput
            label="Registration Number"
            required={false}
            value={formData.registration_number || ''}
            onChange={(e) => setFormData({ ...formData, registration_number: e.target.value })}
            placeholder="e.g. U72900KA2024PTC123456 (optional)"
          />
        )}
      </div>

      <FormTextarea
        label="Problem Solved"
        rows={3}
        value={formData.problemSolved}
        onChange={(e) => setFormData({ ...formData, problemSolved: e.target.value })}
        placeholder="What specific problem are you solving?"
        error={errors.problemSolved}
      />

      <FormTextarea
        label="Target Market"
        rows={3}
        value={formData.targetMarket}
        onChange={(e) => setFormData({ ...formData, targetMarket: e.target.value })}
        placeholder="Who is your target market? Be specific."
        error={errors.targetMarket}
      />

      <FormSelect
        label="Business Stage"
        value={formData.ideaStage}
        onChange={(e) => setFormData({ ...formData, ideaStage: e.target.value })}
        options={[
          { value: "MVP", label: "MVP Stage" },
          { value: "EarlyRevenue", label: "Early Revenue" },
          { value: "Growth", label: "Growth Stage" },
          { value: "Scaling", label: "Scaling Stage" },
        ]}
        error={errors.ideaStage}
      />

      <FormCheckboxGroup
        label="How have you validated this idea?"
        error={errors.ideaValidation}
        value={formData.ideaValidation}
        onChange={(val) => setFormData({ ...formData, ideaValidation: val })}
        options={[
          { value: "interviews", label: "Customer interviews" },
          { value: "surveys", label: "Surveys" },
          { value: "landing", label: "Landing page validation" },
          { value: "MVP", label: "MVP with real users" },
          { value: "revenue", label: "Early revenue" },
          { value: "partnerships", label: "Strategic partnerships" },
        ]}
      />
    </div>
  );
}

// Section 2 - Market Fit Validation
function Section2({ formData, setFormData, errors }: any) {
  return (
    <div className="space-y-6">
      <FormTextarea
        label="Customer Problems"
        rows={3}
        value={formData.customerProblems}
        onChange={(e) => setFormData({ ...formData, customerProblems: e.target.value })}
        placeholder="Describe the problems your customers face..."
        error={errors.customerProblems}
      />

      <FormTextarea
        label="Current Customer Solutions"
        rows={3}
        value={formData.customerSolutions}
        onChange={(e) => setFormData({ ...formData, customerSolutions: e.target.value })}
        placeholder="How are customers currently solving this problem?"
        error={errors.customerSolutions}
      />

      <FormSelect
        label="Product-Market Fit Status"
        value={formData.productMarketFit}
        onChange={(e) => setFormData({ ...formData, productMarketFit: e.target.value })}
        options={[
          { value: "Exploring", label: "Still exploring" },
          { value: "Developing", label: "Developing fit" },
          { value: "Validating", label: "Validating fit" },
          { value: "Strong", label: "Strong fit achieved" },
        ]}
        error={errors.productMarketFit}
      />

      <FormTextarea
        label="Customer Feedback"
        rows={4}
        value={formData.customerFeedback}
        onChange={(e) => setFormData({ ...formData, customerFeedback: e.target.value })}
        placeholder="Share specific feedback from your customers..."
        error={errors.customerFeedback}
      />

      <FormCheckboxGroup
        label="Market Research Methods Used"
        error={errors.marketResearch}
        value={formData.marketResearch}
        onChange={(val) => setFormData({ ...formData, marketResearch: val })}
        options={[
          { value: "interviews", label: "Interviews" },
          { value: "surveys", label: "Surveys" },
          { value: "analytics", label: "Analytics" },
          { value: "competitor", label: "Competitor analysis" },
          { value: "industry", label: "Industry reports" },
          { value: "focus", label: "Focus groups" },
        ]}
      />
    </div>
  );
}

// Section 3 - Scalability Validation
function Section3({ formData, setFormData, errors }: any) {
  return (
    <div className="space-y-6">
      <FormTextarea
        label="Scalability Plan"
        rows={4}
        value={formData.scalabilityPlan}
        onChange={(e) => setFormData({ ...formData, scalabilityPlan: e.target.value })}
        placeholder="How will you scale your business in the next 1-3 years?"
        error={errors.scalabilityPlan}
      />

      <FormTextarea
        label="Scaling Challenges"
        rows={3}
        value={formData.scalingChallenges}
        onChange={(e) => setFormData({ ...formData, scalingChallenges: e.target.value })}
        placeholder="What are the biggest challenges you might face while scaling?"
        error={errors.scalingChallenges}
      />

      <FormTextarea
        label="Resources Needed for Scaling"
        rows={3}
        value={formData.resourcesNeeded}
        onChange={(e) => setFormData({ ...formData, resourcesNeeded: e.target.value })}
        placeholder="What resources (people, capital, tech) will you need?"
        error={errors.resourcesNeeded}
      />

      <FormTextarea
        label="Growth Projection"
        rows={3}
        value={formData.growthProjection}
        onChange={(e) => setFormData({ ...formData, growthProjection: e.target.value })}
        placeholder="Describe your projected growth rate and milestones..."
        error={errors.growthProjection}
      />

      <FormSelect
        label="Key Scalability Metrics"
        value={formData.scalabilityMetrics}
        onChange={(e) => setFormData({ ...formData, scalabilityMetrics: e.target.value })}
        options={[
          { value: "Users", label: "User growth" },
          { value: "Revenue", label: "Revenue growth" },
          { value: "Retention", label: "Retention rate" },
          { value: "CAC", label: "Customer acquisition cost" },
          { value: "LTV", label: "Lifetime value" },
          { value: "Efficiency", label: "Operational efficiency" },
        ]}
        error={errors.scalabilityMetrics}
      />
    </div>
  );
}

// Section 4 - Product Validation
function Section4({ formData, setFormData, errors }: any) {
  return (
    <div className="space-y-6">
      <FormSelect
        label="Current Product Status"
        value={formData.productStatus}
        onChange={(e) => setFormData({ ...formData, productStatus: e.target.value })}
        options={[
          { value: "Concept", label: "Concept/Prototype" },
          { value: "Beta", label: "Beta version" },
          { value: "Live", label: "Live with early users" },
          { value: "Production", label: "Production ready" },
        ]}
        error={errors.productStatus}
      />

      <FormTextarea
        label="Key Product Features"
        rows={3}
        value={formData.productFeatures}
        onChange={(e) => setFormData({ ...formData, productFeatures: e.target.value })}
        placeholder="What are your core product features?"
        error={errors.productFeatures}
      />

      <FormTextarea
        label="Product Differentiation"
        rows={3}
        value={formData.productDifferentiation}
        onChange={(e) => setFormData({ ...formData, productDifferentiation: e.target.value })}
        placeholder="What makes your product unique compared to competitors?"
        error={errors.productDifferentiation}
      />

      <FormTextarea
        label="User Testing & Feedback"
        rows={3}
        value={formData.userTesting}
        onChange={(e) => setFormData({ ...formData, userTesting: e.target.value })}
        placeholder="What has user testing revealed? Share specific feedback..."
        error={errors.userTesting}
      />

      <FormTextarea
        label="Product Roadmap"
        rows={3}
        value={formData.productRoadmap}
        onChange={(e) => setFormData({ ...formData, productRoadmap: e.target.value })}
        placeholder="What are your product plans for the next 6-12 months?"
        error={errors.productRoadmap}
      />
    </div>
  );
}

// Section 5 - Business Model Validation
function Section5({ formData, setFormData, errors, sanitizeDecimal }: any) {
  return (
    <div className="space-y-6">
      <FormTextarea
        label="Revenue Model"
        rows={3}
        value={formData.revenueModel}
        onChange={(e) => setFormData({ ...formData, revenueModel: e.target.value })}
        placeholder="How do you make money? (e.g., subscription, one-time purchase, commission)"
        error={errors.revenueModel}
      />

      <FormInput
        label="Customer Acquisition Cost (CAC)"
        inputMode="decimal"
        value={formData.customerAcquisitionCost}
        onKeyDown={(e) => {
          if (['e', 'E', '+', '-'].includes(e.key)) e.preventDefault();
        }}
        onPaste={(e) => {
          e.preventDefault();
          setFormData({
            ...formData,
            customerAcquisitionCost: sanitizeDecimal(e.clipboardData.getData('text')),
          });
        }}
        onChange={(e) =>
          setFormData({ ...formData, customerAcquisitionCost: sanitizeDecimal(e.target.value) })
        }
        placeholder="e.g., 50 or 500"
        error={errors.customerAcquisitionCost}
      />

      <FormInput
        label="Customer Lifetime Value (LTV)"
        inputMode="decimal"
        value={formData.lifetimeValue}
        onKeyDown={(e) => {
          if (['e', 'E', '+', '-'].includes(e.key)) e.preventDefault();
        }}
        onPaste={(e) => {
          e.preventDefault();
          setFormData({
            ...formData,
            lifetimeValue: sanitizeDecimal(e.clipboardData.getData('text')),
          });
        }}
        onChange={(e) =>
          setFormData({ ...formData, lifetimeValue: sanitizeDecimal(e.target.value) })
        }
        placeholder="e.g., 500 or 5000"
        error={errors.lifetimeValue}
      />

      <FormSelect
        label="Profitability Timeline"
        value={formData.profitabilityTimeline}
        onChange={(e) => setFormData({ ...formData, profitabilityTimeline: e.target.value })}
        options={[
          { value: "Now", label: "Already profitable" },
          { value: "6M", label: "Within 6 months" },
          { value: "1Y", label: "Within 1 year" },
          { value: "2Y", label: "Within 2 years" },
          { value: "3Y+", label: "3+ years" },
        ]}
        error={errors.profitabilityTimeline}
      />

      <FormTextarea
        label="Business Model Validation"
        rows={3}
        value={formData.businessModelValidation}
        onChange={(e) => setFormData({ ...formData, businessModelValidation: e.target.value })}
        placeholder="How have you validated your business model?"
        error={errors.businessModelValidation}
      />
    </div>
  );
}

// Section 6 - Financial Projection
function Section6({ formData, setFormData, errors, sanitizeDecimal }: any) {
  return (
    <div className="space-y-6">
      <FormInput
        label="Projected Revenue (6 Months)"
        inputMode="decimal"
        value={formData.projectedRevenue6M}
        onKeyDown={(e) => {
          if (['e', 'E', '+', '-'].includes(e.key)) e.preventDefault();
        }}
        onPaste={(e) => {
          e.preventDefault();
          setFormData({
            ...formData,
            projectedRevenue6M: sanitizeDecimal(e.clipboardData.getData('text')),
          });
        }}
        onChange={(e) =>
          setFormData({ ...formData, projectedRevenue6M: sanitizeDecimal(e.target.value) })
        }
        placeholder="e.g., 100000"
        error={errors.projectedRevenue6M}
      />

      <FormInput
        label="Projected Revenue (12 Months)"
        inputMode="decimal"
        value={formData.projectedRevenue12M}
        onKeyDown={(e) => {
          if (['e', 'E', '+', '-'].includes(e.key)) e.preventDefault();
        }}
        onPaste={(e) => {
          e.preventDefault();
          setFormData({
            ...formData,
            projectedRevenue12M: sanitizeDecimal(e.clipboardData.getData('text')),
          });
        }}
        onChange={(e) =>
          setFormData({ ...formData, projectedRevenue12M: sanitizeDecimal(e.target.value) })
        }
        placeholder="e.g., 500000"
        error={errors.projectedRevenue12M}
      />

      <FormInput
        label="Funding Required"
        inputMode="decimal"
        value={formData.fundingRequired}
        onKeyDown={(e) => {
          if (['e', 'E', '+', '-'].includes(e.key)) e.preventDefault();
        }}
        onPaste={(e) => {
          e.preventDefault();
          setFormData({
            ...formData,
            fundingRequired: sanitizeDecimal(e.clipboardData.getData('text')),
          });
        }}
        onChange={(e) =>
          setFormData({ ...formData, fundingRequired: sanitizeDecimal(e.target.value) })
        }
        placeholder="e.g., 500000"
        error={errors.fundingRequired}
      />

      <FormCheckboxGroup
        label="How will you use the funding?"
        error={errors.fundingUse}
        value={formData.fundingUse}
        onChange={(val) => setFormData({ ...formData, fundingUse: val })}
        options={[
          { value: "Product", label: "Product development" },
          { value: "Hiring", label: "Hiring and team" },
          { value: "Marketing", label: "Marketing and sales" },
          { value: "Operations", label: "Operations and infrastructure" },
          { value: "Working", label: "Working capital" },
          { value: "Expansion", label: "Geographic expansion" },
        ]}
      />

      <FormTextarea
        label="Financial Assumptions"
        rows={4}
        value={formData.financialAssumptions}
        onChange={(e) => setFormData({ ...formData, financialAssumptions: e.target.value })}
        placeholder="Explain the key assumptions behind your financial projections..."
        error={errors.financialAssumptions}
      />
    </div>
  );
}

// Section 7 - Founder Skills Validation
function Section7({ formData, setFormData, errors, prefilledFields = {} }: any) {
  return (
    <div className="space-y-6">
      {!prefilledFields.fullName && (
        <FormInput
          label="Founder Full Name"
          required={false}
          value={formData.fullName || ''}
          onChange={(e: any) => setFormData({ ...formData, fullName: e.target.value })}
          placeholder="e.g. Jane Doe"
          error={errors.fullName}
        />
      )}

      <FormTextarea
        label="Founder Background"
        rows={3}
        value={formData.founderBackground}
        onChange={(e) => setFormData({ ...formData, founderBackground: e.target.value })}
        placeholder="Describe your background, education, and professional history..."
        error={errors.founderBackground}
      />

      <FormTextarea
        label="Relevant Expertise"
        rows={3}
        value={formData.founderExpertise}
        onChange={(e) => setFormData({ ...formData, founderExpertise: e.target.value })}
        placeholder="What expertise do you have that is relevant to this business?"
        error={errors.founderExpertise}
      />

      <FormTextarea
        label="Team Composition"
        rows={3}
        value={formData.teamCompletion}
        onChange={(e) => setFormData({ ...formData, teamCompletion: e.target.value })}
        placeholder="Who is on your team? What are their roles and expertise?"
        error={errors.teamCompletion}
      />

      <FormCheckboxGroup
        label="Key Skills You Need to Develop"
        error={errors.skillGaps}
        value={formData.skillGaps}
        onChange={(val) => setFormData({ ...formData, skillGaps: val })}
        options={[
          { value: "Sales", label: "Sales and business development" },
          { value: "Marketing", label: "Marketing and branding" },
          { value: "Product", label: "Product management" },
          { value: "Finance", label: "Financial management" },
          { value: "Operations", label: "Operations and scaling" },
          { value: "Technology", label: "Technology and engineering" },
          { value: "Leadership", label: "Leadership and management" },
        ]}
      />

      <FormTextarea
        label="Leadership Experience"
        rows={3}
        value={formData.leadershipExperience}
        onChange={(e) => setFormData({ ...formData, leadershipExperience: e.target.value })}
        placeholder="Describe your leadership and team management experience..."
        error={errors.leadershipExperience}
      />
    </div>
  );
}

// Submission Success Component
function SubmissionSuccess() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 via-slate-50 to-slate-100 text-slate-900 flex items-center justify-center px-4">
      <div className="max-w-2xl mx-auto text-center">
        <div className="mb-6">
          <div className="w-20 h-20 bg-gradient-to-br from-green-500 to-emerald-500 rounded-full flex items-center justify-center mx-auto">
            <CheckCircle className="w-12 h-12 text-white" />
          </div>
        </div>

        <h1 className="text-4xl md:text-5xl font-bold mb-4">
          Application Submitted Successfully!
        </h1>

        <p className="text-xl text-slate-600 mb-8">
          Thank you for submitting your Incubator Program Application.
        </p>

        <div className="bg-white rounded-lg border border-slate-200 p-8 mb-8">
          <p className="text-slate-600 mb-4">
            Our team will review your comprehensive submission and assess your startup readiness.
          </p>
          <p className="text-slate-600 mb-4">
            <strong>Next Steps:</strong>
          </p>
          <ul className="text-left space-y-2 text-slate-600 max-w-md mx-auto">
            <li>Check - We will conduct a detailed evaluation within 5-7 business days</li>
            <li>Check - If selected, we will schedule an interview with our team</li>
            <li>Check - You will receive detailed feedback and next steps</li>
            <li>Check - Selected startups will begin the 6-month incubation program</li>
          </ul>
        </div>

        <div className="space-y-3">
          <p className="text-slate-500">
            Keep an eye on your email for updates.
          </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link href="/startup/application">
            <Button variant="outline" className="w-full sm:w-auto px-6 py-5 text-sm font-semibold border-slate-300 text-slate-700 hover:bg-slate-50">
              Explore Programs
            </Button>
          </Link>
          <Link href="/startup/dashboard">
            <Button className="w-full sm:w-auto bg-gradient-to-r from-cyan-500 to-purple-500 hover:from-cyan-600 hover:to-purple-600 px-6 py-5 text-sm font-semibold text-white">
              Go to Startup Dashboard
            </Button>
          </Link>
        </div>
        </div>

        <p className="text-xs text-slate-500 mt-8">
          ARBA Accelerator - Building Tomorrow Leaders Today
        </p>
      </div>
    </div>
  );
}
