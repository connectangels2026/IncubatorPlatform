export interface OnePagerSurveyData {
  revenue?: number | null;
  funding_raised?: number | null;
  customers?: number | null;
  team_size?: number | null;
  jobs_created?: number | null;
  milestones?: string | null;
  submitted_at?: string | null;
}

export interface OnePagerData {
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
  revenue_model?: string;
  funding_ask?: number | string | null;
  funding_raised?: number | null;
  team_size?: number | null;
  founder_name?: string;
  founder_email?: string;
  contact_email?: string;
  website?: string;
  one_pager_updated_at?: string | null;
  updated_at?: string | null;
  created_at?: string | null;
  latest_survey?: OnePagerSurveyData | null;
}

export function formatOnePagerDate(d?: string | null): string {
  if (!d) return 'Never';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return 'Never';
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatTractionText(survey?: OnePagerSurveyData | null): string {
  if (!survey) return 'N/A';
  const parts: string[] = [];
  if (survey.revenue !== undefined && survey.revenue !== null) {
    parts.push(`Revenue: $${Number(survey.revenue).toLocaleString()}`);
  }
  if (survey.customers !== undefined && survey.customers !== null) {
    parts.push(`Customers: ${survey.customers}`);
  }
  if (survey.jobs_created !== undefined && survey.jobs_created !== null) {
    parts.push(`Jobs created: ${survey.jobs_created}`);
  }
  if (survey.milestones) {
    parts.push(`Milestones: ${survey.milestones}`);
  }
  return parts.length > 0 ? parts.join('   |   ') : 'N/A';
}

export async function downloadOnePagerPdf(s: OnePagerData) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = 44;
  const title = s.startup_name || s.name || 'Startup One-Pager';
  const lastDate = formatOnePagerDate(s.one_pager_updated_at || s.updated_at || s.created_at);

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
  y += 18;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10.5);
  pdf.setTextColor(71, 85, 105);
  if (s.tagline) {
    const tagLines = pdf.splitTextToSize(s.tagline, pageW - margin * 2);
    pdf.text(tagLines, margin, y);
    y += tagLines.length * 14 + 4;
  }

  pdf.setFontSize(9.5);
  pdf.text(
    `Sector: ${s.sector || '—'}   |   Stage: ${s.stage || '—'}   |   Last updated: ${lastDate}`,
    margin,
    y
  );
  y += 12;
  pdf.setDrawColor(226, 232, 240);
  pdf.line(margin, y, pageW - margin, y);
  y += 18;

  const addSection = (label: string, text: string) => {
    if (y > pageH - 55) return;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10);
    pdf.setTextColor(15, 23, 42);
    pdf.text(label, margin, y);
    y += 13;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9.5);
    pdf.setTextColor(51, 65, 85);
    const lines = pdf.splitTextToSize(text || 'Not provided', pageW - margin * 2);
    pdf.text(lines.slice(0, 5), margin, y);
    y += Math.min(lines.length, 5) * 12.5 + 10;
  };

  addSection('Problem', s.problem_statement || s.description || 'Not provided');
  addSection('Solution', s.solution_description || 'Not provided');
  addSection('Market Size', s.target_market || 'Not provided');
  addSection('Business Model', s.business_model || s.revenue_model || 'Not provided');
  addSection('Traction (Latest Survey)', formatTractionText(s.latest_survey));

  const askText = s.funding_ask ? `$${Number(s.funding_ask).toLocaleString()}` : 'N/A';
  const raisedText =
    s.funding_raised !== undefined && s.funding_raised !== null
      ? `$${Number(s.funding_raised).toLocaleString()}`
      : 'N/A';
  addSection('Funding Ask & Raised', `Ask: ${askText}   |   Raised: ${raisedText}`);
  addSection(
    'Team',
    `Founder: ${s.founder_name || '—'}   |   Team size: ${s.latest_survey?.team_size || s.team_size || 1}`
  );
  addSection(
    'Contact',
    `Email: ${s.contact_email || s.founder_email || '—'}   |   Website: ${s.website || '—'}`
  );

  pdf.save(`${title.replace(/[^a-zA-Z0-9_-]+/g, '_')}_OnePager.pdf`);
}
