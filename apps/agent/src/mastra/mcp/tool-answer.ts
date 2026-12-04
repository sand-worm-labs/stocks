import { z } from "zod";

// How a tool answers over MCP: blocks of content, and whether it failed
const answerSchema = z.object({
  content: z.array(z.object({ type: z.string(), text: z.string().optional() })),
  isError: z.boolean().optional(),
});

/// The words in what a tool answered, so a person is never shown the envelope they came in, and whether it is a refusal
export function readToolAnswer(answer: unknown) {
  if (typeof answer === "string") return { text: answer, isError: false };

  const parsed = answerSchema.safeParse(answer);
  if (!parsed.success)
    return { text: JSON.stringify(answer ?? ""), isError: false };

  const { content, isError = false } = parsed.data;
  const text = content.flatMap(block => block.text ?? []).join("\n");
  return { text, isError };
}
