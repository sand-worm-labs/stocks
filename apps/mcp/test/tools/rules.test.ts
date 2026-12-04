import { describe, expect, it } from "vitest";

import { RULE_TYPE } from "../../src/rules.constants";
import { connect, fakeApi } from "../testing/connect";
import everyRule from "../testing/every-rule.json";

// One rule of every type, as an agent writes it. The API's tests read the same list, so what the tools send is what it takes.
describe("the rules an agent can set", () => {
  it("cover every type there is", () => {
    const types = everyRule.map(({ type }) => type).sort();
    expect(types).toEqual(Object.values(RULE_TYPE).sort());
  });

  it("reach the app whole, with no setting dropped on the way", async () => {
    const api = fakeApi();
    const client = await connect(api);

    for (const rule of everyRule) {
      await client.callTool({
        name: "add_rule",
        arguments: { strategyId: "one", rule },
      });
      // The call is also told to the app's chat, so this need not be the last one
      expect(api.post).toHaveBeenCalledWith("/strategies/one/rules", {
        rule,
      });
    }
  });

  it("say how a condition is written on every tool that takes one", async () => {
    const client = await connect(fakeApi());
    const { tools } = await client.listTools();
    const taking = ["add_rule", "edit_rules", "create_strategy"];

    for (const name of taking) {
      const tool = tools.find(one => one.name === name);
      const shape = JSON.stringify(tool?.inputSchema);
      expect(shape).toContain('{\\"all\\": [');
      expect(shape).toContain("-0.15 is down 15%");
    }
  });
});
