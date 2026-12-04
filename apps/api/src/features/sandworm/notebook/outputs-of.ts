import * as Y from "yjs";

import {
  MOST_BYTES,
  MOST_OUTPUTS,
  MOST_ROWS,
  MOST_TEXT,
} from "./notebook-view.constants";
import type { Output } from "./notebook-view.types";

type Stored = Record<string, unknown>;

const TOO_BIG: Output = { type: "unshown", why: "Too large to show here" };
const FAILED: Output = { type: "failed" };

const isStored = (value: unknown): value is Stored =>
  typeof value === "object" && value !== null;
const listOf = (value: unknown) => (Array.isArray(value) ? value : []);
const textOf = (value: unknown) =>
  typeof value === "string" || value instanceof Y.Text ? String(value) : "";
const clipped = (text: string) => text.slice(0, MOST_TEXT);
const isTooBig = (value: unknown) => JSON.stringify(value).length > MOST_BYTES;

// The words of a rich text cell, a line for each of its paragraphs
function wordsIn(node: unknown): string {
  if (node instanceof Y.XmlText) return node.toString().replace(/<[^>]+>/g, "");
  if (node instanceof Y.XmlElement || node instanceof Y.XmlFragment)
    return node.toArray().map(wordsIn).join("\n");
  return "";
}

// One thing a python cell put out. What it printed to stderr is warnings, which are not for showing.
function ofPython(output: unknown): Output | undefined {
  if (!isStored(output)) return undefined;
  if (output.type === "error") return FAILED;
  if (output.type === "markdown")
    return { type: "markdown", text: clipped(textOf(output.text)) };
  if (output.type === "stdio" && output.name === "stdout")
    return { type: "text", text: clipped(textOf(output.text)) };
  if (output.type === "html")
    return isTooBig(output.html)
      ? TOO_BIG
      : { type: "html", html: textOf(output.html) };
  if (output.type === "image")
    return isTooBig(output.data)
      ? TOO_BIG
      : { type: "image", data: textOf(output.data) };
  if (output.type !== "plotly") return undefined;
  if (isTooBig([output.data, output.layout])) return TOO_BIG;
  return {
    type: "chart",
    data: listOf(output.data),
    layout: isStored(output.layout) ? output.layout : {},
  };
}

function ofQuery(result: unknown): Output[] {
  if (!isStored(result)) return [];
  if (result.type !== "success") return [FAILED];

  const columns = listOf(result.columns).map(column =>
    String(isStored(column) ? column.name : column)
  );
  const rows = listOf(result.rows)
    .slice(0, MOST_ROWS)
    .map(row => columns.map(name => (isStored(row) ? row[name] : undefined)));
  const rowCount = typeof result.count === "number" ? result.count : 0;
  return [{ type: "table", columns, rows, rowCount }];
}

/// How many lines of code a cell that runs has
export function codeLinesOf(block: Y.XmlElement) {
  const attribute = (name: string): unknown => block.getAttribute(name);
  const type = attribute("type");
  if (type !== "PYTHON" && type !== "SQL") return undefined;

  const code = textOf(attribute("source")).trimEnd();
  return code ? code.split("\n").length : undefined;
}

/// The notebook's name, as it is headed on Sandworm
export const titleOf = (doc: Y.Doc) =>
  wordsIn(doc.getXmlFragment("title")).trim();

/// What a cell of a notebook shows: its words for a text cell, and what it last put out for one that runs
export function outputsOf(block: Y.XmlElement): Output[] {
  const attribute = (name: string): unknown => block.getAttribute(name);
  const type = attribute("type");

  if (type === "MARKDOWN")
    return [{ type: "markdown", text: clipped(textOf(attribute("source"))) }];
  if (type === "RICH_TEXT")
    return [{ type: "text", text: clipped(wordsIn(attribute("content"))) }];
  if (type === "SQL") return ofQuery(attribute("result"));
  if (type === "PYTHON" || type === "POWER_TOOLBOX")
    return listOf(attribute("result"))
      .map(ofPython)
      .filter(output => output !== undefined)
      .slice(0, MOST_OUTPUTS);

  return [{ type: "unshown", why: "Open the notebook to see this cell" }];
}
