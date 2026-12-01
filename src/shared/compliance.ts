export const FUNDING_COMPLIANCE_THRESHOLD = 3_000_000;

export const ALLOWED_ENTITY_TYPES = ['Proprietorship', 'LLP', 'Pvt Ltd'] as const;
export type AllowedEntityType = (typeof ALLOWED_ENTITY_TYPES)[number];

export function normalizeEntityType(value?: string | null): string {
  const v = (value || '').trim();
  if (!v) return '';
  const lower = v.toLowerCase();
  if (lower === 'pvt ltd' || lower.includes('private limited')) return 'Pvt Ltd';
  if (lower === 'llp' || lower.includes('limited liability partnership')) return 'LLP';
  if (lower === 'proprietorship' || lower.includes('sole proprietorship')) return 'Proprietorship';
  return v;
}

export function isAllowedEntityType(value?: string | null): boolean {
  const normalized = normalizeEntityType(value);
  return (ALLOWED_ENTITY_TYPES as readonly string[]).includes(normalized);
}

export function getMissingFundingCompliance(startup: {
  funding_raised?: number | string | null;
  business_plan_url?: string | null;
  legally_registered?: boolean | null;
  registration_type?: string | null;
  registration_certificate_url?: string | null;
}): string[] {
  const funding = Number(startup?.funding_raised || 0);
  if (!Number.isFinite(funding) || funding < FUNDING_COMPLIANCE_THRESHOLD) {
    return [];
  }

  const missing: string[] = [];
  if (!startup.business_plan_url || !String(startup.business_plan_url).trim()) {
    missing.push('Business plan document upload');
  }
  if (!startup.legally_registered) {
    missing.push('"Legally registered" checked');
  }
  if (!isAllowedEntityType(startup.registration_type)) {
    missing.push('Entity type (Proprietorship / LLP / Pvt Ltd)');
  }
  if (!startup.registration_certificate_url || !String(startup.registration_certificate_url).trim()) {
    missing.push('Registration certificate upload');
  }
  return missing;
}

export function isOnePagerUpdateDue(onePagerUpdatedAt?: string | null): boolean {
  if (!onePagerUpdatedAt) return true;
  const ts = new Date(onePagerUpdatedAt).getTime();
  if (Number.isNaN(ts)) return true;
  const cutoff = new Date();
  cutoff.setFullYear(cutoff.getFullYear() - 1);
  return ts < cutoff.getTime();
}
