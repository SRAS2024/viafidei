/**
 * @vitest-environment jsdom
 */
/**
 * Where a reader is when an answer comes. Focus does not say it alone: Safari gives none to
 * a button that is clicked, and a screen reader's press can leave it where it was. What they
 * last pressed or typed in does.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fireEvent } from "@testing-library/react";

import { stillAt } from "@/app/profile/still-at";

const get = (id: string) => document.getElementById(id)!;

beforeEach(() => {
  document.body.innerHTML = `
    <main id="main">
      <div id="list">
        <article id="card"><button id="archive"><span id="word">Archive</span></button></article>
        <article id="other"><input id="field" /><button id="edit">Edit</button></article>
      </div>
    </main>`;
});
afterEach(() => (document.body.innerHTML = ""));

const atCard = () => stillAt(get("card"));

describe("a reader", () => {
  it("is still at what they pressed, with focus on it or on nothing", () => {
    get("archive").focus();
    fireEvent.click(get("archive"));
    expect(atCard()).toBe(true);
    get("archive").blur();
    expect(atCard()).toBe(true);
    expect(stillAt(get("other"))).toBe(false);
  });

  it("is still there when the press left focus somewhere else", () => {
    get("field").focus();
    fireEvent.click(get("word"));
    expect(get("field")).toHaveFocus();
    expect(atCard()).toBe(true);
  });

  it("is there no more once they type where focus has been all along", () => {
    get("field").focus();
    fireEvent.click(get("archive"));
    fireEvent.input(get("field"), { target: { value: "E" } });
    expect(atCard()).toBe(false);
    expect(stillAt(get("other"))).toBe(true);
  });

  it("is there no more once they have moved to another control, or pressed one", () => {
    fireEvent.click(get("archive"));
    get("edit").focus();
    expect(atCard()).toBe(false);
    fireEvent.click(get("archive"));
    fireEvent.click(get("edit"));
    expect(atCard()).toBe(false);
  });

  it("is nowhere else at something around it, or on the page itself", () => {
    fireEvent.click(get("archive"));
    for (const around of [get("list"), get("main"), document.body, document.documentElement]) {
      fireEvent.click(around);
      expect(atCard()).toBe(true);
    }
  });

  it("is at no place at all when what they were at has gone", () => {
    get("archive").focus();
    fireEvent.click(get("archive"));
    get("card").remove();
    expect(stillAt(null)).toBe(true);
    get("edit").focus();
    expect(stillAt(null)).toBe(false);
  });

  it("is where focus went when the dialog they pressed in closed", () => {
    const dialog = document.body.appendChild(document.createElement("button"));
    dialog.focus();
    fireEvent.click(dialog);
    expect(atCard()).toBe(false);
    dialog.remove();
    get("archive").focus();
    expect(atCard()).toBe(true);
  });
});
