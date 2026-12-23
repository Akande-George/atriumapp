/** What every server action returns. Messages are safe to show. */
export type ActionResult<Data = void> =
  | { ok: true; data: Data }
  | { ok: false; message: string; fieldErrors?: Record<string, string[] | undefined> };

export type ServerAction<Input, Data = void> = (input: Input) => Promise<ActionResult<Data>>;
