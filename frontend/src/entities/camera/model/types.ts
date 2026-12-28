export interface GeoJSONPoint {
  type: "Point";
  coordinates: [number, number];
}

export interface GeoJSONCameraProperties {
  id: string;
  camera_id: string;
  camera_name: string;
  camera_place_cd: number;
  camera_place: string;
  camera_type: string;
  has_video: boolean;
  videos_count: number;
}

export interface GeoJSONCameraFeature {
  type: "Feature";
  properties: GeoJSONCameraProperties;
  geometry: GeoJSONPoint;
}

export interface GeoJSONFeatureCollection {
  type: "FeatureCollection";
  features: GeoJSONCameraFeature[];
}

export interface CameraListItem {
  id: string;
  camera_id: string;
  camera_name: string;
  camera_class_cd: number;
  camera_class: string;
  camera_type_cd: number;
  camera_type: string;
  model: string;
  serial_number: string;
  camera_place_cd: number;
  camera_place: string;
  latitude: number;
  longitude: number;
  azimuth: number;
  videos_count: number;
  has_video: boolean;
}

export interface CameraDetailResponse extends CameraListItem {
  is_archived: boolean;
  process_dttm: string;
}

export interface CameraGroupItem {
  camera_place_cd: number;
  camera_place: string;
  latitude: number;
  longitude: number;
  cameras_count: number;
  videos_count: number;
  has_video: boolean;
  cameras: CameraListItem[];
}

export interface CameraListResponse {
  items: CameraListItem[];
  total: number;
  offset: number;
  limit: number;
  groups?: CameraGroupItem[] | null;
}

export interface FilterOptionItem {
  cd: number;
  name: string;
}

export interface CameraFiltersResponse {
  models: string[];
  types: FilterOptionItem[];
  classes: FilterOptionItem[];
}

export interface CameraQueryParams {
  q?: string;
  videos_from?: number;
  videos_to?: number;
  model?: string[];
  camera_type_cd?: number[];
  camera_class_cd?: number[];
  group_by_place?: boolean;
  offset?: number;
  limit?: number;
}
