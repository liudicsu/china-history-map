/** TR-176：`sel=event:chanyuan-1004` 深链。 */
const EVENT_SEL = /^event:[a-z0-9-]+$/;

export function parseEventSelParam(search: string): string | null {
  const raw = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search).get('sel');
  if (!raw || !EVENT_SEL.test(raw)) return null;
  return raw;
}
