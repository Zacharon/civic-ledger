import { ChildProcess, spawn } from 'node:child_process';
import { once } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stopChild } from '../e2e/support/stop-child';

function fakeChild(): ChildProcess {
  const child = new ChildProcess();
  Object.defineProperty(child, 'pid', { value: 123 });
  return child;
}

describe('test web process shutdown', () => {
  afterEach(() => vi.restoreAllMocks());

  it('waits for a real child to exit and accepts an already-stopped child', async () => {
    const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], {
      stdio: 'ignore',
    });
    await once(child, 'spawn');
    try {
      await stopChild(child, 'test child');
      expect(child.exitCode ?? child.signalCode).not.toBeNull();
      const kill = vi.spyOn(child, 'kill');
      await stopChild(child, 'test child');
      expect(kill).not.toHaveBeenCalled();
    } finally {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    }
  });

  it('forces shutdown if the child ignores SIGTERM and reaps the exit', async () => {
    const child = fakeChild();
    const kill = vi.spyOn(child, 'kill').mockImplementation((signal) => {
      if (signal === 'SIGKILL') child.emit('exit', null, signal);
      return true;
    });
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    await stopChild(child, 'previous web app', 20);

    expect(kill.mock.calls).toEqual([['SIGTERM'], ['SIGKILL']]);
    expect(warning).toHaveBeenCalledWith(expect.stringContaining('previous web app (PID 123)'));
    expect(child.listenerCount('exit')).toBe(0);
  });

  it('fails with the process name and PID when both signals leave it running', async () => {
    const child = fakeChild();
    vi.spyOn(child, 'kill').mockReturnValue(true);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    await expect(stopChild(child, 'previous web app', 20)).rejects.toThrow(
      'previous web app (PID 123) did not exit within 20 ms after SIGKILL',
    );
    expect(child.listenerCount('exit')).toBe(0);
  });
});
