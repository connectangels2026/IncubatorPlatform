export interface PolicyTemplate {
  id: string;
  title: string;
  description: string;
  category: 'Compliance' | 'Governance' | 'Legal & IP' | 'Financial' | 'People';
  audience?: 'startups' | 'mentors' | 'both';
  iconName: 'shield' | 'file' | 'users' | 'lock' | 'award' | 'dollar' | 'trending' | 'userCheck' | 'heart' | 'graduation';
  body: string;
}

export const POLICY_TEMPLATES: PolicyTemplate[] = [
  {
    id: 'privacy-policy',
    title: 'Privacy Policy',
    description: 'How founder, mentor, and applicant data is collected, stored, and protected.',
    category: 'Compliance',
    audience: 'both',
    iconName: 'shield',
    body: `PRIVACY POLICY
Effective Date: {{date}}
Organization: {{incubator_name}}

1. Information We Collect
{{incubator_name}} collects information you provide directly during program applications, startup onboarding, mentor matching, and platform usage, including names, email addresses, pitch decks, and financial metrics.

2. How We Use Information
We use collected data solely to evaluate applications, administer incubation cohorts, facilitate mentor and investor introductions, and generate anonymized ecosystem reports.

3. Data Sharing & Security
We do not sell personal or proprietary startup data. Access is restricted to authorized {{incubator_name}} staff and vetted program mentors under confidentiality obligations.

4. Contact
For privacy inquiries or data deletion requests, contact us at {{email}}.`,
  },
  {
    id: 'terms-conditions',
    title: 'Terms & Conditions',
    description: 'Platform access rules, program participation terms, and liability limits.',
    category: 'Governance',
    iconName: 'file',
    body: `TERMS & CONDITIONS
Last Updated: {{date}}
Organization: {{incubator_name}}

1. Acceptance of Terms
By accessing the {{incubator_name}} portal or participating in our incubation programs, founders, mentors, and partners agree to these Terms & Conditions.

2. Program Participation
Admitted startups agree to attend scheduled milestone reviews, provide accurate progress updates, and comply with all facility and platform guidelines.

3. Platform Acceptable Use
Users must not misuse portal access, scrape directory data, or share confidential cohort materials outside authorized channels.

4. Limitation of Liability
{{incubator_name}} provides mentorship, resources, and introductions on an "as-is" basis without guarantee of commercial or fundraising outcomes.

5. Contact
Questions regarding these terms may be sent to {{email}}.`,
  },
  {
    id: 'code-of-conduct',
    title: 'Code of Conduct',
    description: 'Expected professional standards across cohorts, events, and workspaces.',
    category: 'People',
    audience: 'both',
    iconName: 'users',
    body: `CODE OF CONDUCT
Effective Date: {{date}}
Organization: {{incubator_name}}

1. Purpose
{{incubator_name}} is committed to fostering an inclusive, respectful, and collaborative environment for all founders, mentors, investors, and staff.

2. Expected Behavior
All community members must treat peers professionally, give constructive feedback, respect shared workspaces, and uphold ethical business practices.

3. Unacceptable Behavior
Discrimination, harassment, dishonesty in reporting, or unauthorized solicitation within the cohort will not be tolerated and may result in program removal.

4. Reporting Concerns
Violations may be reported confidentially to {{email}}.`,
  },
  {
    id: 'confidentiality-nda',
    title: 'Confidentiality / NDA',
    description: 'Mutual non-disclosure standards for pitch decks, demos, and reviews.',
    category: 'Legal & IP',
    iconName: 'lock',
    body: `CONFIDENTIALITY & NON-DISCLOSURE POLICY
Effective Date: {{date}}
Organization: {{incubator_name}}

1. Confidential Information
"Confidential Information" includes non-public business plans, source code, customer lists, financial projections, and technical designs shared within {{incubator_name}}.

2. Obligations
Program staff, evaluators, and mentors agree to hold Confidential Information in strict confidence and use it solely for program evaluation and mentorship.

3. Exclusions
Obligations do not apply to information that is publicly available, independently developed, or required to be disclosed by law.

4. Contact
For NDA inquiries, reach out to {{email}}.`,
  },
  {
    id: 'mentor-agreement',
    title: 'Mentor Agreement',
    description: 'Core mentorship engagement terms, responsibilities, and advisory scope.',
    category: 'Governance',
    audience: 'mentors',
    iconName: 'userCheck',
    body: `MENTOR AGREEMENT
Effective Date: {{date}}
Organization: {{incubator_name}}

1. Role & Scope
Mentors provide non-binding strategic guidance to assigned startups without creating an employment or fiduciary relationship with {{incubator_name}}.

2. Commitment
Mentors agree to attend scheduled sessions, submit concise post-session reports, and notify startups promptly when rescheduling is required.

3. Contact
For questions regarding this agreement, contact {{email}}.`,
  },
  {
    id: 'mentor-nda',
    title: 'Mentor NDA',
    description: 'Non-disclosure terms protecting startup pitch decks, metrics, and IP.',
    category: 'Legal & IP',
    audience: 'mentors',
    iconName: 'lock',
    body: `MENTOR NON-DISCLOSURE AGREEMENT (NDA)
Effective Date: {{date}}
Organization: {{incubator_name}}

1. Confidential Information
All non-public startup decks, financials, code, and strategy discussed in mentorship sessions remain strictly confidential.

2. Use Restrictions
Mentors will use Confidential Information solely to advise assigned startups and will not disclose or exploit it commercially.

3. Contact
Contact {{email}} for NDA inquiries.`,
  },
  {
    id: 'conflict-of-interest',
    title: 'Conflict of Interest',
    description: 'Disclosure rules for competing ventures, investments, or paid consulting.',
    category: 'Compliance',
    audience: 'mentors',
    iconName: 'shield',
    body: `MENTOR CONFLICT OF INTEREST POLICY
Effective Date: {{date}}
Organization: {{incubator_name}}

1. Disclosure Obligation
Mentors must promptly disclose any direct or indirect financial, advisory, or competitive interest involving an assigned startup.

2. Recusal
If a material conflict exists, the mentor will recuse themselves from advising that startup and notify {{incubator_name}}.

3. Contact
Disclosures may be sent to {{email}}.`,
  },
  {
    id: 'session-guidelines',
    title: 'Session Guidelines',
    description: 'Best practices for preparing, conducting, and reporting mentorship sessions.',
    category: 'People',
    audience: 'mentors',
    iconName: 'graduation',
    body: `MENTORSHIP SESSION GUIDELINES
Effective Date: {{date}}
Organization: {{incubator_name}}

1. Preparation
Review the startup's agenda, challenges, and prior action items before each session.

2. Documentation
Complete the post-session report (advice provided, action items, progress status) within 24 hours of session completion.

3. Contact
For scheduling support, contact {{email}}.`,
  },
  {
    id: 'mentor-fee-payment',
    title: 'Mentor Fee / Payment',
    description: 'Honorarium, pro-bono expectations, and invoicing rules for mentors.',
    category: 'Financial',
    audience: 'mentors',
    iconName: 'dollar',
    body: `MENTOR FEE & PAYMENT POLICY
Effective Date: {{date}}
Organization: {{incubator_name}}

1. Engagement Type
Mentorship may be pro-bono or compensated as agreed in writing with {{incubator_name}}.

2. Invoicing & Payouts
Approved paid sessions are settled monthly against completed session reports and valid invoices submitted to {{email}}.`,
  },
  {
    id: 'ip-ownership',
    title: 'IP Ownership',
    description: 'Clarifies founder IP retention and incubator license boundaries.',
    category: 'Legal & IP',
    iconName: 'award',
    body: `INTELLECTUAL PROPERTY (IP) OWNERSHIP POLICY
Effective Date: {{date}}
Organization: {{incubator_name}}

1. Founder IP Retention
Startups retain 100% ownership of all intellectual property, inventions, code, trademarks, and patents developed prior to or during the {{incubator_name}} program, unless explicitly agreed otherwise in writing.

2. Shared & Background IP
Any background IP or lab tools provided by {{incubator_name}} remain the property of {{incubator_name}} or its respective licensors.

3. Publicity License
Startups grant {{incubator_name}} a limited, non-exclusive license to display startup names and logos for portfolio showcases.

4. Contact
Direct IP questions to {{email}}.`,
  },
  {
    id: 'fee-refund',
    title: 'Fee & Refund',
    description: 'Program fees, workspace billing schedules, and refund eligibility.',
    category: 'Financial',
    iconName: 'dollar',
    body: `FEE & REFUND POLICY
Effective Date: {{date}}
Organization: {{incubator_name}}

1. Program & Workspace Fees
Applicable cohort fees, desk rentals, or lab usage charges are communicated in writing prior to startup onboarding at {{incubator_name}}.

2. Refund Eligibility
Application fees are non-refundable. Program fees may be refunded pro-rata if a startup withdraws in writing within 14 days of cohort commencement.

3. Billing Disputes
Disputes or invoice requests must be submitted within 30 days to {{email}}.`,
  },
  {
    id: 'equity-investment',
    title: 'Equity & Investment',
    description: 'Standard equity terms, SAFE/convertible notes, and investor ethics.',
    category: 'Financial',
    iconName: 'trending',
    body: `EQUITY & INVESTMENT POLICY
Effective Date: {{date}}
Organization: {{incubator_name}}

1. Equity Terms
Where {{incubator_name}} provides seed capital or takes program equity, exact terms are governed by a separate executed SAFE, convertible note, or SHA.

2. Conflict of Interest
Staff and mentors must disclose any personal financial interest before advising a startup on fundraising terms.

3. Investor Introductions
{{incubator_name}} facilitates warm introductions without acting as a broker-dealer.

4. Contact
Investment queries: {{email}}.`,
  },
  {
    id: 'mentor-guidelines',
    title: 'Mentor Guidelines',
    description: 'Engagement expectations, neutrality, and advisory boundaries for mentors.',
    category: 'People',
    iconName: 'userCheck',
    body: `MENTOR GUIDELINES
Effective Date: {{date}}
Organization: {{incubator_name}}

1. Role of Mentors
Mentors volunteer strategic guidance, domain expertise, and network access to accelerate {{incubator_name}} startups.

2. Confidentiality & Ethics
Mentors must not solicit paid consulting fees during assigned pro-bono office hours or use startup insights for competing ventures.

3. Feedback & Scheduling
Mentors are encouraged to log session notes promptly in the portal and notify {{email}} if unable to attend scheduled sessions.`,
  },
  {
    id: 'anti-harassment',
    title: 'Anti-Harassment',
    description: 'Zero-tolerance policy and reporting channel for safe workspaces.',
    category: 'People',
    iconName: 'heart',
    body: `ANTI-HARASSMENT POLICY
Effective Date: {{date}}
Organization: {{incubator_name}}

1. Commitment
{{incubator_name}} maintains a zero-tolerance policy toward harassment, bullying, intimidation, or discrimination of any kind across physical and digital spaces.

2. Scope
This policy applies to all founders, team members, mentors, investors, guests, and {{incubator_name}} personnel.

3. Reporting & Investigation
Any incident should be reported immediately to {{email}}. All reports are investigated promptly, fairly, and confidentially without retaliation.`,
  },
  {
    id: 'exit-graduation',
    title: 'Exit & Graduation',
    description: 'Graduation criteria, alumni benefits, and offboarding checklist.',
    category: 'Governance',
    iconName: 'graduation',
    body: `EXIT & GRADUATION POLICY
Effective Date: {{date}}
Organization: {{incubator_name}}

1. Graduation Criteria
Startups graduate upon completing core cohort milestones, demo day presentation, and program duration at {{incubator_name}}.

2. Offboarding & Access
Graduating startups must settle outstanding dues, return physical lab/access badges, and complete the exit feedback survey.

3. Alumni Network
Graduated startups transition to {{incubator_name}} Alumni status with continued access to select events and investor showcases.

4. Contact
Alumni inquiries: {{email}}.`,
  },
];

export function fillPolicyPlaceholders(
  templateBody: string,
  vars: { incubatorName: string; email: string; date: string }
): string {
  return templateBody
    .replace(/\{\{incubator_name\}\}/g, vars.incubatorName)
    .replace(/\{\{email\}\}/g, vars.email)
    .replace(/\{\{date\}\}/g, vars.date);
}
