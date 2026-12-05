import { DataSource } from "typeorm";

import { ModelKeys } from "@/features/credits/model-keys.service";
import { ModelKeyRow } from "@/features/credits/entities/model-key.entity";
import { AgentAppError } from "@/infrastructure/agent-app/agent-app";

const OWNER = "00000000-0000-4000-8000-000000000001";

// The one table, held in memory. An insert that finds a row for the person already leaves it, as the database does.
function memoryKeys() {
  const rows = new Map<string, Partial<ModelKeyRow>>();
  const repository = {
    findOneBy: async ({ userId }: { userId: string }) => rows.get(userId),
    findOneByOrFail: async ({ userId }: { userId: string }) => rows.get(userId),
    createQueryBuilder: () => {
      let given: Partial<ModelKeyRow>;
      const builder = {
        insert: () => builder,
        values: (row: Partial<ModelKeyRow>) => ((given = row), builder),
        orIgnore: () => builder,
        execute: async () => {
          if (!rows.has(given.userId!)) rows.set(given.userId!, given);
        },
      };
      return builder;
    },
  };
  // Only the repository is used
  const dataSource = {
    getRepository: () => repository,
  } as unknown as DataSource;
  return { rows, keys: new ModelKeys(dataSource) };
}

// OpenRouter, answering each new key with a number of its own
function openRouter() {
  let made = 0;
  return jest.spyOn(global, "fetch").mockImplementation(async (_url, init) => {
    if (init?.method === "DELETE") return new Response("{}");
    made += 1;
    const body = { key: `sk-${made}`, data: { hash: `hash-${made}` } };
    return new Response(JSON.stringify(body), { status: 201 });
  });
}

describe("a person's AI key", () => {
  beforeEach(() => {
    process.env.AUTH_SECRET = "a".repeat(32);
    process.env.OPENROUTER_MANAGEMENT_KEY = "management";
  });
  afterEach(() => {
    delete process.env.OPENROUTER_MANAGEMENT_KEY;
    jest.restoreAllMocks();
  });

  it("is made once, with the free credit, and kept sealed", async () => {
    const send = openRouter();
    const { rows, keys } = memoryKeys();

    expect(await keys.keyFor(OWNER)).toBe("sk-1");
    expect(await keys.keyFor(OWNER)).toBe("sk-1");

    expect(send).toHaveBeenCalledTimes(1);
    const sent = JSON.parse(String(send.mock.calls[0]![1]?.body));
    expect(sent).toEqual({ name: `sandworm-stocks-user-${OWNER}`, limit: 0.5 });
    expect(rows.get(OWNER)?.sealed).not.toContain("sk-1");
  });

  it("is one key when two are asked for at once, and the spare is removed", async () => {
    const send = openRouter();
    const { keys } = memoryKeys();

    const both = await Promise.all([keys.keyFor(OWNER), keys.keyFor(OWNER)]);

    expect(both[0]).toBe(both[1]);
    const removed = send.mock.calls.filter(
      ([, init]) => init?.method === "DELETE"
    );
    expect(removed).toHaveLength(1);
  });

  it("is not made when keys aren't set up", async () => {
    delete process.env.OPENROUTER_MANAGEMENT_KEY;
    const send = openRouter();

    expect(await memoryKeys().keys.keyFor(OWNER)).toBeUndefined();
    expect(send).not.toHaveBeenCalled();
  });

  it("is an error, and not a shared key, when OpenRouter refuses", async () => {
    jest
      .spyOn(global, "fetch")
      .mockResolvedValue(new Response("{}", { status: 401 }));

    await expect(memoryKeys().keys.keyFor(OWNER)).rejects.toBeInstanceOf(
      AgentAppError
    );
  });
});
