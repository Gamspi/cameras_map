import { useQuery } from "@tanstack/react-query";
import { fetchMe } from "../api/userApi";

export const userKeys = {
  all: ["user"] as const,
  me: () => [...userKeys.all, "me"] as const,
};

export function useMeQuery(enabled = true) {
  return useQuery({
    queryKey: userKeys.me(),
    queryFn: ({ signal }) => fetchMe(signal),
    enabled,
  });
}
