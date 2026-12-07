export { parseSearchQuery, pinyinInitials, simplifyChinese, type ParsedQuery } from './normalize';
export {
  buildSearchEntries,
  pickUnitForModernPlace,
  searchUnitIndex,
  searchUnits,
  unitsForModernPlace,
  type SearchableEntry,
} from './search';
export {
  buildPlaceTreeFromIndex,
  gbCodeFromPlaceId,
  placeIdFromGb,
  placePathLabels,
  MODERN_ADMIN_BOUNDARY_NOTICE,
} from './place-tree';
export { modernPlaceSeatMap, seatForModernPlace, type ModernPlaceSeat } from './place-seats';
export { resolveModernPlaceSelection, type PlaceResolution } from './resolve-place';
export type {
  PlaceTree,
  PlaceTreeCounty,
  PlaceTreePrefecture,
  PlaceTreeProvince,
  SearchGroup,
  SearchHit,
} from './types';
