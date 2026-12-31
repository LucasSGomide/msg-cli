/**
 * The time, as an ISO string. Everything msg stamps takes it from here, so that
 * `MSG_NOW` can stand in for the clock: a test sets it and knows what was written.
 */
export function now(): string {
  return process.env.MSG_NOW || new Date().toISOString();
}

/** Stops for that long. Files and git are used without handing the turn back, so the wait is too. */
export function wait(milliseconds: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds);
}

/** The day a time falls on where the person is, as `2026-12-27`. */
export function dayOf(time: string): string {
  const date = new Date(time);
  // A time that is no date keeps what it starts with, and never becomes `NaN-NaN-NaN`.
  if (Number.isNaN(date.getTime())) return time.slice(0, 10);
  const two = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}
