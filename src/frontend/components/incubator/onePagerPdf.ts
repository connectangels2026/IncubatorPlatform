export interface OnePagerStartupData {
  id: string;
  startup_name?: string;
  name?: string;
  logo_url?: string | null;
  logo_color?: string | null;
  initials?: string | null;
  sector?: string;
  stage?: string;
  tagline?: string;
  description?: string;
  problem_statement?: string;
  solution_description?: string;
  target_market?: string;
  business_model?: string;
  funding_ask?: number | string | null;
  funding_raised?: number | string | null;
  team_size?: number;
  founder_name?: string;
  founder_email?: string;
  contact_email?: string;
  website?: string;
  mrr?: number;
  customer_count?: number;
  milestones?: string;
  one_pager_updated_at?: string | null;
  updated_at?: string | null;
  created_at?: string | null;
}

export interface OnePagerSurveyData {
  survey_no?: number;
  revenue?: number;
  funding_raised?: number;
  customers?: number;
  team_size?: number;
  jobs_created?: number;
  milestones?: string | null;
  submitted_at?: string | null;
}

export function formatOnePagerDate(d?: string | null): string {
  if (!d) return 'Never';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return 'Never';
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatTractionText(survey?: OnePagerSurveyData | null): string {
  if (!survey) return 'N/A';
  const parts = [
    `Revenue: $${Number(survey.revenue || 0).toLocaleString()}`,
    `Customers: ${Number(survey.customers || 0).toLocaleString()}`,
    `Jobs created: ${Number(survey.jobs_created || 0).toLocaleString()}`,
  ];
  if (survey.milestones) {
    parts.push(`Milestones: ${survey.milestones}`);
  }
  return parts.join('  •  ');
}

export async function downloadInvestorOnePagerPdf(
  s: OnePagerStartupData,
  survey?: OnePagerSurveyData | null
) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = 44;
  const title = s.startup_name || s.name || 'Startup One-Pager';
  const effectiveDate = s.one_pager_updated_at || s.updated_at || s.created_at;

  // Diagonal Arba360 watermark
  pdf.saveGraphicsState();
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(54);
  pdf.setTextColor(235, 238, 245);
  pdf.text('Arba360', pageW / 2, pageH / 2, { align: 'center', angle: 40 });
  pdf.restoreGraphicsState();

  let y = 50;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(20);
  pdf.setTextColor(15, 23, 42);
  pdf.text(title, margin, y);
  y += 16;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10.5);
  pdf.setTextColor(71, 85, 105);
  if (s.tagline) {
    const tagLines = pdf.splitTextToSize(s.tagline, pageW - margin * 2);
    pdf.text(tagLines.slice(0, 2), margin, y);
    y += Math.min(tagLines.length, 2) * 14 + 4;
  }

  pdf.setFontSize(9.5);
  pdf.text(
    `Sector: ${s.sector || '—'}   |   Stage: ${s.stage || '—'}   |   Updated: ${formatOnePagerDate(effectiveDate)}`,
    margin,
    y
  );
  y += 12;
  pdf.setDrawColor(226, 232, 240);
  pdf.line(margin, y, pageW - margin, y);
  y += 18;

  const addSection = (label: string, text: string, maxLines = 4) => {
    if (y > pageH - 52) return;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10);
    pdf.setTextColor(15, 23, 42);
    pdf.text(label, margin, y);
    y += 13;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9.5);
    pdf.setTextColor(51, 65, 85);
    const lines = pdf.splitTextToSize(text || 'Not provided', pageW - margin * 2);
    pdf.text(lines.slice(0, maxLines), margin, y);
    y += Math.min(lines.length, maxLines) * 12.5 + 10;
  };

  addSection('Problem', s.problem_statement || s.description || 'Not provided');
  addSection('Solution', s.solution_description || 'Not provided');
  addSection('Market Size', s.target_market || 'Not provided', 3);
  addSection('Business Model', s.business_model || 'Not provided', 3);
  addSection('Traction (Latest Survey)', formatTractionText(survey), 3);

  const fundingAskLabel = s.funding_ask
    ? `$${Number(s.funding_ask).toLocaleString()}`
    : 'Not specified';
  const fundingRaisedLabel = `$${Number(s.funding_raised || 0).toLocaleString()}`;
  addSection('Funding', `Funding Ask: ${fundingAskLabel}   |   Funding Raised: ${fundingRaisedLabel}`, 2);

  addSection(
    'Team',
    `Founder: ${s.founder_name || '—'}   |   Team Size: ${survey?.team_size || s.team_size || 1}`,
    2
  );
  addSection(
    'Contact',
    `Email: ${s.contact_email || s.founder_email || '—'}   |   Website: ${s.website || '—'}`,
    2
  );

  pdf.save(`${title.replace(/[^a-zA-Z0-9_-]+/g, '_')}_OnePager.pdf`);
}
