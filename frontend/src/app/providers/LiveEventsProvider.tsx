import { useEffect, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { subscribeToEvents } from "@shared/api";
import { analysisKeys } from "@entities/analysis";
import { cameraKeys } from "@entities/camera";
import { userKeys } from "@entities/user";
import { videoKeys } from "@entities/video";
import { useAuth } from "./AuthProvider";

export interface LiveEventsProviderProps {
  children: ReactNode;
}

export function LiveEventsProvider({ children }: LiveEventsProviderProps) {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isAuthenticated) return;

    const controller = new AbortController();

    subscribeToEvents({
      signal: controller.signal,
      onEvent: (message) => {
        switch (message.event) {
          case "video.updated":
          case "video.deleted":
            void queryClient.invalidateQueries({ queryKey: videoKeys.all });
            void queryClient.invalidateQueries({ queryKey: userKeys.all });
            break;
          case "camera.updated":
            void queryClient.invalidateQueries({ queryKey: cameraKeys.all });
            break;
          case "analysis.updated":
            void queryClient.invalidateQueries({ queryKey: analysisKeys.all });
            void queryClient.invalidateQueries({ queryKey: videoKeys.all });
            break;
          default:
            break;
        }
      },
    });

    return () => {
      controller.abort();
    };
  }, [isAuthenticated, queryClient]);

  return <>{children}</>;
}
