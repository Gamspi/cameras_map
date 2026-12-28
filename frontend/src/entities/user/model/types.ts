export interface TokenPairResponse {
  access_token: string;
  refresh_token: string;
  token_type: "bearer";
  expires_in: number;
}

export interface UserShortResponse {
  id: string;
  full_name: string;
  short_name: string;
  email: string;
}

export interface UserResponse {
  id: string;
  email: string;
  full_name: string;
  short_name: string;
  organization: string | null;
  created_at: string;
}

export interface RecentVideoCamera {
  id: string;
  camera_id: string;
  camera_name: string;
}

export interface RecentVideoItem {
  id: number;
  name: string;
  camera: RecentVideoCamera;
  tracing_status: "queued" | "run" | "done" | "error";
  time_of_day: "morning" | "day" | "evening" | "night" | null;
  duration_sec: number | null;
  counter: number;
  size_bytes: number;
  uploaded_at: string;
}

export interface MeResponse extends UserResponse {
  recent_videos: RecentVideoItem[];
}
