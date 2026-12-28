import { apiRequest } from "@shared/api";
import type { TokenPairResponse } from "@entities/user";

export interface LoginPayload {
  email: string;
  password: string;
}

export function loginRequest(payload: LoginPayload): Promise<TokenPairResponse> {
  return apiRequest<TokenPairResponse>("/auth/login", {
    method: "POST",
    body: payload,
    skipAuth: true,
  });
}
