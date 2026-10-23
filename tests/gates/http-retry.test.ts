import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createThrottle,
  fetchWithRetry,
  retryDelayMs,
  USER_AGENT,
  type FetchImpl,
} from '../../scripts/fetch/http-retry';

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function errorOf(promise: Promise<unknown>): Promise<unknown> {
  return promise.then(
    () => null,
    (error: unknown) => error,
  );
}

afterEach(() => {
  vi.useRealTimers();
});

describe('http-retry @m0', () => {
  it('retries 429 twice and sends the User-Agent on every call', async () => {
    vi.useFakeTimers();
    let calls = 0;
    const agents: (string | null)[] = [];
    const fetchImpl: FetchImpl = async (_url, init) => {
      calls += 1;
      agents.push(new Headers(init?.headers).get('user-agent'));
      if (calls <= 2) return new Response('', { status: 429 });
      return new Response('ok', { status: 200 });
    };

    const promise = fetchWithRetry('https://example.test/api', {
      fetchImpl,
      sleep,
      label: 'test: thing',
    });
    await vi.runAllTimersAsync();
    const response = await promise;

    expect(response.status).toBe(200);
    expect(calls).toBe(3);
    expect(agents).toEqual([USER_AGENT, USER_AGENT, USER_AGENT]);
  });

  it('rejects after five HTTP 429 responses', async () => {
    vi.useFakeTimers();
    let calls = 0;
    const fetchImpl: FetchImpl = async () => {
      calls += 1;
      return new Response('', { status: 429 });
    };

    const promise = fetchWithRetry('https://example.test/api', {
      fetchImpl,
      sleep,
      label: 'test: thing',
    });
    promise.catch(() => {});
    await vi.runAllTimersAsync();

    await expect(promise).rejects.toThrow(/HTTP 429 after 5 attempts/);
    expect(calls).toBe(5);
  });

  it('honours an integer Retry-After', async () => {
    vi.useFakeTimers();
    let calls = 0;
    const fetchImpl: FetchImpl = async () => {
      calls += 1;
      if (calls === 1) {
        return new Response('', { status: 429, headers: { 'Retry-After': '4' } });
      }
      return new Response('ok', { status: 200 });
    };

    const promise = fetchWithRetry('https://example.test/api', {
      fetchImpl,
      sleep,
      label: 'test: thing',
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toBe(1);

    await vi.advanceTimersByTimeAsync(3999);
    expect(calls).toBe(1);

    await vi.advanceTimersByTimeAsync(1);
    expect(calls).toBe(2);

    await vi.runAllTimersAsync();
    await promise;
    expect(calls).toBe(2);
  });

  it('caps Retry-After at 120 s', async () => {
    vi.useFakeTimers();
    let calls = 0;
    const fetchImpl: FetchImpl = async () => {
      calls += 1;
      if (calls === 1) {
        return new Response('', { status: 429, headers: { 'Retry-After': '600' } });
      }
      return new Response('ok', { status: 200 });
    };

    const promise = fetchWithRetry('https://example.test/api', {
      fetchImpl,
      sleep,
      label: 'test: thing',
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toBe(1);

    await vi.advanceTimersByTimeAsync(119_999);
    expect(calls).toBe(1);

    await vi.advanceTimersByTimeAsync(1);
    expect(calls).toBe(2);

    await vi.runAllTimersAsync();
    await promise;
    expect(calls).toBe(2);
  });

  it('retries 503 but fails immediately on other HTTP errors', async () => {
    vi.useFakeTimers();
    let calls = 0;
    const fetchImpl: FetchImpl = async () => {
      calls += 1;
      if (calls === 1) return new Response('', { status: 503 });
      return new Response('ok', { status: 200 });
    };

    const promise = fetchWithRetry('https://example.test/api', {
      fetchImpl,
      sleep,
      label: 'test: thing',
    });
    await vi.runAllTimersAsync();
    await expect(promise).resolves.toMatchObject({ status: 200 });
    expect(calls).toBe(2);

    let notFoundCalls = 0;
    const notFound: FetchImpl = async () => {
      notFoundCalls += 1;
      return new Response('', { status: 404 });
    };
    const error = await errorOf(
      fetchWithRetry('https://example.test/api', {
        fetchImpl: notFound,
        sleep,
        label: 'test: thing',
      }),
    );

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toMatch(/HTTP 404/);
    expect((error as Error).message).not.toContain('after');
    expect(notFoundCalls).toBe(1);
  });

  it('retries network TypeErrors but rethrows other errors immediately', async () => {
    vi.useFakeTimers();
    let calls = 0;
    const fetchImpl: FetchImpl = async () => {
      calls += 1;
      if (calls <= 2) throw new TypeError('fetch failed');
      return new Response('ok', { status: 200 });
    };

    const promise = fetchWithRetry('https://example.test/api', {
      fetchImpl,
      sleep,
      label: 'test: thing',
    });
    await vi.runAllTimersAsync();
    const response = await promise;

    expect(response.status).toBe(200);
    expect(calls).toBe(3);

    const boom = new Error('boom');
    let failingCalls = 0;
    const failing: FetchImpl = async () => {
      failingCalls += 1;
      throw boom;
    };
    const error = await errorOf(
      fetchWithRetry('https://example.test/api', {
        fetchImpl: failing,
        sleep,
        label: 'test: thing',
      }),
    );

    expect(error).toBe(boom);
    expect(failingCalls).toBe(1);
  });

  it('retries retryable bodies and gives up after five attempts', async () => {
    vi.useFakeTimers();
    let calls = 0;
    let bodyCalls = 0;
    const fetchImpl: FetchImpl = async () => {
      calls += 1;
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    };

    const promise = fetchWithRetry('https://example.test/api', {
      fetchImpl,
      sleep,
      label: 'test: thing',
      retryableBody: async (candidate) => {
        bodyCalls += 1;
        await candidate.text();
        return bodyCalls <= 2 ? 'retryable body' : null;
      },
    });
    await vi.runAllTimersAsync();
    const response = await promise;

    expect(response.status).toBe(200);
    expect(calls).toBe(3);
    expect(bodyCalls).toBe(3);

    let alwaysCalls = 0;
    const always: FetchImpl = async () => {
      alwaysCalls += 1;
      return new Response('{}', { status: 200 });
    };
    const rejecting = fetchWithRetry('https://example.test/api', {
      fetchImpl: always,
      sleep,
      label: 'test: thing',
      retryableBody: async (candidate) => {
        await candidate.text();
        return 'retryable body';
      },
    });
    rejecting.catch(() => {});
    await vi.runAllTimersAsync();

    await expect(rejecting).rejects.toThrow(/after 5 attempts/);
    expect(alwaysCalls).toBe(5);
  });

  it('drains the original body when a retryable body is detected', async () => {
    vi.useFakeTimers();
    let calls = 0;
    const responses: Response[] = [];
    const fetchImpl: FetchImpl = async () => {
      calls += 1;
      if (calls === 1) {
        const response = new Response('{"error":{"code":"maxlag"}}');
        responses.push(response);
        return response;
      }
      return new Response('{"ok":true}', { status: 200 });
    };
    let bodyCalls = 0;

    const promise = fetchWithRetry('https://example.test/api', {
      fetchImpl,
      sleep,
      label: 'test: thing',
      retryableBody: async (candidate) => {
        bodyCalls += 1;
        const payload = (await candidate.json()) as { error?: { code?: string } };
        return payload.error?.code === 'maxlag' ? 'maxlag' : null;
      },
    });
    await vi.runAllTimersAsync();
    const response = await promise;

    expect(calls).toBe(2);
    expect(bodyCalls).toBe(2);
    const original = responses[0]!;
    expect(original.body === null || original.body.locked || original.bodyUsed).toBe(true);
    expect(await response.text()).toBe('{"ok":true}');
  });

  it('computes a 4 s exponential delay for a null response on attempt 2', () => {
    expect(
      retryDelayMs(
        null,
        2,
        () => 0,
        () => 0,
      ),
    ).toBe(4000);
  });

  it('cancels the bodies of retried 429 responses', async () => {
    vi.useFakeTimers();
    let calls = 0;
    let cancelled = 0;
    const fetchImpl: FetchImpl = async () => {
      calls += 1;
      if (calls <= 2) {
        return new Response(
          new ReadableStream({
            cancel() {
              cancelled += 1;
            },
          }),
          { status: 429, headers: { 'Retry-After': '0' } },
        );
      }
      return new Response('ok', { status: 200 });
    };

    const promise = fetchWithRetry('https://example.test/api', {
      fetchImpl,
      sleep,
      label: 'test: thing',
    });
    await vi.runAllTimersAsync();
    const response = await promise;

    expect(cancelled).toBe(2);
    expect(await response.text()).toBe('ok');
  });

  it('cancels a non-retryable body and every body of a final failed attempt', async () => {
    let notFoundCancelled = 0;
    const notFound: FetchImpl = async () =>
      new Response(
        new ReadableStream({
          cancel() {
            notFoundCancelled += 1;
          },
        }),
        { status: 404 },
      );

    await expect(
      fetchWithRetry('https://example.test/api', {
        fetchImpl: notFound,
        sleep,
        label: 'test: thing',
      }),
    ).rejects.toThrow(/HTTP 404/);
    expect(notFoundCancelled).toBe(1);

    vi.useFakeTimers();
    let finalCancelled = 0;
    const always: FetchImpl = async () =>
      new Response(
        new ReadableStream({
          cancel() {
            finalCancelled += 1;
          },
        }),
        { status: 429, headers: { 'Retry-After': '0' } },
      );
    const promise = fetchWithRetry('https://example.test/api', {
      fetchImpl: always,
      sleep,
      label: 'test: thing',
    });
    promise.catch(() => {});
    await vi.runAllTimersAsync();

    await expect(promise).rejects.toThrow(/HTTP 429 after 5 attempts/);
    expect(finalCancelled).toBe(5);
  });

  it('calls beforeAttempt once per attempt', async () => {
    vi.useFakeTimers();
    let calls = 0;
    let before = 0;
    const fetchImpl: FetchImpl = async () => {
      calls += 1;
      if (calls <= 2) return new Response('', { status: 429 });
      return new Response('ok', { status: 200 });
    };

    const promise = fetchWithRetry('https://example.test/api', {
      fetchImpl,
      sleep,
      label: 'test: thing',
      beforeAttempt: async () => {
        before += 1;
      },
    });
    await vi.runAllTimersAsync();
    await promise;

    expect(calls).toBe(3);
    expect(before).toBe(3);
  });

  it('spaces consecutive throttle waits by at least the minimum gap', async () => {
    let clock = 0;
    const sleeps: number[] = [];
    const throttle = createThrottle(
      1000,
      () => clock,
      async (ms) => {
        sleeps.push(ms);
        clock += ms;
      },
    );

    await throttle.wait();
    expect(sleeps).toEqual([]);

    await throttle.wait();
    expect(sleeps).toEqual([1000]);

    await new Promise<void>((resolveImmediate) => setImmediate(resolveImmediate));
    clock += 250;
    await throttle.wait();
    expect(sleeps).toEqual([1000, 750]);
    expect(clock).toBe(2000);
  });

  it('serialises concurrent throttle waits', async () => {
    let clock = 0;
    const sleeps: number[] = [];
    const starts: number[] = [];
    const throttle = createThrottle(
      1000,
      () => clock,
      async (ms) => {
        sleeps.push(ms);
        clock += ms;
      },
    );

    await Promise.all([
      throttle.wait().then(() => {
        starts.push(clock);
      }),
      throttle.wait().then(() => {
        starts.push(clock);
      }),
    ]);

    expect(starts).toHaveLength(2);
    expect(starts[1]! - starts[0]!).toBeGreaterThanOrEqual(1000);
  });
});
