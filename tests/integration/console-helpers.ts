import { randomBytes } from "node:crypto";

import { NextRequest } from "next/server";
import type { ReactNode } from "react";
import { vi } from "vitest";

import { POST as addPerson } from "@/app/api/admin/admins/route";
import { POST as login } from "@/app/api/admin/login/route";
import { POST as setPassword } from "@/app/api/admin/password/set/route";
import { POST as verify } from "@/app/api/auth/admin-2fa/verify/route";
import { prisma } from "@/lib/db/client";
import { renderServer } from "../helpers/render-server";

/**
 * What the suites of the admin console's areas share: signing in as each role the way a
 * person does, with the code read from the email, posting its forms, and opening its pages.
 * A suite mocks `@/lib/email/resend` and hands over the list its mail lands in.
 */

export const ORIGIN = "http://localhost:3000";
export const OWNER = {
  email: "owner@example.com",
  password: randomBytes(18).toString("base64url"),
};
export const ADMIN_PASSWORD = `Quiet harbour ${randomBytes(6).toString("hex")}`;
export type Mail = { to: string; subject: string; textBody: string };

export function stubOwner(): void {
  vi.stubEnv("ADMIN_EMAIL", OWNER.email);
  vi.stubEnv("ADMIN_USERNAME", "owner");
  vi.stubEnv("ADMIN_PASSWORD", OWNER.password);
}

let connection = 1;
/** Every test from a network of its own, so no test uses up another's tries. */
export const nextConnection = () => {
  connection = (connection % 250) + 1;
};

export function post(
  path: string,
  fields: Record<string, string> = {},
  headers: Record<string, string> = {},
): NextRequest {
  return new NextRequest(`${ORIGIN}${path}`, {
    method: "POST",
    headers: {
      origin: ORIGIN,
      host: "localhost:3000",
      "content-type": "application/x-www-form-urlencoded",
      "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.0 Safari/605.1.15",
      "x-forwarded-for": `198.51.100.${connection}`,
      ...headers,
    },
    body: new URLSearchParams(fields).toString(),
  });
}

/** Where an answer sends the browser. */
export function place(response: Response): string {
  const url = new URL(response.headers.get("location") ?? "/none", ORIGIN);
  return url.pathname + url.search;
}

/** Both steps of the sign-in, in the browser whose cookies are current. */
export async function signInToConsole(
  mail: Mail[],
  name: string = OWNER.email,
  password: string = OWNER.password,
): Promise<void> {
  mail.length = 0;
  await login(post("/api/admin/login", { email: name, password }));
  const sent = mail.find((message) => message.subject === "Admin sign-in code");
  const code = /\b(\d{6})\b/.exec(sent!.textBody)![1]!;
  const answer = place(await verify(post("/api/auth/admin-2fa/verify", { code })));
  if (answer !== "/admin?welcome=1") throw new Error(`not signed in: ${answer}`);
}

/** Adds an admin (the Super Admin's browser must be current) and returns their address. */
export async function addAdmin(mail: Mail[], role: "ADMIN" | "SUPPORT"): Promise<string> {
  const email = `marcus-${randomBytes(4).toString("hex")}@example.com`;
  await addPerson(
    post("/api/admin/admins", { firstName: "Marcus", lastName: "Bryan", email, role }),
  );
  const token = /\/admin\/set-password\/([\w-]{43})/.exec(mail.at(-1)!.textBody)![1]!;
  const fields = { token, email, password: ADMIN_PASSWORD, again: ADMIN_PASSWORD };
  await setPassword(post("/api/admin/password/set", fields));
  return email;
}

export async function clearAdmins(): Promise<void> {
  await prisma.adminUser.deleteMany();
  await prisma.rateLimitBucket.deleteMany();
  await prisma.$executeRaw`DELETE FROM "AdminSession"`;
}

/** Opens a page: its HTML, or where it sent the reader ("404" for one that is not there). */
export async function openPage(
  page: () => Promise<ReactNode>,
): Promise<{ html: string; to?: undefined } | { html?: undefined; to: string }> {
  try {
    return { html: await renderServer(await page()) };
  } catch (error) {
    const digest = String((error as { digest?: unknown }).digest ?? "");
    if (digest.startsWith("NEXT_REDIRECT;")) return { to: digest.split(";")[2]! };
    if (/404|NEXT_NOT_FOUND/.test(digest)) return { to: "404" };
    throw error;
  }
}
