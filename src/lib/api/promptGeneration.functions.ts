import { apiFetch } from "./client";

export type GeneratePromptInput = {
  step: string;
  variables: string[];
  tools: string[];
  outputLabels: string[];
  currentPrompt: string;
};

export function generatePrompt({
  data,
}: {
  data: GeneratePromptInput;
}): Promise<{ prompt: string; variables: string[] }> {
  return apiFetch("/api/v0/configuration-prompts/generate", {
    method: "POST",
    body: JSON.stringify({
      step: data.step,
      variables: data.variables,
      tools: data.tools,
      output_labels: data.outputLabels,
      current_prompt: data.currentPrompt,
    }),
  });
}
