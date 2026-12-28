import { apiRequest } from "@shared/api";
import type { UserResponse } from "@entities/user";

export interface RegisterPayload {
  email: string;
  full_name: string;
  password: string;
  organization?: string | null;
}

export function registerRequest(payload: RegisterPayload): Promise<UserResponse> {
  return apiRequest<UserResponse>("/auth/register", {
    method: "POST",
    body: payload,
    skipAuth: true,
  });
}
