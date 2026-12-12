/**
 * The phone's connection, for a test file that has
 * `jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork)`.
 */
import { act } from "@testing-library/react-native";

type State = { isConnected: boolean; isInternetReachable: boolean };

let listeners: ((state: State) => void)[] = [];
const online = (yes: boolean): State => ({ isConnected: yes, isInternetReachable: yes });
let now = online(true);
beforeEach(() => {
  now = online(true);
});

export const expoNetwork = {
  addNetworkStateListener: (run: (state: State) => void) => {
    listeners.push(run);
    return { remove: () => void (listeners = listeners.filter((l) => l !== run)) };
  },
  getNetworkStateAsync: async (): Promise<State> => now,
};

/** The internet goes or comes, as the system tells the app. */
export const internet = (there: boolean) =>
  act(async () => {
    now = online(there);
    for (const l of [...listeners]) l(now);
  });
