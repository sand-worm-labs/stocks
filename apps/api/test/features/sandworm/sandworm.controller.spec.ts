import type { NotebookPublisher } from "@/features/sandworm/notebook/notebook-publisher.service";
import type { NotebookViewService } from "@/features/sandworm/notebook/notebook-view.service";
import type { FastifyReply, FastifyRequest } from "fastify";

import type { SandwormApi } from "@/features/auth/sandworm/sandworm-api.service";
import { SandwormController } from "@/features/sandworm/sandworm.controller";
import { SandwormError } from "@/infrastructure/sandworm/sandworm.client";

const forward = jest.fn();
const as = jest.fn();
// The notebook view is a service of its own, with its own tests
const controller = new SandwormController(
  { as } as unknown as SandwormApi,
  {} as NotebookViewService,
  {} as NotebookPublisher
);

const ME = { ownerId: "user-1", isAgent: false, isAppAgent: false };
const asked = (method: string, url: string) =>
  ({ method, url }) as FastifyRequest;
const answerWith = () => {
  const status = jest.fn();
  return { reply: { status } as unknown as FastifyReply, status };
};

beforeEach(() => {
  forward.mockReset().mockResolvedValue({ status: 200, body: { ok: true } });
  as.mockReset().mockResolvedValue({ forward });
});

describe("the calls passed on to Sandworm", () => {
  it("passes a REST call on as it is, query and all, and answers what Sandworm answered", async () => {
    forward.mockResolvedValue({ status: 200, body: [{ id: "ws" }] });
    const { reply, status } = answerWith();

    const body = await controller.call(
      ME,
      undefined,
      asked("GET", "/sandworm/api/workspaces/ws-1/documents?limit=5"),
      reply
    );

    expect(body).toEqual([{ id: "ws" }]);
    expect(status).toHaveBeenCalledWith(200);
    expect(forward).toHaveBeenCalledWith(
      "GET",
      "/workspaces/ws-1/documents?limit=5",
      undefined
    );
    expect(as).toHaveBeenCalledWith("user-1");
  });

  it("sends a body with a call that has one, and says Sandworm's refusal as it was said", async () => {
    forward.mockResolvedValue({ status: 403, body: { message: "Not yours" } });
    const { reply, status } = answerWith();

    const body = await controller.call(
      ME,
      { title: "T" },
      asked("PUT", "/sandworm/api/workspaces/ws/title"),
      reply
    );

    expect(body).toEqual({ message: "Not yours" });
    expect(status).toHaveBeenCalledWith(403);
    expect(forward).toHaveBeenCalledWith("PUT", "/workspaces/ws/title", {
      title: "T",
    });
  });

  it("sends no body with a GET or a DELETE, whatever it was given", async () => {
    const { reply } = answerWith();
    await controller.call(
      ME,
      { stray: true },
      asked("DELETE", "/sandworm/api/workspaces/ws/files/f"),
      reply
    );
    expect(forward).toHaveBeenCalledWith(
      "DELETE",
      "/workspaces/ws/files/f",
      undefined
    );
  });

  it("passes GraphQL on to /graphql, its errors inside a 200 as GraphQL says them", async () => {
    forward.mockResolvedValue({
      status: 200,
      body: { errors: [{ message: "No access" }] },
    });
    const { reply } = answerWith();
    const query = { query: "query { me { id } }", variables: { a: 1 } };

    expect(await controller.forwardGraphql(ME, query, reply)).toEqual({
      errors: [{ message: "No access" }],
    });
    expect(forward).toHaveBeenCalledWith("POST", "/graphql", query);
  });

  it("refuses a path that leads out of Sandworm's API before asking Sandworm", async () => {
    const { reply } = answerWith();
    await expect(
      controller.call(
        ME,
        undefined,
        asked("GET", "/sandworm/api/..%2Fhealth"),
        reply
      )
    ).rejects.toMatchObject({ status: 400 });
    expect(as).not.toHaveBeenCalled();
  });

  it("lets a person who Sandworm has signed out be told so", async () => {
    as.mockRejectedValue(
      new SandwormError(
        "Sandworm has signed you out. Connect Sandworm again",
        401
      )
    );
    const { reply } = answerWith();
    await expect(
      controller.call(
        ME,
        undefined,
        asked("GET", "/sandworm/api/workspaces"),
        reply
      )
    ).rejects.toMatchObject({ status: 401 });
  });
});
