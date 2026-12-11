import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { z } from "zod";

import { Asking, Caller } from "@/core/decorators/asking.decorator";
import { ForPeople } from "@/core/decorators/for-people.decorator";
import { ZodPipe } from "@/core/pipes/zod.pipe";
import { SandwormSession } from "@/features/auth/sandworm/sandworm-session.service";
import { NOTEBOOK_KINDS } from "@/features/strategies/notebooks/notebook.constants";
import { TESTNET_DEPOSIT_MAX } from "@/features/strategies/trading/trade.constants";

import { AgentNotebooks } from "./agent-notebooks.service";
import { AgentThread } from "./agent-thread.service";
import { AgentQuestions } from "./questions/agent-questions.service";
import { ResearchNotes } from "./research-notes.service";
import {
  MOST_ANSWERS,
  MOST_STOCKS_PICKED,
  OTHER_MAX_LENGTH,
  QUESTION_ID_MAX_LENGTH,
  SYMBOL_MAX_LENGTH,
} from "./questions/question.constants";
import {
  CLIENT_NAME_MAX_LENGTH,
  MESSAGE_MAX_LENGTH,
  MODEL_NAME_MAX_LENGTH,
  REPLY_MAX_LENGTH,
  REQUEST_MAX_LENGTH,
  STEP_TEXT_MAX_LENGTH,
  TOOL_NAME_MAX_LENGTH,
} from "./agent.constants";

// The model is the one the person chose in the chat, sent with every message: provider/name, as OpenRouter writes it
const sayingSchema = z
  .object({
    text: z.string().trim().max(MESSAGE_MAX_LENGTH).default(""),
    model: z.string().trim().max(MODEL_NAME_MAX_LENGTH).optional(),
    // Set to have the idea the strategy was made from answered. The strategy holds its words, so none are sent.
    isIdea: z.boolean().optional(),
    // The person's earlier message these words are an edit of. It and all that followed make way for them.
    replaces: z.string().uuid().optional(),
  })
  .refine(({ text, isIdea }) => isIdea || text.length > 0);
const decisionSchema = z.object({ decision: z.enum(["confirm", "cancel"]) });
// What the person picked on a card of questions; none closes it with nothing set
const symbols = z
  .array(z.string().max(SYMBOL_MAX_LENGTH))
  .max(MOST_STOCKS_PICKED);
const answersSchema = z.object({
  answers: z
    .array(
      z.object({
        questionId: z.string().max(QUESTION_ID_MAX_LENGTH),
        value: z.union([
          z.string().max(OTHER_MAX_LENGTH),
          z.number().finite(),
          symbols,
        ]),
      })
    )
    .max(MOST_ANSWERS),
});
// What an agent from outside did, and when its work began, which is what makes its steps one message
const tellingSchema = z.object({
  session: z.string().datetime(),
  tool: z.string().trim().min(1).max(TOOL_NAME_MAX_LENGTH),
  kind: z.enum(["read", "write", "destructive"]),
  text: z.string().trim().min(1).max(STEP_TEXT_MAX_LENGTH),
  isError: z.boolean(),
  request: z.string().trim().min(1).max(REQUEST_MAX_LENGTH).optional(),
  client: z.string().trim().min(1).max(CLIENT_NAME_MAX_LENGTH).optional(),
  // The Sandworm notebook the step worked in
  notebookUrl: z.string().url().max(500).optional(),
});
// An answer the person keeps, as it was written: markdown, with its links
const noteSchema = z.object({
  note: z.string().trim().min(1).max(REPLY_MAX_LENGTH),
});
const notebookSchema = z.object({ kind: z.enum(NOTEBOOK_KINDS) });
// A trade for the person's wallet to sign. Its prices come when they confirm, so only what they asked for is here.
const tradeSchema = z.object({
  action: z.enum(["buy", "sell", "close", "rebalance"]),
  amount: z.number().positive().finite().max(TESTNET_DEPOSIT_MAX).optional(),
  symbols: symbols.optional(),
  share: z.number().gt(0).max(1).optional(),
});
// What the person asked an agent, in their words, and its closing reply. The reply is long, as it is written by a model.
const replySchema = z.object({
  request: z.string().trim().min(1).max(REQUEST_MAX_LENGTH).optional(),
  message: z.string().trim().min(1).max(REPLY_MAX_LENGTH),
  session: z.string().datetime().optional(),
});

// The conversation with the agent about one strategy. It belongs to the strategy and to the person who made it, so it is the same wherever
// they open it, and nobody else can read or add to it.
@ApiTags("Agent")
@ForPeople()
@Controller("strategies/:id/agent")
export class AgentController {
  constructor(
    private readonly thread: AgentThread,
    private readonly sandworm: SandwormSession,
    private readonly questions: AgentQuestions,
    private readonly researchNotes: ResearchNotes,
    private readonly notebooks: AgentNotebooks
  ) {}

  @Get()
  open(@Asking() { ownerId }: Caller, @Param("id") id: string) {
    return this.thread.open(ownerId, id);
  }

  // The card of questions still waiting, if there is one
  @Get("questions")
  openQuestions(@Asking() { ownerId }: Caller, @Param("id") id: string) {
    return this.questions.open(ownerId, id);
  }

  @Post("questions/:messageId")
  @HttpCode(200)
  answerQuestions(
    @Asking() { ownerId }: Caller,
    @Param("id") id: string,
    @Param("messageId") messageId: string,
    @Body(new ZodPipe(answersSchema)) body: z.infer<typeof answersSchema>
  ) {
    return this.questions.answer(ownerId, id, messageId, body.answers);
  }

  @Post("messages")
  @HttpCode(200)
  async say(
    @Asking() { ownerId }: Caller,
    @Param("id") id: string,
    @Body(new ZodPipe(sayingSchema)) saying: z.infer<typeof sayingSchema>
  ) {
    // The person's login on Sandworm, renewed if it has run out, as for research: the model is run through it, on their own workspace
    const sandwormToken = await this.sandworm.tokenOf(ownerId);
    return this.thread.say(ownerId, id, saying.text, {
      model: saying.model,
      sandwormToken,
      isIdea: saying.isIdea,
      replaces: saying.replaces,
    });
  }

  // The stop button: the answer being worked on is given up, and its message says so
  @Post("stop")
  @HttpCode(200)
  stop(@Asking() { ownerId }: Caller, @Param("id") id: string) {
    return this.thread.stop(ownerId, id);
  }

  // What an agent from outside (Claude, through the Stocks MCP) did on the strategy, told as it goes so the person can read it here
  @Post("log")
  @HttpCode(200)
  async tell(
    @Asking() { ownerId, isAppAgent }: Caller,
    @Param("id") id: string,
    @Body(new ZodPipe(tellingSchema)) body: z.infer<typeof tellingSchema>
  ) {
    const { session, ...told } = body;
    await this.thread.tell(ownerId, id, session, { ...told, isAppAgent });
    const { notebookUrl, kind } = told;
    if (notebookUrl && kind !== "read")
      this.notebooks.publishWritten(ownerId, id, notebookUrl);
    return { ok: true };
  }

  // What the person asked an agent and its closing reply, so the whole conversation can be read here
  @Post("reply")
  @HttpCode(200)
  async keepReply(
    @Asking() { ownerId, isAppAgent }: Caller,
    @Param("id") id: string,
    @Body(new ZodPipe(replySchema)) body: z.infer<typeof replySchema>
  ) {
    // The app keeps its own agent's conversation as it happens, so a copy handed back would say it twice
    if (isAppAgent) return { ok: true };
    await this.thread.keepReply(ownerId, id, body);
    return { ok: true };
  }

  // Keeps an answer in the strategy's research notebook
  // The Sandworm notebook an agent is to work in, made in the strategy's folder if it has none
  @Post("notebooks")
  @HttpCode(200)
  openNotebook(
    @Asking() { ownerId }: Caller,
    @Param("id") id: string,
    @Body(new ZodPipe(notebookSchema)) { kind }: z.infer<typeof notebookSchema>
  ) {
    return this.notebooks.open(ownerId, id, kind);
  }

  @Post("research-notes")
  @HttpCode(200)
  addToResearch(
    @Asking() { ownerId }: Caller,
    @Param("id") id: string,
    @Body(new ZodPipe(noteSchema)) { note }: z.infer<typeof noteSchema>
  ) {
    return this.researchNotes.add(ownerId, id, note);
  }

  // Puts a trade in the chat as a card, which the person confirms with one press and their wallet signs. Nothing is traded here.
  @Post("trades")
  @HttpCode(200)
  proposeTrade(
    @Asking() { ownerId }: Caller,
    @Param("id") id: string,
    @Body(new ZodPipe(tradeSchema)) trade: z.infer<typeof tradeSchema>
  ) {
    return this.thread.proposeTrade(ownerId, id, trade);
  }

  // Confirms or cancels a step the agent proposed in one of its messages
  @Post("messages/:messageId")
  @HttpCode(200)
  decide(
    @Asking() { ownerId }: Caller,
    @Param("id") id: string,
    @Param("messageId") messageId: string,
    @Body(new ZodPipe(decisionSchema)) body: z.infer<typeof decisionSchema>
  ) {
    return this.thread.decide(ownerId, id, messageId, body.decision);
  }
}
