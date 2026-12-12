/** The Goals pages' addresses, all in the Profile tab (app/(tabs)/(profile)/profile/goals/). */
export const GOALS_PATH = "/profile/goals";
export const NEW_GOAL_PATH = `${GOALS_PATH}/new`;
export const goalPath = (id: string): string => `${GOALS_PATH}/${id}`;
