import Anthropic from "@anthropic-ai/sdk";

let client: Anthropic | null = null;

function getClient(): Anthropic {
  if (!client) client = new Anthropic();
  return client;
}

export type PrioritySuggestion = {
  priority: "Low" | "Medium" | "High" | "Urgent";
  reason: string;
};

const SYSTEM_PROMPT =
  "You triage incoming tasks for a project management tool. Given a task's name and description, " +
  "classify how urgently it needs attention as Low, Medium, High, or Urgent, and give a one-sentence reason.";

export async function suggestTaskPriority(name: string, description?: string): Promise<PrioritySuggestion> {
  const response = await getClient().messages.create({
    model: "claude-opus-5",
    max_tokens: 300,
    thinking: { type: "disabled" },
    output_config: {
      effort: "low",
      format: {
        type: "json_schema",
        schema: {
          type: "object",
          properties: {
            priority: { type: "string", enum: ["Low", "Medium", "High", "Urgent"] },
            reason: { type: "string" },
          },
          required: ["priority", "reason"],
          additionalProperties: false,
        },
      },
    },
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: `Task name: ${name}\nDescription: ${description?.trim() || "(none provided)"}`,
      },
    ],
  });

  if (response.stop_reason === "refusal") {
    throw new Error("Priority suggestion was declined");
  }

  const textBlock = response.content.find((block) => block.type === "text");
  if (!textBlock || textBlock.type !== "text") {
    throw new Error("No suggestion returned");
  }

  return JSON.parse(textBlock.text) as PrioritySuggestion;
}
