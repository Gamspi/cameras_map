import { useMutation } from "@tanstack/react-query";
import { registerRequest, type RegisterPayload } from "../api/register";

export function useRegisterMutation() {
  return useMutation({
    mutationFn: (payload: RegisterPayload) => registerRequest(payload),
  });
}
