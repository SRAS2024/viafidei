"use client";

import { useRef } from "react";

import type { DeskReply } from "./client";

/**
 * The request key a reply and a note send with their POST. The server acts on the first request
 * with a key and answers any later one with what became of the first, so a double press, or a
 * retry after a dropped connection, emails once.
 *
 * One key per press, minted when it is first needed. After the route has answered, the next
 * press is a new request with a new key. It is kept when the route did not answer for itself:
 * nothing came back, the server failed, or something in front of it replied. That request may
 * have been carried out, and the same key is what makes trying again safe.
 */
export interface RequestKey {
  /** The key for this press. */
  current(): string;
  /** Record the answer. */
  settle(reply: DeskReply | null): void;
}

export function useRequestKey(): RequestKey {
  const key = useRef<string | null>(null);
  return {
    current: () => (key.current ??= mintRequestKey()),
    settle(reply) {
      if (!keepsRequestKey(reply)) key.current = null;
    },
  };
}

export function keepsRequestKey(reply: DeskReply | null): boolean {
  return reply === null || reply.data === null || reply.status >= 500;
}

/** A random uuid. `randomUUID` needs a secure context; `getRandomValues` does not. */
export function mintRequestKey(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}
