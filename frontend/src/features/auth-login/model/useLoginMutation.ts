import { useMutation, useQueryClient } from "@tanstack/react-query";
import { setTokens } from "@shared/api";
import { userKeys } from "@entities/user";
import { loginRequest, type LoginPayload } from "../api/login";

export function useLoginMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: LoginPayload) => loginRequest(payload),
    onSuccess: async (tokens) => {
      setTokens(tokens.access_token, tokens.refresh_token);
      await queryClient.invalidateQueries({ queryKey: userKeys.all });
    },
  });
}
