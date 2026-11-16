import { describe, expect, it, vi } from 'vitest';
import { loadLessons } from './load';
const base = 'http://127.0.0.1/china-history-map/';
function reply(body: string, status = 200) {
  return vi.fn<typeof fetch>().mockResolvedValue(new Response(body, { status }));
}

describe('TR109 lesson transport state is not empty data', () => {
  it('preserves a successful empty bundle as an empty list', async () => {
    expect(await loadLessons(base, reply('{"lessons":[]}'))).toEqual([]);
  });
  it('requests the local artifact and sorts successful lessons', async () => {
    const fetcher = reply('{"lessons":[{"id":"later","t":1004},{"id":"earlier","t":960}]}');
    expect((await loadLessons(base, fetcher)).map((l) => l.id)).toEqual(['earlier', 'later']);
    expect(String(fetcher.mock.calls[0][0])).toBe(`${base}data/core/lessons.json`);
  });
  it.each([404, 403, 429, 500, 503])(
    'rejects non-OK HTTP %s explicitly without retries inside the loader',
    async (status) => {
      // Synthetic Response fixture only; no source requests, 403/429 are not retried.
      const fetcher = reply('', status);
      await expect(loadLessons(base, fetcher)).rejects.toThrow(`HTTP ${status}`);
      expect(fetcher).toHaveBeenCalledTimes(1);
    },
  );
  it.each(['{', 'null', '[]', '{}', '{"lessons":null}'])(
    'rejects malformed bundle %s',
    async (body) => {
      await expect(loadLessons(base, reply(body))).rejects.toThrow(
        '课程加载失败（data/core/lessons.json）',
      );
    },
  );
  it('reports a network exception, and a later explicit retry can succeed', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(new Response('{"lessons":[]}'));
    await expect(loadLessons(base, fetcher)).rejects.toThrow('offline');
    expect(await loadLessons(base, fetcher)).toEqual([]);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
