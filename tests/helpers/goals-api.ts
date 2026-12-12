/** The goals, milestones and journal endpoints of /api/v1/me, asked as the apps ask them. */
import { NextRequest } from "next/server";

import { POST as archive } from "@/app/api/v1/me/goals/[id]/archive/route";
import {
  DELETE as stepDelete,
  PATCH as stepPatch,
} from "@/app/api/v1/me/goals/[id]/checklist/[itemId]/route";
import { POST as stepPost } from "@/app/api/v1/me/goals/[id]/checklist/route";
import { POST as complete } from "@/app/api/v1/me/goals/[id]/complete/route";
import { POST as restore } from "@/app/api/v1/me/goals/[id]/restore/route";
import {
  DELETE as goalDelete,
  GET as goalGet,
  PATCH as goalPatch,
} from "@/app/api/v1/me/goals/[id]/route";
import { GET as goalsList, POST as goalPost } from "@/app/api/v1/me/goals/route";
import {
  DELETE as journalDelete,
  GET as journalGet,
  PATCH as journalPatch,
} from "@/app/api/v1/me/journal/[id]/route";
import { GET as journalList, POST as journalPost } from "@/app/api/v1/me/journal/route";
import { DELETE as milestoneDelete } from "@/app/api/v1/me/milestones/[id]/route";
import { GET as milestonesList, POST as milestonePost } from "@/app/api/v1/me/milestones/route";

type Params = { params: Promise<{ id: string; itemId: string }> };

/** By method and path, with a * for each id. */
const ROUTES: Record<string, (req: NextRequest, params: Params) => Promise<Response>> = {
  "GET goals": goalsList,
  "POST goals": goalPost,
  "GET goals *": goalGet,
  "PATCH goals *": goalPatch,
  "DELETE goals *": goalDelete,
  "POST goals * complete": complete,
  "POST goals * archive": archive,
  "POST goals * restore": restore,
  "POST goals * checklist": stepPost,
  "PATCH goals * checklist *": stepPatch,
  "DELETE goals * checklist *": stepDelete,
  "GET milestones": milestonesList,
  "POST milestones": milestonePost,
  "DELETE milestones *": milestoneDelete,
  "GET journal": journalList,
  "POST journal": journalPost,
  "GET journal *": journalGet,
  "PATCH journal *": journalPatch,
  "DELETE journal *": journalDelete,
};

export type Ask = {
  /** The bearer token; none at all when null. */
  token: string | null;
  /** Sent as JSON, or as it is when it is text already. */
  body?: unknown;
  headers?: Record<string, string>;
};

export type Answer = { status: number; body: any; headers: Headers };

export async function ask(method: string, path: string, init: Ask): Promise<Answer> {
  const headers: Record<string, string> = { "x-client": "viafidei-ios/14", ...init.headers };
  if (init.token) headers.authorization = `Bearer ${init.token}`;
  const body = typeof init.body === "string" ? init.body : JSON.stringify(init.body);
  if (body !== undefined) headers["content-type"] ??= "application/json";
  const req = new NextRequest(
    new Request(`http://localhost/api/v1/me/${path}`, { method, headers, body }),
  );
  const [kind, id, part, itemId] = path.split("?")[0]!.split("/").map(decodeURIComponent);
  const name = [method, kind, id && "*", part, itemId && "*"].filter(Boolean).join(" ");
  const res = await ROUTES[name]!(req, {
    params: Promise.resolve({ id: id ?? "", itemId: itemId ?? "" }),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, headers: res.headers };
}
