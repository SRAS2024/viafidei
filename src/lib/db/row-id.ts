/**
 * Whether `id` could name a row of ours. One that is too long, or has any other character,
 * is nobody's and is never looked up: the database refuses some characters outright (%00 in
 * an address), which would be a server error where the answer is "not found".
 */
export const couldBeId = (id: string): boolean => /^[0-9A-Za-z_-]{1,100}$/.test(id);
