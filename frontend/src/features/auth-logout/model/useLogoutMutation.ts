import { useMutation, useQueryClient } from "@tanstack/react-query";
import { clearTokens, getRefreshToken } from "@shared/api";
import { logoutRequest } from "../api/logout";

export interface UseLogoutMutationOptions {
  onLoggedOut?: () => void;
}

export function useLogoutMutation(options?: UseLogoutMutationOptions) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const refreshToken = getRefreshToken();
      if (!refreshToken) return;
      try {
        await logoutRequest(refreshToken);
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
