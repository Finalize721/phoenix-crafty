/** One opt-in, finite sequence of normal heater commands. No locate command,
 * no retries, and never an ON command after cancellation or an unconfirmed OFF.
 * The firmware decides whether a transition produces vibration.
 */
export const VIBRATION_SEQUENCE_LIMIT_MS = 8_000;
const SETTLE_MS = 300;

export interface HeaterVibrationIo {
  allowed: () => boolean;
  readHeating: () => Promise<boolean>;
  writeHeating: (heating: boolean) => Promise<void>;
  now?: () => number;
  wait?: (ms: number) => Promise<void>;
}

export async function runHeaterVibration(
  io: HeaterVibrationIo,
  leaveOff: boolean
): Promise<void> {
  const now = io.now ?? Date.now;
  const wait = io.wait ?? ((ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const deadline = now() + VIBRATION_SEQUENCE_LIMIT_MS;
  const check = () => {
    if (!io.allowed() || now() >= deadline) throw new Error("Heater vibration cancelled");
  };

  let expected: boolean = true;
  const steps = leaveOff ? 5 : 6;
  for (let step = 0; step < steps; step++) {
    check();
    const actual = await io.readHeating();
    check();
    if (actual !== expected) throw new Error("Unexpected heater state");
    const next: boolean = !expected;
    await io.writeHeating(next);
    check();
    await wait(SETTLE_MS);
    check();
    if (await io.readHeating() !== next) throw new Error("Heater transition not confirmed");
    check();
    expected = next;
  }
}
