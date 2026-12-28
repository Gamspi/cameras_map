import { useMutation, useQueryClient } from "@tanstack/react-query";
import { analysisKeys, type AnalysisItem, type AnalysisType } from "@entities/analysis";
import { videoKeys } from "@entities/video";
import { runAnalysis } from "../api/runAnalysis";

export interface RunAnalysisVariables {
  videoId: number;
  type: AnalysisType;
}

export interface UseRunAnalysisMutationOptions {
  onSuccess?: (analysis: AnalysisItem) => void;
}

export function useRunAnalysisMutation(
  options: UseRunAnalysisMutationOptions = {},
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ videoId, type }: RunAnalysisVariables) =>
      runAnalysis(videoId, type),
    onSuccess: async (analysis) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: analysisKeys.all }),
        queryClient.invalidateQueries({ queryKey: videoKeys.all }),
      ]);
      options.onSuccess?.(analysis);
    },
  });
}
