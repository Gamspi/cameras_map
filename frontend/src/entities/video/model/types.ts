export type TimeOfDay = "morning" | "day" | "evening" | "night";

export type TracingStatus = "queued" | "run" | "done" | "error";

export interface VideoCameraRef {
  id: string;
  camera_id: string;
  camera_name: string;
  camera_place: string;
}

export interface VideoAuthorRef {
  id: string;
  full_name: string;
  short_name: string;
  email: string;
}

export interface VideoListItem {
  id: number;
  name: string;
  original_filename: string;
  camera: VideoCameraRef;
  author: VideoAuthorRef;
  duration_sec: number | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  time_of_day: TimeOfDay | null;
  tracing_status: TracingStatus;
  tracing_error: string | null;
  queue_position: number | null;
  queue_total: number | null;
  counter: number;
  size_bytes: number;
  uploaded_at: string;
  can_delete: boolean;
}

export interface VideoDetailResponse extends VideoListItem {
  frame_url: string | null;
  processing_started_at: string | null;
  processing_finished_at: string | null;
}

export interface VideoListResponse {
  items: VideoListItem[];
  total: number;
  offset: number;
  limit: number;
}

export interface AcceptedVideoItem {
  id: number;
  name: string;
  camera_id: string;
  tracing_status: TracingStatus;
  queue_position: number | null;
  queue_total: number | null;
  size_bytes: number;
  uploaded_at: string;
}

export interface RejectedFileItem {
  filename: string;
  reason: string;
}

export interface VideoUploadResponse {
  accepted: AcceptedVideoItem[];
  rejected: RejectedFileItem[];
}

export interface VideoDownloadResponse {
  url: string;
  expires_in: number;
  filename: string;
}

export interface VideoFiltersResponse {
  authors: VideoAuthorRef[];
}

export interface VideoQueryParams {
  camera_uuid?: string;
  q?: string;
  date_from?: string;
  date_to?: string;
  duration_from?: number;
  duration_to?: number;
  time_of_day?: TimeOfDay[];
  tracing_status?: TracingStatus[];
  author_id?: string[];
  author?: string;
  sort?: "uploaded_at_desc" | "uploaded_at_asc";
  offset?: number;
  limit?: number;
}
