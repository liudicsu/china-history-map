export { parseSearchQuery, simplifyChinese, type ParsedQuery } from './normalize';
export {
  buildSearchEntries,
  pickUnitForModernPlace,
  searchUnitIndex,
  searchUnits,
  unitsForModernPlace,
  type PinyinExtractor,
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

export {
  ADM2_BOUNDARIES_PATH,
  EMPTY_OUTLINE,
  MODERN_OUTLINE_LAYER_ID,
  MODERN_OUTLINE_SOURCE_ID,
  featureForShapeId,
  loadAdm2Boundaries,
  outlineFeatureCollection,
  outlineForModernPlace,
  type OutlineFeature,
  type OutlineFeatureCollection,
} from './modern-outline';
export {
  PLACE_ADM2_MAP_PATH,
  hydratePlaceAdm2Map,
  loadPlaceAdm2Map,
  parsePlaceCrosswalk,
  placeCrosswalkByPlaceId,
  shapeIdForPlace,
  type PlaceCrosswalkRow,
} from './place-crosswalk';
