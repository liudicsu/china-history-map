/**
 * Historiographical school of a claim, DESIGN §19.1; ADR 0007: main values follow Chinese authoritative sources in every period, non-Chinese views (intl-consensus/alt) stay as claims.
 * `source` (TR-34): not a competing reading but the original upstream value kept verbatim after a higher-priority source
 * replaced or clipped the main value (e.g. CHGIS geometry before 谭图-priority clipping/demotion); the claim's `note` must say so.
 */
export const SCHOOL = ['intl-consensus', 'cn-mainstream', 'cn-official', 'alt', 'source'] as const;
export type School = (typeof SCHOOL)[number];
