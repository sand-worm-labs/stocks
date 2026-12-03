# The agent's questions

How the agent asks for what an idea didn't say. It replaces the fixed list ("I haven't chosen these for you…") with a card, one question at a time, where the agent offers answers and recommends one, and the person mostly just picks. Written 2026-12-03. Steps 1 and 2 are built; 3 and 4 are not. "What is wrong today" below describes the app before this.

## What is wrong today

- The same six questions whatever the idea (`strategies/brief/follow-up.ts`).
- The person has to write one long sentence in a set shape.
- That reply is read by patterns, before the model sees it (`AgentThread.fillFrom`). A reply with a "?" in it is not read at all.
- Without a model, anything not recognised gets fixed help text.
- An idea that isn't about investing still goes through design and becomes a draft.

## The rule it follows

The one in [agent-and-lifecycle](agent-and-lifecycle.md): **the LLM proposes, the engine executes, the person confirms.**

| The LLM decides | Code decides |
|---|---|
| Which questions are worth asking, and in what order | Which things can be asked about, and what an answer changes |
| Their wording, the options, which one it recommends and why | Limits (least, most), and whether an answer is valid |
| What to say back | What is saved, once, and to whose strategy |

A recommendation changes nothing until the person accepts it.

## Decided (2026-12-03)

- The agent may recommend anything **except the budget**. Code drops a recommendation on a budget, whatever the model sends.
- Recommended answers are already selected when the card opens. One review screen shows every choice, and **Apply** is the only thing that saves them.
- A budget above the wallet's balance is warned about and allowed: no money moves while the strategy is a draft.

## Who uses it

| Person | What they type | What they should get |
|---|---|---|
| New to investing | "I want to make money" | A question or two in everyday words first (what is it for, how much can you afford to see fall), then the rest with recommendations |
| Knows roughly | "four stocks, not big tech" | Only what is missing, each with a recommendation |
| Knows exactly | "500 USDC in NVDA and META, −20% stop, 3 years" | No questions: the summary and Confirm |
| Changes their mind | "actually make it 800" | The change, without starting over |
| Off topic | "what's the weather" | A short reply in the agent's own words that leads back. No strategy is made from it, no fixed refusal |
| Mixed | "tech stocks, also my dog is sick" | The investing part is handled; the rest is left alone |
| Uses their own agent (MCP) | | The same questions to read and answer |

## The card

It sits where the message box is, as Claude's does: the question, "2 of 4", back and forward, close, the options, **Something else**, Skip, and the next arrow. Number and arrow keys pick, Enter continues, Esc closes. "Type instead" brings the message box back. At the end, one review of everything chosen, then **Apply**.

One component for the card, one for each kind of input:

| Input | Used for | Shows |
|---|---|---|
| `choice` | goal, horizon, schedule, vague-idea questions | Up to 4 options, one marked **Recommended** with a line of why; one or many; Something else |
| `money` | budget | USDC icon, amount field, quick amounts, least, most, wallet balance, Max |
| `percent` | loss limit, most per stock, stop-loss, take profit | Preset chips, a custom field with %, least and most, what it means in USDC once there is a budget |
| `stocks` | what to invest in | Rows of ticker and company, searchable, many can be picked; only stocks on Base. No logo or price yet |

`money` is built on the existing `AmountField` and `readAmount`, so it behaves like the buy and sell dialogs. The balance is read in the browser when the card is drawn and is never stored, as it goes stale.

## The shape of a question

```ts
type Question = {
  id: string;
  // What an answer changes. A closed list: the model can't invent one.
  field: "budget" | "goal" | "horizon" | "stocks" | "portfolio-stop" | "max-weight"
       | "stop-loss" | "take-profit" | "schedule" | "clarify";
  prompt: string;
  why?: string;
  input:
    | { kind: "choice"; options: Option[]; isMultiple: boolean; allowsOther: boolean }
    | { kind: "money"; currency: "USDC"; min: number; max?: number; suggestions: Suggestion[] }
    | { kind: "percent"; min: number; max: number; suggestions: Suggestion[] }
    | { kind: "stocks"; symbols: string[]; recommended: string[] };
};
```

`clarify` is for vague ideas. Its answer goes back to the model, which may then ask something sharper. At most two such rounds, then it works with what it has.

## How it moves

1. The model calls an `ask_person` tool (in the design run and in the chat).
2. The API checks each question: known field, right input for the field, limits replaced with its own, stocks that exist, at most one recommendation, at most 4 questions. A bad one is dropped.
3. The set is kept on the chat message, in its own column as proposals are (one migration).
4. The person answers: `POST /strategies/:id/agent/messages/:messageId/answers`.
5. The API applies the known fields itself, through the same steps and rule checks as editing rules by hand. Free text and `clarify` go to the model.
6. The same route gets an MCP tool, listed in `parity.ts`.

If the model can't be reached, the API builds the card from what is missing, with plain fixed options and no recommendation. This is the one place wording stays fixed, because there is no model to write it.

## Edge cases

| Case | What happens |
|---|---|
| A rule is set elsewhere (diagram, MCP) while the card is open | That question drops out when the conversation is next read. An answer sent before that is left out, never overwriting the newer value |
| Rules get confirmed meanwhile | The card closes and says they are locked |
| Double click, or two tabs | Applied once; the second sees the result |
| Some answers valid, some not | Nothing is applied, and the review says which is wrong |
| The person types a message instead | The model reads it; what it settles leaves the card |
| A newer card arrives | The older one closes |
| Reload, or another device | The card is still there; unsent picks are lost |
| Skip or close | Stays unset. Confirm stays blocked while budget or stocks are missing, and says which |
| No wallet, or balance can't be read | No balance or Max; the amount can still be typed |
| Zero balance | Says so, with the Test USDC faucet |
| Commas, many decimals, "5k", negative, zero | Read or refused by `readAmount`, with the reason under the field |
| Option points to a stock not on Base | Dropped before it is shown |
| Text in an idea that tries to instruct the model | Read as the person's wishes only; it can't add a field or skip a check |

## Order of building

Each step works on its own and is tested before the next.

1. **Contract and API:** types, checks, storage, answers route, MCP tool, the no-model card.
2. **The card in the web app,** with the four inputs. The fixed list is gone at this point.
3. **The model writes the questions** in design and chat, with recommendations.
4. **Vague and off-topic:** `clarify` rounds, design declining a non-idea, pattern matching removed where a model is available. Checked against a written set of test conversations, one or more for each person above.

## Where it stands

Built: the question types and their checks (`features/agent/questions`), storage (migration `MessageQuestions`), `GET` and `POST /strategies/:id/agent/questions`, the `get_questions` and `answer_questions` tools, and the card (`web/src/components/Agent/questions`).

Not yet:

- Questions and recommendations written by the model (step 3). Today every card has plain fixed wording and nothing recommended.
- Vague and off-topic handling, and removing the pattern reading of typed replies (step 4). A typed reply is still read by patterns first.
- A card for drafts made before this, or made by an outside agent with `create_strategy`: only a strategy designed live gets one.
