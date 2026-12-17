import { useReducer, useRef } from "react";

/** What of a member's own book is still on its way or couldn't be saved. */
export function useBookSaves() {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const pending = useRef(new Set<Promise<unknown>>());
  // Fields on screen that can't save, each with its way to try again. They say so themselves.
  const stuck = useRef(new Map<string, () => void>());
  // Saves that failed with no field left to say so: the book says it. `told` once it has held up the shelf.
  const lost = useRef(new Map<string, { message: string; told: boolean }>());

  const wait = <T>(save: Promise<T>): Promise<T> => {
    pending.current.add(save);
    const done = () => pending.current.delete(save);
    save.then(done, done);
    return save;
  };
  const track = (key: string, save: Promise<unknown>) => {
    wait(save).then(
      () => {
        lost.current.delete(key);
        redraw();
      },
      (reason) => {
        const message = reason instanceof Error ? reason.message : "That didn’t save. Try again.";
        lost.current.set(key, { message, told: false });
        redraw();
      },
    );
  };
  const report = (key: string, retry: (() => void) | null) => {
    if (retry) stuck.current.set(key, retry);
    else stuck.current.delete(key);
    redraw();
  };
  const settled = async () => {
    while (pending.current.size) await Promise.allSettled([...pending.current]);
  };
  /** Waits for what's on its way, trying once more what failed on screen. False if something still isn't saved;
   *  what's already gone from the screen holds it up once, with its message shown. */
  const readyToShelve = async () => {
    await settled();
    for (const retry of [...stuck.current.values()]) retry();
    await settled();
    const unheard = [...lost.current.values()].filter((failure) => !failure.told);
    for (const failure of unheard) failure.told = true;
    return !stuck.current.size && !unheard.length;
  };

  return {
    wait,
    track,
    report,
    settled,
    readyToShelve,
    lost: [...lost.current.values()][0]?.message ?? null,
    failed: stuck.current.size > 0,
  };
}

export type BookSaves = ReturnType<typeof useBookSaves>;
