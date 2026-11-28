import { describe, expect, it, vi } from "vitest";
import { runHeaterVibration } from "./heaterVibration";

const setup = () => {
  let heating = true;
  let allowed = true;
  let time = 0;
  const io = {
    allowed: () => allowed,
    readHeating: vi.fn(async () => heating),
    writeHeating: vi.fn(async (on: boolean) => { heating = on; }),
    now: () => time,
    wait: vi.fn(async (ms: number) => { time += ms; }),
  };
  return { io, cancel: () => { allowed = false; }, setHeating: (on: boolean) => { heating = on; } };
};

describe("experimental heater transitions", () => {
  it.each([
    [true, [false, true, false, true, false]],
    [false, [false, true, false, true, false, true]],
  ] as const)("uses the exact requested pattern, leaveOff=%s", async (leaveOff, expected) => {
    const h = setup();
    await runHeaterVibration(h.io, leaveOff);
    expect(h.io.writeHeating.mock.calls.map(([on]) => on)).toEqual(expected);
  });

  it("never starts with an inactive heater", async () => {
    const h = setup();
    h.setHeating(false);
    await expect(runHeaterVibration(h.io, false)).rejects.toThrow();
    expect(h.io.writeHeating).not.toHaveBeenCalled();
  });

  it("never restarts after cancellation during the first off interval", async () => {
    const h = setup();
    h.io.wait.mockImplementationOnce(async () => h.cancel());
    await expect(runHeaterVibration(h.io, false)).rejects.toThrow();
    expect(h.io.writeHeating.mock.calls).toEqual([[false]]);
  });

  it("never restarts after a failed off confirmation", async () => {
    const h = setup();
    h.io.writeHeating.mockImplementationOnce(async () => {});
    await expect(runHeaterVibration(h.io, false)).rejects.toThrow();
    expect(h.io.writeHeating.mock.calls).toEqual([[false]]);
  });

  it("never restarts after an expired time budget", async () => {
    const h = setup();
    h.io.wait.mockImplementationOnce(async () => { h.io.now = () => 10_000; });
    // The injected clock is captured once; instead advance the original clock below.
    const clock = vi.fn().mockReturnValueOnce(0).mockReturnValueOnce(0)
      .mockReturnValueOnce(0).mockReturnValueOnce(0).mockReturnValue(10_000);
    await expect(runHeaterVibration({ ...h.io, now: clock }, false)).rejects.toThrow();
    expect(h.io.writeHeating.mock.calls).toEqual([[false]]);
  });
});
