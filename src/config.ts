// GA4 measurement ID from build-time configuration. When it is not set, the
// site ships with no analytics tag at all (never a placeholder ID).
const raw = (import.meta.env.PUBLIC_GA4_ID ?? '').trim();
if (raw && !/^G-[A-Z0-9]{4,}$/.test(raw)) {
  throw new Error(`PUBLIC_GA4_ID must look like G-ABC123DEF4, got "${raw}"`);
}
export const ga4Id: string | null = raw || null;
