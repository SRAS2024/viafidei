// A page drawn again while it loads, with no browser: Next's own bundled React and its real
// Flight client take over the server's HTML, and one row of the answer lands in the one tick
// React yields after reaching it. Run by react-hydration-replay-loader.test.ts in a process of
// its own, because it needs production React and no test runner around it.
//
// Usage: node react-hydration-replay.fixture.cjs [--head] [--through-loader]
// Prints TAKEN OVER, or DRAWN AGAIN and what React said.
const Module = require("node:module");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");

process.env.NODE_ENV = "production";

const inHead = process.argv.includes("--head");
const MARK = '<div class="mark"><a href="/">Via Fidei</a></div>';
const html = inHead
  ? `<!doctype html><html><head><title>Via Fidei</title><script type="text/plain" id="late"></script></head><body><main>${MARK}<p>Prayers</p></main></body></html>`
  : `<!doctype html><html><head></head><body><header><div class="tabs"><div class="grid">${MARK}</div><p>Prayers</p></div></header></body></html>`;

const dom = new JSDOM(html);
for (const name of ["window", "document", "navigator", "HTMLElement", "HTMLIFrameElement", "Node"]) {
  Object.defineProperty(globalThis, name, {
    value: name === "window" ? dom.window : dom.window[name],
    configurable: true,
    writable: true,
  });
}

const React = require("next/dist/compiled/react");
const clientPath = require.resolve("next/dist/compiled/react-dom/cjs/react-dom-client.production.js");
let source = fs.readFileSync(clientPath, "utf8");
if (process.argv.includes("--through-loader")) {
  source = require("../../scripts/webpack/react-hydration-replay-loader.js")(source);
}
const client = new Module(clientPath, module);
client.filename = clientPath;
client.paths = Module._nodeModulePaths(path.dirname(clientPath));
client._compile(source, clientPath);
const { hydrateRoot } = client.exports;

// The Flight client only reads webpack's globals for client modules, and this stream has none.
globalThis.__webpack_require__ = () => ({});
globalThis.__webpack_chunk_load__ = () => Promise.resolve();
const { createFromReadableStream } = require("next/dist/compiled/react-server-dom-webpack/client.browser");

const turns = async (count) => {
  for (let i = 0; i < count; i++) await new Promise((resolve) => setImmediate(resolve));
};

const mark = ["$", "div", null, { className: "mark", children: ["$", "a", null, { href: "/", children: "Via Fidei" }] }];
const prayers = ["$", "p", "p", { children: "Prayers" }];
/**
 * An element whose first child is put off into a row of its own ("$L1"); that row, which has
 * come, and points into a third ("$2"); and the third, still on its way.
 */
const [element, child, late] = inHead
  ? [
      ["$", "head", "head", { children: ["$L1"] }],
      ["$", "script", "late", "$2"],
      { type: "text/plain", id: "late" },
    ]
  : [
      ["$", "div", null, { className: "tabs", children: ["$L1", prayers] }],
      ["$", "div", "grid", "$2"],
      { className: "grid", children: mark },
    ];

async function main() {
  const encoder = new TextEncoder();
  let stream;
  const body = new ReadableStream({
    start(controller) {
      stream = controller;
    },
  });
  const send = (id, row) => stream.enqueue(encoder.encode(`${id}:${JSON.stringify(row)}\n`));
  send(0, { element, mark, prayers });
  send(1, child);
  const payload = await createFromReadableStream(body);

  let deliver = () => send(2, late);
  function Reader() {
    // React is about to reach the child whose rows have not all come, which makes it yield
    // for one tick. A microtask runs in that tick, so the row lands exactly in the gap.
    if (deliver) {
      queueMicrotask(deliver);
      deliver = null;
    }
    return payload.element;
  }
  const h = React.createElement;
  const page = inHead
    ? h("html", null, h(Reader), h("body", null, h("main", null, payload.mark, payload.prayers)))
    : h("html", null, h("body", null, h("header", null, h(Reader))));

  const link = document.querySelector("a");
  const said = [];
  React.startTransition(() => {
    hydrateRoot(document, page, { onRecoverableError: (error) => said.push(error.message) });
  });
  await turns(300);
  const kept = document.querySelector("a") === link && said.length === 0;
  if (deliver) throw new Error("the row was never asked for");
  process.stdout.write(kept ? "TAKEN OVER\n" : `DRAWN AGAIN ${said.join(" ").slice(0, 60)}\n`);
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
