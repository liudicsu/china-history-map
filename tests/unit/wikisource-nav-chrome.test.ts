import { describe, expect, it } from 'vitest';
import { normalizeNavChrome, stripHtml } from '../../scripts/fetch/wikisource';

describe('normalizeNavChrome', () => {
  it('drops arrow-only lines and prev/next label lines', () => {
    const input = [
      '◄',
      '正文第一行',
      '►',
      '◀上一卷',
      '下一卷▶',
      '◀上一巻',
      '下一巻▶',
      '上一頁←',
      '→下一页',
      '正文第二行',
      '←',
      '→',
    ].join('\n');
    expect(normalizeNavChrome(`${input}\n`)).toBe('正文第一行\n正文第二行\n');
  });

  it('canonicalizes leading and trailing navigation arrows so ◄► and ←→ match', () => {
    const older = '卷十七 ◄\n宋史\n卷十八\n► 卷十九\n正文\n';
    const newer = '卷十七 ←\n宋史\n卷十八\n→ 卷十九\n正文\n';
    expect(normalizeNavChrome(older)).toBe('卷十七\n宋史\n卷十八\n卷十九\n正文\n');
    expect(normalizeNavChrome(newer)).toBe(normalizeNavChrome(older));
  });

  it('strips navigation arrows on both ends of a title line', () => {
    expect(normalizeNavChrome('► 卷四 →\n← 卷二 ◄\n')).toBe('卷四\n卷二\n');
  });

  it('leaves mid-line arrows and non-nav body text unchanged', () => {
    const body = '自西→東，甲←乙。\n金人復逼�砂，時以輕舟薄南岸。\n金人復逼□砂，時以輕舟薄南岸。\n';
    expect(normalizeNavChrome(body)).toBe(body);
  });

  it('does not hide a content-level placeholder change', () => {
    const before = '卷十七 ◄\n金人復逼�砂\n► 卷十九\n';
    const after = '卷十七 ←\n金人復逼□砂\n→ 卷十九\n';
    expect(normalizeNavChrome(before)).toBe('卷十七\n金人復逼�砂\n卷十九\n');
    expect(normalizeNavChrome(after)).toBe('卷十七\n金人復逼□砂\n卷十九\n');
    expect(normalizeNavChrome(before)).not.toBe(normalizeNavChrome(after));
  });

  it('is applied by stripHtml so hashes ignore nav-arrow drift', () => {
    const older = '<p>卷十七 ◄</p><p>正文</p><p>► 卷十九</p>';
    const newer = '<p>卷十七 ←</p><p>正文</p><p>→ 卷十九</p>';
    expect(stripHtml(older)).toBe('卷十七\n正文\n卷十九\n');
    expect(stripHtml(older)).toBe(stripHtml(newer));
  });

  it('drops MediaWiki #toc so hashes ignore table-of-contents chrome drift', () => {
    const withoutToc = '<p>東路西路</p><p>四京</p><p>皇祐五年</p>';
    const withToc =
      '<p>東路西路</p><div id="toc" class="toc" role="navigation"><div class="toctitle"><h2>目录</h2></div><ul><li class="toclevel-1"><a href="#四京"><span class="tocnumber">1</span> <span class="toctext">四京</span></a></li></ul></div><p>四京</p><p>皇祐五年</p>';
    expect(stripHtml(withoutToc)).toBe('東路西路\n四京\n皇祐五年\n');
    expect(stripHtml(withToc)).toBe(stripHtml(withoutToc));
  });
});
