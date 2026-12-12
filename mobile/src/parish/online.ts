import * as Network from "expo-network";
import { useEffect, useState } from "react";

/** Pure: a network state that may reach the internet (unknown counts as yes). */
export function isOnline(state: {
  isConnected?: boolean | null;
  isInternetReachable?: boolean | null;
}) {
  return state.isConnected !== false && state.isInternetReachable !== false;
}

/** Whether this device is online now, asked once before something that needs the server. */
export async function onlineNow(): Promise<boolean> {
  try {
    return isOnline(await Network.getNetworkStateAsync());
  } catch {
    return true;
  }
}

/** Whether this device is online, kept current (the Parish tab's state E, DESIGN-1.1 §6.1). */
export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    let live = true;
    Network.getNetworkStateAsync()
      .then((s) => {
        if (live) setOnline(isOnline(s));
      })
      .catch(() => undefined);
    const sub = Network.addNetworkStateListener((s) => setOnline(isOnline(s)));
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return online;
}
