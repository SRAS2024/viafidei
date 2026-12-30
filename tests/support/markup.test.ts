import assert from "node:assert/strict";
import { describe, it } from "vitest";

import {
  MAX_MARKUP_LENGTH,
  cleanText,
  isBlankMarkup,
  markupToText,
  parseMarkup,
  plainTextBlocks,
  renderMarkupHtml,
  safeHref,
  type MarkupBlock,
  type MarkupInline,
} from "@/lib/support/markup";

/**
 * The Support desk's restricted markup (`lib/support/markup.ts`): what the
 * reply and note composer writes, parsed into a tree and never into HTML a
 * browser parses. These hold its two promises: everything typed comes back
 * as text — no tag, attribute, script or unsafe link survives any input —
 * and the parse is fast whatever the input.
 */

const STYLE = { paragraph: "p", list: "l", listItem: "i", link: "a" };

function html(source: string): string {
  return renderMarkupHtml(parseMarkup(source), STYLE);
}

/** Every link in a tree. */
function links(blocks: readonly MarkupBlock[]): string[] {
  const out: string[] = [];
  const walk = (nodes: readonly MarkupInline[]) => {
    for (const node of nodes) {
      if (node.type === "link") out.push(node.href);
      if (node.type === "bold" || node.type === "italic" || node.type === "link")
        walk(node.children);
    }
  };
  for (const block of blocks) {
    if (block.type === "paragraph") walk(block.children);
    else for (const item of block.items) walk(item);
  }
  return out;
}

describe("the restricted markup", () => {
  it("reads bold, italic, links, lists and paragraphs", () => {
    const blocks = parseMarkup(
      "Hello **Sam**, this is *important* and _also this_.\n\nSee [our help page](https://helpbyaverentium.com/help).\n\n- one\n- two\n\n1. first\n2. second",
    );
    assert.equal(blocks.length, 4);
    assert.deepEqual(blocks[0], {
      type: "paragraph",
      children: [
        { type: "text", text: "Hello " },
        { type: "bold", children: [{ type: "text", text: "Sam" }] },
        { type: "text", text: ", this is " },
        { type: "italic", children: [{ type: "text", text: "important" }] },
        { type: "text", text: " and " },
        { type: "italic", children: [{ type: "text", text: "also this" }] },
        { type: "text", text: "." },
      ],
    });
    assert.deepEqual(links(blocks), ["https://helpbyaverentium.com/help"]);
    assert.deepEqual(blocks[2], {
      type: "list",
      ordered: false,
      items: [[{ type: "text", text: "one" }], [{ type: "text", text: "two" }]],
    });
    assert.equal(blocks[3]?.type === "list" && blocks[3].ordered, true);
    assert.equal(
      markupToText(blocks),
      "Hello Sam, this is important and also this.\n\nSee our help page (https://helpbyaverentium.com/help).\n\n• one\n• two\n\n1. first\n2. second",
    );
  });

  it("keeps a single line break, and leaves snake_case and a lone asterisk alone", () => {
    const blocks = parseMarkup("line one\nline two with snake_case_name and 2 * 3 = 6");
    assert.deepEqual(blocks, [
      {
        type: "paragraph",
        children: [
          { type: "text", text: "line one" },
          { type: "break" },
          { type: "text", text: "line two with snake_case_name and 2 * 3 = 6" },
        ],
      },
    ]);
  });

  it("honours backslash escapes", () => {
    assert.equal(
      markupToText(parseMarkup("\\*not italic\\* and \\[not a link\\](https://x.example)")),
      "*not italic* and [not a link](https://x.example)",
    );
  });

  it("keeps https and mailto links only, and shows anything else as the text that was typed", () => {
    assert.equal(safeHref("https://example.com/a?b=c#d"), "https://example.com/a?b=c#d");
    assert.equal(safeHref("mailto:sam@example.com"), "mailto:sam@example.com");
    for (const bad of [
      "javascript:alert(1)",
      "JavaScript:alert(1)",
      " javascript:alert(1)",
      "java\nscript:alert(1)",
      "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
      "vbscript:msgbox(1)",
      "http://example.com",
      "//evil.example",
      "/admin/support",
      "https://user:pass@example.com",
      "https://exa mple.com",
      'https://example.com/"onmouseover="alert(1)',
      "mailto:a@example.com?bcc=b@example.com",
      "mailto:not-an-address",
      `https://example.com/${"a".repeat(2100)}`,
    ]) {
      assert.equal(safeHref(bad), null, bad);
      const blocks = parseMarkup(`[click](${bad})`);
      assert.deepEqual(links(blocks), [], bad);
    }
  });

  it("never lets an XSS vector through to the HTML: every character of text is escaped", () => {
    const vectors = [
      "<script>alert(1)</script>",
      "<img src=x onerror=alert(1)>",
      '"><svg/onload=alert(1)>',
      '**<b onclick="x()">bold</b>**',
      "[<img src=x onerror=alert(1)>](https://example.com)",
      '[x](https://example.com/"><script>alert(1)</script>)',
      "[x](https://example.com/'onerror='alert(1))",
      '<a href="javascript:alert(1)">x</a>',
      '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
      "&lt;script&gt; &#x3C;script&#x3E;",
      "- <style>body{display:none}</style>",
      '1. <form action="/api/admin/admins"><button>go</button></form>',
    ];
    for (const vector of vectors) {
      const out = html(vector);
      // The only tags are the ones the renderer writes, with only the attributes it writes.
      for (const tag of out.match(/<[^>]*>/g) ?? []) {
        assert.match(
          tag,
          /^<\/?(p|br|strong|em|ul|ol|li|a)( (style|href)="[^"<>]*")*>$/,
          `${vector}: ${tag}`,
        );
        assert.doesNotMatch(tag, /\son[a-z]+=/i, `${vector}: ${tag}`);
      }
      // Every href is one safeHref accepted.
      for (const href of out.match(/href="([^"]*)"/g) ?? [])
        assert.match(href, /^href="(https:\/\/|mailto:)/, vector);
      // What a person typed is all still there, as text.
      assert.doesNotMatch(out.replace(/<[^>]*>/g, ""), /[<>]/, vector);
    }
    assert.equal(
      html('<b>hi</b> & "you"'),
      '<p style="p">&lt;b&gt;hi&lt;/b&gt; &amp; &quot;you&quot;</p>',
    );
  });

  it("escapes the link it keeps, and the styles it is given", () => {
    const out = renderMarkupHtml(parseMarkup("[a & b](https://example.com/?q=x&r=1)"), {
      ...STYLE,
      link: 'color:"red"',
    });
    assert.match(out, /href="https:\/\/example\.com\/\?q=x&amp;r=1"/);
    assert.match(out, /style="color:&quot;red&quot;">a &amp; b<\/a>/);
    // A quote in an address is not taken at all, so it can never close the attribute.
    assert.equal(safeHref("https://example.com/?q='x'"), null);
  });

  it("nests bold and italic at most three deep, and a link never inside a link", () => {
    const depth = (nodes: readonly MarkupInline[]): number =>
      Math.max(
        0,
        ...nodes.map((node) =>
          node.type === "bold" || node.type === "italic"
            ? 1 + depth(node.children)
            : node.type === "link"
              ? depth(node.children)
              : 0,
        ),
      );
    const deep = parseMarkup("**1 _2 *3 **4 _5 *6* 5_ 4** 3* 2_ 1**");
    for (const block of deep)
      if (block.type === "paragraph")
        assert.ok(depth(block.children) <= 3, `depth ${depth(block.children)}`);
    assert.equal(markupToText(parseMarkup("**a _b_ c**")), "a b c");
    const nested = parseMarkup("[outer [inner](https://b.example)](https://a.example)");
    assert.ok(links(nested).length <= 1);
    const inLink = parseMarkup("[**bold** text](https://a.example)");
    assert.deepEqual(links(inLink), ["https://a.example/"]);
  });

  it("removes control characters and direction overrides before anything else", () => {
    assert.equal(cleanText("a\u0000b\u0007c‮d⁦e\r\nf\rg"), "abcde\nf\ng");
    assert.equal(markupToText(parseMarkup("evil‮txt.exe")), "eviltxt.exe");
  });

  it("caps the source and parses pathological input fast", () => {
    const cases = [
      "*".repeat(MAX_MARKUP_LENGTH * 2),
      "**a".repeat(10_000),
      "_a".repeat(15_000),
      "[x](".repeat(8_000),
      "[".repeat(30_000),
      "[a](https://x.example/".repeat(1_500),
      `${"\\".repeat(20_001)}*`,
      "- ".repeat(10_000),
      "\n".repeat(30_000),
    ];
    for (const source of cases) {
      const started = performance.now();
      const blocks = parseMarkup(source);
      const elapsed = performance.now() - started;
      assert.ok(elapsed < 500, `${source.slice(0, 12)}… took ${elapsed.toFixed(0)} ms`);
      assert.ok(markupToText(blocks).length <= MAX_MARKUP_LENGTH);
    }
  });

  it("says when there is nothing to send", () => {
    assert.equal(isBlankMarkup(""), true);
    assert.equal(isBlankMarkup("   \n\n  "), true);
    assert.equal(isBlankMarkup("****"), false, "four asterisks are text");
    assert.equal(isBlankMarkup("ok"), false);
  });

  it("reads a customer’s message as plain paragraphs, with no markup at all", () => {
    const blocks = plainTextBlocks(
      "Hi **there** [x](https://e.example)\nsecond line\n\n\nnew paragraph",
    );
    assert.deepEqual(blocks, [
      {
        type: "paragraph",
        children: [
          { type: "text", text: "Hi **there** [x](https://e.example)" },
          { type: "break" },
          { type: "text", text: "second line" },
        ],
      },
      { type: "paragraph", children: [{ type: "text", text: "new paragraph" }] },
    ]);
  });
});
