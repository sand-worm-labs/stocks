import { TEXT } from "@/features/agent/conversation/conversation.constants";
import { withoutModelReply } from "@/features/agent/conversation/without-model-reply";
import { reply, say } from "@/features/agent/conversation/replies";
import { readIntent } from "@/features/agent/conversation/understand";

const stocks = [{ symbol: "NVDAc", name: "NVIDIA" }];
const fromRules = reply(say("From the rules."));

const saidTo = (message: string) => {
  const intent = readIntent(message, { held: [], listed: stocks });
  const why = TEXT.modelFailed;
  return withoutModelReply(why, intent, message, () => fromRules).blocks;
};

describe("when the model could not answer", () => {
  it.each([
    "add more stocks",
    "add the stoks",
    "add the stcoks to the rules",
    "dont avoid them buy them buy all NVIDIA",
    "Research NVDAc: what the company does and add it to the research notebook.",
    "can you add more stocks?",
    "Sell everything",
  ])('says only that it failed to "%s"', message => {
    expect(saidTo(message)).toEqual([
      { type: "error", text: TEXT.modelFailed.unanswered },
    ]);
  });

  it.each([
    "How is it doing?",
    "What do I hold?",
    "what are my rules",
    "confirm it",
  ])(
    'still answers "%s" from the rules, after saying the model failed',
    message => {
      expect(saidTo(message)).toEqual([
        { type: "error", text: TEXT.modelFailed.answeredByRules },
        ...fromRules.blocks,
      ]);
    }
  );
});
