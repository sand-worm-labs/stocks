import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import { type AddressInfo, WebSocketServer } from "ws";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";

import { readNotebookDoc } from "@/infrastructure/sandworm/notebook-doc";

// Sandworm's editing socket, stood in for: it speaks first, then answers the question of what the notebook holds
async function sandwormSocket(held: Y.Doc, refuses = false) {
  const server = new WebSocketServer({ port: 0 });
  const asked: { url?: string; cookie?: string } = {};

  server.on("connection", (socket, request) => {
    asked.url = request.url;
    asked.cookie = request.headers.cookie;
    if (refuses) return socket.close(1008, "Invalid request");

    const send = (write: (encoder: encoding.Encoder) => void) => {
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, 0);
      write(encoder);
      socket.send(encoding.toUint8Array(encoder));
    };
    socket.on("message", (data: Buffer) => {
      const message = decoding.createDecoder(new Uint8Array(data));
      decoding.readVarUint(message);
      send(encoder =>
        syncProtocol.readSyncMessage(message, encoder, held, null)
      );
    });
    send(encoder => syncProtocol.writeSyncStep1(encoder, held));
  });

  await new Promise(listening => server.once("listening", listening));
  const { port } = server.address() as AddressInfo;
  return {
    wsUrl: `ws://localhost:${port}/yjs`,
    asked,
    close: () => server.close(),
  };
}

const ref = { token: "theirs", documentId: "d1", clock: 3 };

describe("reading a notebook over Sandworm's socket", () => {
  it("brings back what the notebook holds, asking as the person", async () => {
    const held = new Y.Doc();
    held.getMap("blocks").set("a", "a cell");
    const socket = await sandwormSocket(held);

    const doc = await readNotebookDoc({ ...ref, wsUrl: socket.wsUrl });
    socket.close();

    expect(doc.getMap("blocks").get("a")).toBe("a cell");
    expect(socket.asked.cookie).toBe("access_token=theirs");
    expect(socket.asked.url).toContain("documentId=d1&clock=3");
    expect(socket.asked.url).not.toContain("theirs");
  });

  it("says so when Sandworm closes on it", async () => {
    const socket = await sandwormSocket(new Y.Doc(), true);

    const reading = readNotebookDoc({ ...ref, wsUrl: socket.wsUrl });

    await expect(reading).rejects.toThrow("Sandworm closed the notebook");
    socket.close();
  });
});
