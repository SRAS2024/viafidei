/**
 * What goes to the server with the member's login. The account layer (src/account/index.ts) is
 * asked before each request whether it may go, and told when the server has done it. It sets
 * itself here, so the client needs nothing of the account's.
 */
import { ApiClient } from "./client";

/** Rejects when it may not go; the answer is called once the server has answered it well. */
type AsMember = (method: string, path: string) => Promise<() => void>;

let asMember: AsMember = () => Promise.resolve(() => undefined);

export function setAsMember(ask: AsMember): void {
  asMember = ask;
}

/** The app's client: every request with the member's login goes past the account layer. */
export class MemberClient extends ApiClient {
  override async get<T>(...args: Parameters<ApiClient["get"]>) {
    const [path, opts] = args;
    const done = opts?.auth ? await asMember("GET", path) : undefined;
    const answer = await super.get<T>(...args);
    done?.();
    return answer;
  }

  override async send<T>(...args: Parameters<ApiClient["send"]>) {
    const [method, path, , opts] = args;
    const done = opts?.auth ? await asMember(method, path) : undefined;
    const answer = await super.send<T>(...args);
    done?.();
    return answer;
  }
}
