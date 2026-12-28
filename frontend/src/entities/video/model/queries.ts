import { useQuery } from "@tanstack/react-query";
import { fetchVideo, fetchVideoFilters, fetchVideos } from "../api/videoApi";
import type { VideoQueryParams } from "../model/types";

export const videoKeys = {
  all: ["videos"] as const,
  lists: () => [...videoKeys.all, "list"] as const,
  list: (params: VideoQueryParams) => [...videoKeys.lists(), params] as const,
  details: () => [...videoKeys.all, "detail"] as const,
  detail: (id: number) => [...videoKeys.details(), id] as const,
  filters: () => [...videoKeys.all, "filters"] as const,
};

export function useVideosQuery(params: VideoQueryParams = {}, enabled = true) {
  return useQuery({
    queryKey: videoKeys.list(params),
    queryFn: ({ signal }) => fetchVideos(params, signal),
    enabled,
  });
}

export function useVideoQuery(id: number | null | undefined, enabled = true) {
  return useQuery({
    queryKey: videoKeys.detail(id ?? 0),
    queryFn: ({ signal }) => fetchVideo(id!, signal),
    enabled: enabled && id !== null && id !== undefined,
  });
}

export function useVideoFiltersQuery(enabled = true) {
  return useQuery({
    queryKey: videoKeys.filters(),
    queryFn: ({ signal }) => fetchVideoFilters(signal),
    staleTime: 60_000,
    enabled,
  });
}
