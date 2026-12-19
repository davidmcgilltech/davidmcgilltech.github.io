export const GA4_PLACEHOLDER = 'G-XXXXXXXXXX';
const raw = (import.meta.env.PUBLIC_GA4_ID ?? '').trim();
if (raw && !/^G-[A-Z0-9]{4,}$/.test(raw)) {
  throw new Error(`PUBLIC_GA4_ID must look like G-XXXXXXXXXX, got "${raw}"`);
}
export const ga4Id: string = raw || GA4_PLACEHOLDER;
