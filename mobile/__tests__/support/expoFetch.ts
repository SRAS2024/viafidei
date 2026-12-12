/**
 * The part of Expo's fetch that iOS and Android have of their own (NativeResponse.swift,
 * NativeResponse.kt), as far as an answer needs it: which state each thing that happens on the
 * line leads to, and what Expo's JavaScript hears of it. A test plays the line (`native.last`).
 */
type State = "started" | "received" | "streaming" | "completed" | "error";
type Listener = (...args: unknown[]) => void;

export type Line = {
  /** The first lines of the answer are in. */
  arrived: (status: number, headers: [string, string][]) => void;
  piece: (text: string) => void;
  done: () => void;
  /** The connection is lost. */
  breaks: () => void;
};

export const native: { system: "ios" | "android"; last: Line | null } = {
  system: "ios",
  last: null,
};

const bytes = (text: string) => new Uint8Array(Buffer.from(text, "utf8"));

class NativeResponse {
  private state: State = "started";
  private kept = Buffer.alloc(0);
  private listeners = new Map<string, Set<Listener>>();
  begun: () => void = () => undefined;
  failed: (e: Error) => void = () => undefined;
  private first = { status: -1, headers: [] as [string, string][] };

  constructor() {
    native.last = {
      arrived: (status, headers) => {
        this.first = { status, headers };
        this.state = "received";
        this.begun();
      },
      piece: (text) => {
        if (this.state === "received") this.kept = Buffer.concat([this.kept, bytes(text)]);
        else if (this.state === "streaming") this.emit("didReceiveResponseData", bytes(text));
      },
      done: () => this.end("completed"),
      breaks: () => this.end("error"),
    };
  }

  // Getters, as the native class has them: Expo's own class reads them through `super`.
  get status() {
    return this.first.status;
  }
  get _rawHeaders() {
    return this.first.headers;
  }
  get statusText() {
    return "";
  }
  get url() {
    return "";
  }
  get redirected() {
    return false;
  }

  private end(state: "completed" | "error") {
    if (this.state === "started") this.failed(new Error("no connection"));
    if (this.state === "streaming") {
      if (state === "error") this.emit("didFailWithError", "connection lost");
      else this.emit("didComplete");
    }
    // Android goes on to "completed" after an error, with what it has.
    this.state = native.system === "android" ? "completed" : state;
    this.emit("readyForJSFinalization");
  }

  addListener(event: string, listener: Listener) {
    this.listeners.set(event, (this.listeners.get(event) ?? new Set()).add(listener));
  }
  removeListener(event: string, listener: Listener) {
    this.listeners.get(event)?.delete(listener);
  }
  removeAllListeners(event: string) {
    this.listeners.delete(event);
  }
  private emit(event: string, ...args: unknown[]) {
    this.listeners.get(event)?.forEach((listener) => listener(...args));
  }

  async startStreaming(): Promise<Uint8Array | null> {
    const kept = new Uint8Array(this.kept);
    if (this.state === "completed") return kept;
    if (this.state !== "received") return null;
    this.state = "streaming";
    this.emit("didReceiveResponseData", kept);
    return null;
  }
  cancelStreaming() {}
  cancel() {
    this.state = "error";
  }
}

class NativeRequest {
  constructor(private readonly response: NativeResponse) {}
  start() {
    return new Promise<void>((resolve, reject) => {
      this.response.begun = resolve;
      this.response.failed = reject;
    });
  }
  cancel() {
    this.response.cancel();
  }
}

export const ExpoFetchModule = { NativeRequest, NativeResponse };
