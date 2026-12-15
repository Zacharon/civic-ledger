import type { ChildProcess } from 'node:child_process';
import { once } from 'node:events';

async function signalAndWait(
  child: ChildProcess,
  signal: NodeJS.Signals,
  graceMs: number,
): Promise<boolean> {
  if (child.exitCode !== null || child.signalCode !== null) return true;

  const deadline = AbortSignal.timeout(graceMs);
  try {
    await Promise.all([
      once(child, 'exit', { signal: deadline }),
      Promise.resolve().then(() => child.kill(signal)),
    ]);
    return true;
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError' && deadline.aborted) return false;
    throw error;
  }
}

export async function stopChild(
  child: ChildProcess | undefined,
  name: string,
  graceMs = 5_000,
): Promise<void> {
  if (!child?.pid || (await signalAndWait(child, 'SIGTERM', graceMs))) return;

  const description = `${name} (PID ${child.pid})`;
  console.warn(`${description} did not exit within ${graceMs} ms after SIGTERM. Sending SIGKILL.`);
  if (!(await signalAndWait(child, 'SIGKILL', graceMs))) {
    throw new Error(`${description} did not exit within ${graceMs} ms after SIGKILL`);
  }
}

/**
 * Stops the child a fixture holds and forgets it only after the process has exited. If
 * stopChild throws, the handle stays, so teardown and restart guards still see it.
 */
export async function stopHeld(
  slot: { child?: ChildProcess },
  name: string,
  graceMs?: number,
): Promise<void> {
  const child = slot.child;
  await stopChild(child, name, graceMs);
  if (slot.child === child) slot.child = undefined;
}

/**
 * Runs every cleanup step even when an earlier one fails, then reports all failures
 * together, so a teardown error is neither swallowed nor allowed to skip later steps.
 */
export async function runAllCleanup(
  label: string,
  steps: ReadonlyArray<readonly [string, () => Promise<unknown>]>,
): Promise<void> {
  const errors: Error[] = [];
  for (const [name, step] of steps) {
    try {
      await step();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      errors.push(new Error(`${name}: ${message}`, { cause: error }));
    }
  }
  if (errors.length > 0) {
    throw new AggregateError(
      errors,
      `${label} cleanup failed: ${errors.map((e) => e.message).join('; ')}`,
    );
  }
}
