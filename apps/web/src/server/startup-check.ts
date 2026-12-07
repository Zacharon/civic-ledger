import { checkWebDbConfig } from './db-config';
import { startupReadOnlyProblem, webReadOnlyGate } from './readonly-gate';
import { siteAccessProblem } from './site-access';

function refuse(problem: string, msg = 'refusing to start: database configuration'): void {
  const line = { level: 'fatal', msg, err: problem };
  process.stderr.write(`${JSON.stringify(line)}\n`);
  process.exit(1);
}

/**
 * Exits the process with one JSON log line when the database configuration is unsafe: no
 * read-only URL in production (A61), or a "read-only" login that can write (attested against
 * the database). An unreachable database does not stop startup; the first read re-checks.
 */
export async function refuseUnsafeDbConfig(): Promise<void> {
  // A broken private-site gate would otherwise serve 503 to everyone; refuse to start instead.
  const access = siteAccessProblem(process.env);
  if (access !== null) return refuse(access, 'refusing to start: site access configuration');
  const problem = checkWebDbConfig(process.env);
  if (problem !== null) return refuse(problem);
  const attested = await startupReadOnlyProblem(webReadOnlyGate());
  if (attested !== null) refuse(attested);
}
