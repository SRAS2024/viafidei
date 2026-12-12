/**
 * The phone's connection, for a test file that has
 * `jest.mock("expo-network", () => jest.requireActual("./support/network").expoNetwork)`.
 */
import { act } from "@testing-library/react-native";

type State = { isConnected: boolean; isInternetReachable: boolean };

let listeners: ((state: State) => void)[] = [];

export const expoNetwork = {
  addNetworkStateListener: (run: (state: State) => void) => {
    listeners.push(run);
    return { remove: () => void (listeners = listeners.filter((l) => l !== run)) };
  },
  getNetworkStateAsync: async (): Promise<State> => ({
    isConnected: true,
    isInternetReachable: true,
  }),
};

/** The internet goes or comes, as the system tells the app. */
export const internet = (there: boolean) =>
  act(async () => {
    for (const l of [...listeners]) l({ isConnected: there, isInternetReachable: there });
  });
