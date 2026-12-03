import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import WebSocket from "ws";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";

import { SandwormError } from "./sandworm.client";

type Options = {
  // Sandworm's editing socket, ending in /yjs
  wsUrl: string;
  // The person's access token on Sandworm, so they read only what they may
  token: string;
  documentId: string;
  clock: number;
  timeoutMs?: number;
};

const SYNC_MESSAGE = 0;
const TIMEOUT_MS = 15_000;
const MOST_BYTES = 32 * 1024 * 1024;

// A notebook as it stands this moment, with what every cell has put out, read over the socket Sandworm's own editor uses. Its REST API
// gives a chart's title but not its data. Nothing is ever written: only the one question "what is in it" is sent.
export function readNotebookDoc({
  wsUrl,
  token,
  documentId,
  clock,
  timeoutMs = TIMEOUT_MS,
}: Options) {
  const url = new URL(`${wsUrl}/stocks`);
  url.search = new URLSearchParams({
    documentId,
    clock: String(clock),
    isApp: "false",
  }).toString();

  return new Promise<Y.Doc>((resolve, reject) => {
    const doc = new Y.Doc();
    const socket = new WebSocket(url, {
      headers: { Cookie: `access_token=${token}` },
      maxPayload: MOST_BYTES,
    });
    let hasAsked = false;

    const fail = (why: string) => {
      clearTimeout(timer);
      socket.terminate();
      reject(new SandwormError(why, 502));
    };
    const timer = setTimeout(
      () => fail("Sandworm took too long to send the notebook"),
      timeoutMs
    );

    // Sandworm speaks first, once it is listening: a question sent any sooner can be lost
    const ask = () => {
      if (hasAsked) return;
      hasAsked = true;
      const question = encoding.createEncoder();
      encoding.writeVarUint(question, SYNC_MESSAGE);
      syncProtocol.writeSyncStep1(question, doc);
      socket.send(encoding.toUint8Array(question));
    };

    socket.on("message", (data: Buffer) => {
      ask();
      const message = decoding.createDecoder(new Uint8Array(data));
      if (decoding.readVarUint(message) !== SYNC_MESSAGE) return;
      const step = decoding.readVarUint(message);
      if (step !== syncProtocol.messageYjsSyncStep2) return;

      Y.applyUpdate(doc, decoding.readVarUint8Array(message));
      clearTimeout(timer);
      socket.close();
      resolve(doc);
    });
    socket.on("error", () => fail("Sandworm's notebook could not be opened"));
    // After a resolve this is ignored, as a promise settles once
    socket.on("close", () => fail("Sandworm closed the notebook"));
  });
}
