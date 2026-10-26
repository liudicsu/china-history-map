/**
 * Frozen enumerations for the data model.
 *
 * @see docs/DATA.md §2 (confidence, method)
 * @see docs/DATA.md §3.2 (unit level, change kind)
 * @see docs/DATA.md §4 (regime labels)
 * @see docs/DATA.md §4.1 (polity)
 * @see docs/DESIGN.md §3.1 (entity types)
 */

/** Confidence scale, DATA §2. */
export const CONFIDENCE = ['high', 'medium', 'low', 'none'] as const;
export type Confidence = (typeof CONFIDENCE)[number];

/** Geometry derivation method, DATA §2. */
export const METHOD = [
  'recorded',
  'estimated',
  'modern-reconstruction',
  'algorithmic',
  'hand-drawn',
] as const;
export type Method = (typeof METHOD)[number];

/** How a claim's value was obtained (ADR 0005). Distinct from geometry METHOD. */
export const CLAIM_METHOD = ['recorded', 'derived', 'estimated', 'pd-historic-map'] as const;
export type ClaimMethod = (typeof CLAIM_METHOD)[number];

/** Regime polity label, DATA §4. */
export const POLITY = [
  'dynasty',
  'feudal-state',
  'kingdom',
  'khanate',
  'tribal-confederation',
  'local-regime',
  'fanzhen',
  'warlord',
  'rebel',
  'jimi',
  'tusi',
] as const;
export type Polity = (typeof POLITY)[number];

/** Regime economy label, DATA §4. */
export const ECONOMY = ['agrarian', 'pastoral', 'forest-fishing', 'oasis', 'plateau'] as const;
export type Economy = (typeof ECONOMY)[number];

/** Regime region label, DATA §4. */
export const REGION = [
  'zhongyuan',
  'jiangnan',
  'lingnan',
  'sichuan',
  'mobei',
  'xiyu',
  'qingzang',
  'dongbei',
  'yungui',
  'overseas',
] as const;
export type Region = (typeof REGION)[number];

/**
 * Historiographical school of a claim, DESIGN §19.1; ADR 0007: main values follow Chinese authoritative sources in every period, non-Chinese views (intl-consensus/alt) stay as claims.
 * `source` (TR-34): not a competing reading but the original upstream value kept verbatim after a higher-priority source
 * replaced or clipped the main value (e.g. CHGIS geometry before 谭图-priority clipping/demotion); the claim's `note` must say so.
 */
export const SCHOOL = ['intl-consensus', 'cn-mainstream', 'cn-official', 'alt', 'source'] as const;
export type School = (typeof SCHOOL)[number];

/** Administrative unit level, DATA §3.2. */
export const UNIT_LEVEL = ['regime-direct', 'r1', 'r2', 'county', 'sub'] as const;
export type UnitLevel = (typeof UNIT_LEVEL)[number];

/** Kind of unit change event, DATA §3.2. */
export const UNIT_CHANGE_KIND = [
  'create',
  'rename',
  'reparent',
  'split',
  'merge',
  'abolish',
  'restore',
  'relocate-seat',
  'upgrade',
  'downgrade',
  'regime-change',
] as const;
export type UnitChangeKind = (typeof UNIT_CHANGE_KIND)[number];

/** Review workflow status, DATA §2. */
export const REVIEW_STATUS = ['ai-draft', 'ai-verified', 'owner-spot-checked'] as const;
export type ReviewStatus = (typeof REVIEW_STATUS)[number];

/**
 * Entity types from DESIGN §3.1, plus `wall-structure` (DATA §7).
 */
export const ENTITY_TYPE = [
  'regime',
  'unit',
  'place',
  'settlement',
  'water',
  'work',
  'wall',
  'wall-structure',
  'pass',
  'mil',
  'event',
  'route',
  'series',
  'person',
  'story',
] as const;
export type EntityType = (typeof ENTITY_TYPE)[number];

/** Published data packages, DATA §1.2. */
export const PACKAGE_ID = ['core', 'admin', 'eras', 'osm', 'econ-sa', 'econ-nc', 'dem'] as const;
export type PackageId = (typeof PACKAGE_ID)[number];

/**
 * SPDX license identifier for each package, DATA §1.2.
 *
 * `eras` is published as CC BY-SA 4.0 even though DDBC is BY-SA 3.0/2.5
 * (DATA §13 L11); `dem` keeps the upstream Copernicus DEM license reference.
 */
export const PACKAGE_LICENSE = {
  core: 'CC-BY-NC-4.0',
  admin: 'CC-BY-NC-SA-4.0',
  eras: 'CC-BY-SA-4.0',
  'econ-sa': 'CC-BY-SA-4.0',
  'econ-nc': 'CC-BY-NC-SA-4.0',
  osm: 'ODbL-1.0',
  dem: 'LicenseRef-Copernicus-DEM',
} as const satisfies Record<PackageId, string>;

/** Backwards-compatible alias for `PACKAGE_LICENSE`. */
export const LICENSE_BY_PACKAGE = PACKAGE_LICENSE;
