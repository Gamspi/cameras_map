import { apiRequest } from "@shared/api";
import type {
  CameraDetailResponse,
  CameraFiltersResponse,
  CameraListResponse,
  CameraQueryParams,
  GeoJSONFeatureCollection,
} from "../model/types";

export function fetchCamerasGeoJSON(
  bbox?: string,
  signal?: AbortSignal,
): Promise<GeoJSONFeatureCollection> {
  return apiRequest<GeoJSONFeatureCollection>("/cameras/geojson", {
    query: bbox ? { bbox } : undefined,
    signal,
  });
}

export function fetchCameras(
  params: CameraQueryParams = {},
  signal?: AbortSignal,
): Promise<CameraListResponse> {
  return apiRequest<CameraListResponse>("/cameras", {
    query: {
      q: params.q,
      videos_from: params.videos_from,
      videos_to: params.videos_to,
      model: params.model,
      camera_type_cd: params.camera_type_cd,
      camera_class_cd: params.camera_class_cd,
      group_by_place: params.group_by_place,
      offset: params.offset,
      limit: params.limit,
    },
    signal,
  });
}

export function fetchCamera(
  id: string,
  signal?: AbortSignal,
): Promise<CameraDetailResponse> {
  return apiRequest<CameraDetailResponse>(`/cameras/${encodeURIComponent(id)}`, {
    signal,
  });
}

export function fetchCameraFilters(
  signal?: AbortSignal,
): Promise<CameraFiltersResponse> {
  return apiRequest<CameraFiltersResponse>("/filters/cameras", { signal });
}
