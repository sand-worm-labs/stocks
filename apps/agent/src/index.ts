import { createServer } from "node:http";

import { readConfig } from "./config";
import { createHandler } from "./http";
import { logger, setLogLevel } from "./log";

const config = readConfig();
setLogLevel(config.logLevel);

const log = logger("server");
createServer(createHandler(config)).listen(config.port, () => {
  log.info("Stocks agent is listening", {
    port: config.port,
    mcpUrl: config.mcpUrl,
    apiUrl: config.apiUrl,
    sandwormApiUrl: config.sandwormApiUrl,
    logLevel: config.logLevel,
  });
});
