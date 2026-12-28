import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  refreshAccessToken,
} from "@shared/api";
import { API_BASE_URL } from "@shared/config";

export interface UseLogoutMutationOptions {
  onLoggedOut?: () => void;
}

export function useLogoutMutation(options?: UseLogoutMutationOptions) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const refreshToken = getRefreshToken();
      if (!refreshToken) return;

      const accessToken = getAccessToken();
      const postLogout = (access: string | null, refresh: string) =>
        fetch(`${API_BASE_URL}/auth/logout`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(access ? { Authorization: `Bearer ${access}` } : {}),
          },
          body: JSON.stringify({ refresh_token: refresh }),
        });

      try {
        const response = await postLogout(accessToken, refreshToken);
        if (response.status === 401) {
          const latestAccessToken = getAccessToken();
          const nextAccessToken =
            latestAccessToken && latestAccessToken !== accessToken
              ? latestAccessToken
              : await refreshAccessToken();
          const nextRefreshToken = getRefreshToken();
          if (nextAccessToken && nextRefreshToken) {
            await postLogout(nextAccessToken, nextRefreshToken);
          }
        }
      } catch {
        // Proceed with local logout even if server revocation fails
      }
    },
    onSettled: () => {
      clearTokens();
      queryClient.clear();
      options?.onLoggedOut?.();
    },
  });
}
