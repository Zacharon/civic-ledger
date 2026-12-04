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
