import { DataSource } from "typeorm";

import { refreshSandwormLogin } from "@/features/auth/sandworm/sandworm-login";
import { SandwormLoginRow } from "@/features/auth/sandworm/sandworm-login.entity";
import { SandwormSession } from "@/features/auth/sandworm/sandworm-session.service";
import { dataSourceOptions } from "@/infrastructure/database/data-source";
import { stubEnv, unstubAllEnvs } from "../../../support/env";
import { ownDatabase } from "../../../support/own-database";

jest.mock("@/features/auth/sandworm/sandworm-login", () => ({
  refreshSandwormLogin: jest.fn(),
}));

const ME = "11111111-1111-4111-8111-111111111111";
const inAnHour = () => Date.now() + 60 * 60 * 1000;

// Runs against a real Postgres, as the renewal depends on the database holding the row while it is renewed. Set TEST_DATABASE_URL to run it.
const url = process.env.TEST_DATABASE_URL;
(url ? describe : describe.skip)(
  "the person's login on Sandworm, kept here",
  () => {
    let dataSource: DataSource;
    let session: SandwormSession;

    beforeAll(async () => {
      stubEnv("AUTH_SECRET", "a-secret-that-is-at-least-thirty-two-characters");
      dataSource = await new DataSource({
        ...dataSourceOptions,
        url: await ownDatabase(url!, "stocks_sandwormsession_test"),
      }).initialize();
      session = new SandwormSession(dataSource);
    });
    afterAll(async () => {
      await dataSource.destroy();
      unstubAllEnvs();
    });
    beforeEach(async () => {
      await dataSource.getRepository(SandwormLoginRow).clear();
      jest.mocked(refreshSandwormLogin).mockReset();
    });

    it("is given while it works, and is not in the database as it is", async () => {
      await session.keep(ME, {
        access: { value: "live-token", expiresAt: inAnHour() },
      });

      expect(await session.tokenOf(ME)).toBe("live-token");
      expect(
        JSON.stringify(await dataSource.getRepository(SandwormLoginRow).find())
      ).not.toContain("live-token");
      expect(refreshSandwormLogin).not.toHaveBeenCalled();
    });

    it("is nothing for a person who has never connected Sandworm", async () => {
      expect(await session.tokenOf(ME)).toBeUndefined();
    });

    it("is made again from the refresh token when it has run out, and the new pair is kept", async () => {
      await session.keep(ME, {
        access: { value: "old", expiresAt: 1 },
        refresh: { value: "r1" },
      });
      jest.mocked(refreshSandwormLogin).mockResolvedValue({
        access: { value: "new", expiresAt: inAnHour() },
        refresh: { value: "r2" },
      });

      expect(await session.tokenOf(ME)).toBe("new");
      expect(refreshSandwormLogin).toHaveBeenCalledWith("r1");
      jest.mocked(refreshSandwormLogin).mockClear();
      expect(await session.tokenOf(ME)).toBe("new");
      expect(refreshSandwormLogin).not.toHaveBeenCalled();
    });

    it("is renewed once when several things ask at the same time, as Sandworm only takes each refresh token once", async () => {
      await session.keep(ME, {
        access: { value: "old", expiresAt: 1 },
        refresh: { value: "r1" },
      });
      jest.mocked(refreshSandwormLogin).mockImplementation(async () => {
        await new Promise(done => setTimeout(done, 50));
        return {
          access: { value: "new", expiresAt: inAnHour() },
          refresh: { value: "r2" },
        };
      });

      const answers = await Promise.all([
        session.tokenOf(ME),
        session.tokenOf(ME),
        session.tokenOf(ME),
      ]);

      expect(answers).toEqual(["new", "new", "new"]);
      expect(refreshSandwormLogin).toHaveBeenCalledTimes(1);
    });

    it("is nothing when Sandworm won't renew it, and is nothing once forgotten", async () => {
      await session.keep(ME, {
        access: { value: "old", expiresAt: 1 },
        refresh: { value: "r1" },
      });
      jest.mocked(refreshSandwormLogin).mockResolvedValue(undefined);
      expect(await session.tokenOf(ME)).toBeUndefined();

      await session.keep(ME, {
        access: { value: "live", expiresAt: inAnHour() },
      });
      await session.forget(ME);
      expect(await session.tokenOf(ME)).toBeUndefined();
    });

    it("keeps one person's login apart from another's", async () => {
      await session.keep(ME, {
        access: { value: "mine", expiresAt: inAnHour() },
      });
      expect(
        await session.tokenOf("22222222-2222-4222-8222-222222222222")
      ).toBeUndefined();
    });
  }
);
