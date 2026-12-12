/** Waits for `work` to end, well or not, at most `ms`: it goes on by itself after that. */
export async function atMost(ms: number, work: Promise<unknown>): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cap = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, ms);
  });
  await Promise.race([work.catch(() => undefined), cap]);
  clearTimeout(timer);
}
