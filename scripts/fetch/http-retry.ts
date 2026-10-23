/**
 * Shared HTTP retry policy for Wikisource fetchers.
 *
 * Retries HTTP 429/503, network failures and optional retryable response bodies
 * (for example MediaWiki maxlag errors). Retry-After is honoured and all waits
 * are capped at 120 s. Every request sends the project User-Agent and up to five
 * attempts are made, strictly serially.
 */

export const USER_AGENT = 'china-history-map/0.1 (https://github.com/liudicsu/china-history-map)';
export const MAX_ATTEMPTS = 5;
export const MAX_RETRY_DELAY_MS = 120_000;
export const MIN_RETRY_DELAY_MS = 1000;

export type FetchImpl = (url: string, init?: RequestInit) => Promise<Response>;

export interface RequestThrottle {
  wait(): Promise<void>;
}

export function createThrottle(
  minGapMs: number,
  now: () => number,
  sleep: (ms: number) => Promise<void>,
): RequestThrottle {
  let last: number | null = null;
  let chain = Promise.resolve();
  return {
    wait(): Promise<void> {
      const run = chain.then(async () => {
        if (last !== null) {
          const delay = last + minGapMs - now();
          if (delay > 0) await sleep(delay);
        }
        last = now();
      });
      chain = run.catch(() => {});
      return run;
    },
  };
}

export interface RetryOptions {
  fetchImpl: FetchImpl;
  sleep: (ms: number) => Promise<void>;
  random?: () => number;
  now?: () => number;
  label: string;
  retryableBody?: (response: Response) => Promise<string | null>;
  beforeAttempt?: () => Promise<void>;
}

function capDelay(ms: number): { ms: number; capped: boolean } {
  if (ms > MAX_RETRY_DELAY_MS) return { ms: MAX_RETRY_DELAY_MS, capped: true };
  return { ms, capped: false };
}

function exponentialDelay(attempt: number, random: () => number): { ms: number; capped: boolean } {
  const base = 2000 * 2 ** (attempt - 1);
  const delay = base + Math.floor(random() * base);
  return capDelay(Math.max(MIN_RETRY_DELAY_MS, delay));
}

function retryDelayInfo(
  response: Response | null,
  attempt: number,
  random: () => number,
  now: () => number,
): { ms: number; capped: boolean } {
  if (response !== null) {
    const header = response.headers.get('retry-after');
    if (header !== null) {
      const value = header.trim();
      if (/^\d+$/.test(value)) {
        return capDelay(Math.max(MIN_RETRY_DELAY_MS, Number.parseInt(value, 10) * 1000));
      }
      const date =
        /^[A-Za-z]{3},? .*\d{2}:\d{2}:\d{2}( GMT)?$/.test(value) &&
        Number.isFinite(Date.parse(value))
          ? Date.parse(value)
          : Number.NaN;
      if (Number.isFinite(date)) {
        return capDelay(Math.max(MIN_RETRY_DELAY_MS, date - now()));
      }
    }
  }
  return exponentialDelay(attempt, random);
}

/** Compute the delay before retrying a response that carried `attempt` failures. */
export function retryDelayMs(
  response: Response | null,
  attempt: number,
  random: () => number,
  now: () => number,
): number {
  return retryDelayInfo(response, attempt, random, now).ms;
}

async function discardBody(r: Response): Promise<void> {
  try {
    await r.body?.cancel();
  } catch {
    /* ignore */
  }
}

async function waitForRetry(
  label: string,
  reason: string,
  response: Response | null,
  attempt: number,
  random: () => number,
  now: () => number,
  sleep: (ms: number) => Promise<void>,
): Promise<void> {
  const { ms, capped } = retryDelayInfo(response, attempt, random, now);
  console.warn(`${label} ${reason}, retry ${attempt}/${MAX_ATTEMPTS - 1} in ${ms} ms`);
  if (capped) {
    console.warn(`${label}: retry delay capped at ${MAX_RETRY_DELAY_MS} ms`);
  }
  await sleep(ms);
}

export async function fetchWithRetry(url: string, options: RetryOptions): Promise<Response> {
  const { fetchImpl, sleep, label, retryableBody, beforeAttempt } = options;
  const random = options.random ?? Math.random;
  const now = options.now ?? Date.now;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    let response: Response | null = null;
    let networkError: TypeError | null = null;

    if (beforeAttempt) await beforeAttempt();

    try {
      response = await fetchImpl(url, {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/json',
        },
      });
    } catch (error) {
      if (!(error instanceof TypeError)) throw error;
      networkError = error;
    }

    if (networkError !== null) {
      if (attempt === MAX_ATTEMPTS) {
        throw new Error(
          `${label}: network error after ${MAX_ATTEMPTS} attempts: ${networkError.message}`,
          { cause: networkError },
        );
      }
      await waitForRetry(label, 'network error', null, attempt, random, now, sleep);
      continue;
    }

    const current = response as Response;

    if (current.ok) {
      if (retryableBody) {
        const clone = current.clone();
        const reason = await retryableBody(clone);
        if (reason !== null) {
          await discardBody(current);
          if (attempt === MAX_ATTEMPTS) {
            throw new Error(`${label}: ${reason} after ${MAX_ATTEMPTS} attempts`);
          }
          await waitForRetry(label, reason, current, attempt, random, now, sleep);
          continue;
        }
      }
      return current;
    }

    if (current.status !== 429 && current.status !== 503) {
      await discardBody(current);
      throw new Error(`${label} returned HTTP ${current.status}`);
    }

    if (attempt === MAX_ATTEMPTS) {
      await discardBody(current);
      throw new Error(`${label} returned HTTP ${current.status} after ${MAX_ATTEMPTS} attempts`);
    }

    await discardBody(current);
    await waitForRetry(label, `HTTP ${current.status}`, current, attempt, random, now, sleep);
  }

  throw new Error(`${label}: exhausted retries`);
}
