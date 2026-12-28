import { useQuery } from "@tanstack/react-query";
import {
  fetchCamera,
  fetchCameraFilters,
  fetchCameras,
  fetchCamerasGeoJSON,
} from "../api/cameraApi";
import type { CameraQueryParams } from "../model/types";

export const cameraKeys = {
  all: ["cameras"] as const,
  geojson: (bbox?: string) => [...cameraKeys.all, "geojson", bbox ?? "all"] as const,
  lists: () => [...cameraKeys.all, "list"] as const,
  list: (params: CameraQueryParams) => [...cameraKeys.lists(), params] as const,
  details: () => [...cameraKeys.all, "detail"] as const,
  detail: (id: string) => [...cameraKeys.details(), id] as const,
  filters: () => [...cameraKeys.all, "filters"] as const,
};

export function useCamerasGeoJSONQuery(bbox?: string, enabled = true) {
  return useQuery({
    queryKey: cameraKeys.geojson(bbox),
    queryFn: ({ signal }) => fetchCamerasGeoJSON(bbox, signal),
    enabled,
  });
}

export function useCamerasQuery(params: CameraQueryParams = {}, enabled = true) {
  return useQuery({
    queryKey: cameraKeys.list(params),
    queryFn: ({ signal }) => fetchCameras(params, signal),
    enabled,
  });
}

export function useCameraQuery(id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: cameraKeys.detail(id ?? ""),
    queryFn: ({ signal }) => fetchCamera(id!, signal),
    enabled: enabled && Boolean(id),
  });
}

export function useCameraFiltersQuery(enabled = true) {
  return useQuery({
    queryKey: cameraKeys.filters(),
    queryFn: ({ signal }) => fetchCameraFilters(signal),
    staleTime: 60_000,
    enabled,
  });
}
