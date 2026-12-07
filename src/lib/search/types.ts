/** M2 2.9 search / 今政区树 result shapes. */

export type SearchHit = {
  unitId: string;
  name: string;
  level: string;
  vf: number | null;
  vt: number | null;
  placeId: string | null;
  modernName: string | null;
  seat: { lng: number; lat: number } | null;
  /** Group key: placeId, or seat cluster, for 今地不同. */
  placeKey: string;
  /** Display 今地 (sourced modern name, or honest empty). */
  placeLabel: string;
};

export type SearchGroup = {
  placeKey: string;
  placeLabel: string;
  hits: SearchHit[];
};

export type PlaceTreeCounty = {
  id: string;
  name: string;
  gbCode: string;
};

export type PlaceTreePrefecture = {
  id: string;
  name: string;
  gbCode: string;
  counties: PlaceTreeCounty[];
};

export type PlaceTreeProvince = {
  id: string;
  name: string;
  gbCode: string;
  prefectures: PlaceTreePrefecture[];
};

export type PlaceTree = {
  notice: string;
  provinces: PlaceTreeProvince[];
};
