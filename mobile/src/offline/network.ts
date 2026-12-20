/**
 * Whether this phone can reach the internet, for the whole app (1.5): the one line that says it
 * is offline (OfflineLine), what is kept for offline reading (keep.ts), and the account changes
 * that need the internet (src/account). A change has to last OFFLINE_AFTER_MS before the app
 * takes it: a moment without a network (a lift, a tunnel, a change of Wi-Fi) says nothing, and
 * nobody is told of it.
 */
import * as Network from "expo-network";
import { create } from "zustand";

/** How long the network has to be gone (or back) before the app says so. */
export const OFFLINE_AFTER_MS = 2000;

type NetworkLike = {
  type?: unknown;
  isConnected?: boolean | null;
  isInternetReachable?: boolean | null;
};

/**
 * Pure and tested: a network state that may reach the internet (unknown counts as yes). The app's
 * one rule for it: src/parish/online.ts gives it to the 1.4 code as isOnline.
 */
export function reachable(state: NetworkLike): boolean {
  return state.isConnected !== false && state.isInternetReachable !== false;
}

/** Pure and tested: a network that costs nothing to use much of (Wi-Fi, a cable). */
export function unmetered(state: NetworkLike): boolean {
  const type = String(state.type ?? "");
  return reachable(state) && (type === "WIFI" || type === "ETHERNET");
}

/** The network now, asked once; one that cannot be asked counts as reachable and metered. */
export async function networkNow(): Promise<{ online: boolean; unmetered: boolean }> {
  try {
    const state = await Network.getNetworkStateAsync();
    return { online: reachable(state), unmetered: unmetered(state) };
  } catch {
    return { online: true, unmetered: false };
  }
}

type ConnectionState = {
  /** The phone has been without the internet for OFFLINE_AFTER_MS (and is still). */
  offline: boolean;
  /**
   * It has been so since the app opened: nothing was lost while it was used. (1.5 review: the
   * line is said then too, once the first page has been named: OfflineVoice.)
   */
  sinceLaunch: boolean;
};

export const useConnection = create<ConnectionState>()(() => ({
  offline: false,
  sinceLaunch: false,
}));

/**
 * Round 4: the network as it said last, at once, before it has lasted OFFLINE_AFTER_MS: a question
 * that got no answer just as the network went is the phone's, not the website's (offlineNow).
 */
const useHeardOffline = create<{ heardOffline: boolean }>()(() => ({ heardOffline: false }));

/**
 * Whether the phone is offline now, for the words of a question that got no answer (round 4): taken
 * so (useConnection's `offline`), or the network has just said that it is gone. Otherwise no answer
 * came while it is online: Via Fidei is not answering, and nothing says "You're offline". Asked as
 * the words are chosen; useOfflineNow draws them again when it changes.
 */
export function offlineNow(): boolean {
  return useConnection.getState().offline || useHeardOffline.getState().heardOffline;
}

/** offlineNow, for a component: it draws again when that changes. */
export function useOfflineNow(): boolean {
  const taken = useConnection((s) => s.offline);
  const heardGone = useHeardOffline((s) => s.heardOffline);
  return taken || heardGone;
}

let timer: ReturnType<typeof setTimeout> | undefined;
/** What the network said last, before it has lasted long enough to be taken. */
let heard: boolean | null = null;
/** The internet has been there in this run. */
let wasOnline = false;

/** The network said `online`: taken once it has said so for OFFLINE_AFTER_MS. */
export function heardNetwork(online: boolean): void {
  if (heard === online) return;
  heard = online;
  useHeardOffline.setState({ heardOffline: !online });
  clearTimeout(timer);
  if (online) wasOnline = true;
  if (useConnection.getState().offline === !online) return;
  const sinceLaunch = !wasOnline;
  timer = setTimeout(
    () => useConnection.setState({ offline: !online, sinceLaunch: !online && sinceLaunch }),
    OFFLINE_AFTER_MS,
  );
}

/**
 * Whether the network costs nothing to use much of (Wi-Fi, a cable), as the system said last: the
 * prayer library, kept on Wi-Fi only, goes on when the phone is back on it (src/offline/keep.ts).
 * Taken at once (it starts nothing that cannot stop again); false until the system has said it.
 */
export const useNetworkKind = create<{ unmetered: boolean }>()(() => ({ unmetered: false }));

function heardState(state: NetworkLike): void {
  heardNetwork(reachable(state));
  const now = unmetered(state);
  if (useNetworkKind.getState().unmetered !== now) useNetworkKind.setState({ unmetered: now });
}

let watching: { remove: () => void } | null = null;

/** Once per run (the root layout): the app follows the network from then on. */
export function watchConnection(): void {
  if (watching) return;
  watching = Network.addNetworkStateListener(heardState);
  void Network.getNetworkStateAsync()
    .then(heardState)
    .catch(() => undefined);
}

/** Tests: as at launch. */
export function resetConnection(): void {
  watching?.remove();
  watching = null;
  clearTimeout(timer);
  heard = null;
  wasOnline = false;
  useConnection.setState({ offline: false, sinceLaunch: false });
  useHeardOffline.setState({ heardOffline: false });
  useNetworkKind.setState({ unmetered: false });
}
