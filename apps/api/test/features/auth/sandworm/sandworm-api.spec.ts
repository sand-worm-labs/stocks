import type { FastifyReply, FastifyRequest } from "fastify"

import { SandwormApi } from "@/features/auth/sandworm/sandworm-api.service"
import type { SandwormSession } from "@/features/auth/sandworm/sandworm-session.service"

jest.mock("@/config/settings", () => ({ settings: () => ({ sandworm: { apiUrl: process.env.TEST_SANDWORM_API_URL } }) }))

const request = {} as FastifyRequest
const reply = {} as FastifyReply
const sessionWith = (token: string | undefined) => ({ tokenOf: jest.fn().mockResolvedValue(token) }) as unknown as SandwormSession

describe("Sandworm's API as the person asking", () => {
  afterEach(() => delete process.env.TEST_SANDWORM_API_URL)

  it("gives a client once they are signed in on Sandworm", async () => {
    process.env.TEST_SANDWORM_API_URL = "https://api.example.com/api"
    const client = await new SandwormApi(sessionWith("live")).as(request, reply)
    expect(typeof client.request).toBe("function")
    expect(typeof client.graphql).toBe("function")
  })

  it("says to sign in again when they are not, as a 401", async () => {
    process.env.TEST_SANDWORM_API_URL = "https://api.example.com/api"
    await expect(new SandwormApi(sessionWith(undefined)).as(request, reply)).rejects.toMatchObject({ status: 401 })
  })

  it("says so when there is no Sandworm to ask", async () => {
    await expect(new SandwormApi(sessionWith("live")).as(request, reply)).rejects.toMatchObject({ status: 503 })
  })
})
