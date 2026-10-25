import { describe, expect, it } from 'vitest';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  buildGroupById,
  checkClaimsCnAuthority,
  checkRegimesCnAuthority,
  loadCnAuthorityMap,
} from '../../scripts/validate/cn-authority';
import { loadBibliographyEntriesWithIssues } from '../../scripts/validate/refs';
import { loadRegimes } from '../../scripts/lib/regimes';

const here = import.meta.dirname;

function sourceMap(): Map<string, boolean> {
  return new Map([
    ['songshi', true],
    ['xin-wudaishi-1974', true],
    ['zizhi-tongjian', true],
    ['ddbc-time', false],
    ['bosworth-new-islamic-dynasties', false],
    ['dayue-shiji-quanshu', false],
  ]);
}

describe('cn-authority gates @m1', () => {
  it('real repository bibliography and datasets all declare cnAuthority', () => {
    const { map, issues } = loadCnAuthorityMap();
    expect(issues).toEqual([]);
    expect(map.size).toBeGreaterThan(0);
    for (const [, value] of map) expect(typeof value).toBe('boolean');
  });

  it('returns an empty map and no issues when the bibliography path does not exist', () => {
    const { map, issues } = loadCnAuthorityMap(
      join(tmpdir(), 'nope-bib.yaml'),
      join(tmpdir(), 'nope-datasets.json'),
    );
    expect(issues).toEqual([]);
    expect(map.size).toBe(0);
  });

  it('reports an error when a bibliography entry lacks cnAuthority', () => {
    const { issues } = loadCnAuthorityMap(
      `${here}/../fixtures/bad/cn-authority/bibliography.missing-cnauthority.yaml`,
      `${here}/../fixtures/bad/cn-authority/datasets.missing-cnauthority.json`,
    );
    const cnIssues = issues.filter((issue) => issue.message.includes('fixture-book'));
    expect(cnIssues.length).toBe(1);
    expect(cnIssues[0]?.level).toBe('error');
    expect(cnIssues[0]?.message).toContain('缺少布尔 cnAuthority');
  });

  it('reports an error when a group 甲 entry has cnAuthority: true', () => {
    const { issues } = loadCnAuthorityMap(
      `${here}/../fixtures/bad/cn-authority/bibliography.jia-true.yaml`,
      `${here}/../fixtures/bad/cn-authority/datasets.missing-cnauthority.json`,
    );
    const cnIssues = issues.filter((issue) => issue.message.includes('fixture-book'));
    expect(cnIssues.length, JSON.stringify(issues)).toBe(1);
    expect(cnIssues[0]?.level).toBe('error');
    expect(cnIssues[0]?.message).toContain('甲组');
  });

  it('reports an error when a dataset entry lacks cnAuthority', () => {
    const { issues } = loadCnAuthorityMap(
      `${here}/../fixtures/bad/cn-authority/bibliography.missing-cnauthority.yaml`,
      `${here}/../fixtures/bad/cn-authority/datasets.missing-cnauthority.json`,
    );
    const cnIssues = issues.filter((issue) => issue.message.includes('数据集'));
    expect(cnIssues.length).toBe(2);
    for (const issue of cnIssues) {
      expect(issue.level).toBe('error');
    }
  });

  it('requires cn-authority sources for cn-mainstream claims', () => {
    const claim = (ids: string[], school = 'cn-mainstream') => ({
      id: 'fixture-claim',
      school,
      sources: ids.map((id) => ({ id })),
    });

    const ddbc = checkClaimsCnAuthority([claim(['ddbc-time'])], 'claims.yaml', sourceMap());
    expect(ddbc).toHaveLength(1);
    expect(ddbc[0]?.level).toBe('error');
    expect(ddbc[0]?.message).toContain('fixture-claim');
    expect(ddbc[0]?.message).toContain('ADR 0007');

    const bosworth = checkClaimsCnAuthority(
      [claim(['bosworth-new-islamic-dynasties'])],
      'claims.yaml',
      sourceMap(),
    );
    expect(bosworth).toHaveLength(1);
    expect(bosworth[0]?.level).toBe('error');
    expect(bosworth[0]?.message).toContain('fixture-claim');
    expect(bosworth[0]?.message).toContain('ADR 0007');

    expect(checkClaimsCnAuthority([claim(['songshi'])], 'claims.yaml', sourceMap())).toEqual([]);
    expect(
      checkClaimsCnAuthority([claim(['ddbc-time', 'songshi'])], 'claims.yaml', sourceMap()),
    ).toEqual([]);
  });

  it('does not flag claims that are not cn-mainstream / cn-official', () => {
    const claim = {
      id: 'fixture-claim',
      school: 'alt',
      sources: [{ id: 'ddbc-time' }],
    };
    expect(checkClaimsCnAuthority([claim], 'claims.yaml', sourceMap())).toEqual([]);
  });

  it('requires a cn-authority primary source on a regime with claims', () => {
    const regime = (primaryIds: string[]) => ({
      id: 'regime:fixture',
      type: 'regime',
      sources: primaryIds.map((id) => ({ id })),
      claims: [
        {
          id: 'fixture-claim',
          school: 'alt',
          sources: [{ id: 'xin-wudaishi-1974' }],
        },
      ],
    });

    const failures = checkRegimesCnAuthority(
      [regime(['dayue-shiji-quanshu'])],
      'regimes.yaml',
      sourceMap(),
    );
    expect(failures).toHaveLength(1);
    expect(failures[0]?.level).toBe('error');
    expect(failures[0]?.message).toContain('regime:fixture');
    expect(failures[0]?.message).toContain('ADR 0007');

    expect(
      checkRegimesCnAuthority(
        [regime(['dayue-shiji-quanshu', 'songshi'])],
        'regimes.yaml',
        sourceMap(),
      ),
    ).toEqual([]);
  });

  it('forbids group 甲 sources in a regime primary sources list', () => {
    const groupById = new Map([
      ['bosworth-new-islamic-dynasties', '甲'],
      ['songshi', '丙'],
    ]);
    const withJiaPrimary = {
      id: 'regime:fixture',
      type: 'regime',
      sources: [{ id: 'songshi' }, { id: 'bosworth-new-islamic-dynasties' }],
      claims: [],
    };
    const issue = checkRegimesCnAuthority([withJiaPrimary], 'regimes.yaml', sourceMap(), groupById);
    expect(issue).toHaveLength(1);
    expect(issue[0]?.level).toBe('error');
    expect(issue[0]?.message).toContain('bosworth-new-islamic-dynasties');
    expect(issue[0]?.message).toContain('ADR 0007');

    // 同一甲组来源只放在 claims 的 sources 里则通过
    const jiaInClaimOnly = {
      id: 'regime:fixture',
      type: 'regime',
      sources: [{ id: 'songshi' }],
      claims: [
        {
          id: 'fixture-claim',
          school: 'alt',
          sources: [{ id: 'bosworth-new-islamic-dynasties' }],
        },
      ],
    };
    expect(
      checkRegimesCnAuthority([jiaInClaimOnly], 'regimes.yaml', sourceMap(), groupById),
    ).toEqual([]);
  });

  it('also applies the claim rule to regime claims', () => {
    const groupById = new Map([['songshi', '丙']]);
    const regime = {
      id: 'regime:fixture',
      type: 'regime',
      sources: [{ id: 'songshi' }],
      claims: [
        {
          id: 'fixture-cn-claim',
          school: 'cn-mainstream',
          sources: [{ id: 'ddbc-time' }],
        },
      ],
    };
    const issues = checkRegimesCnAuthority(
      [regime],
      'regimes.yaml',
      new Map([...sourceMap(), ['ddbc-time', false]]),
      groupById,
    );
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toContain('fixture-cn-claim');
    expect(issues[0]?.message).toContain('ADR 0007');
  });

  it('builds a group map from real bibliography entries', () => {
    const { entries } = loadBibliographyEntriesWithIssues();
    const groupById = buildGroupById(entries);
    expect(groupById.get('songshi')).toBe('丙');
    expect(groupById.get('chc-5-1')).toBe('甲');
    expect(groupById.get('tan-atlas-5')).toBe('乙');
    expect(groupById.get('gbt-2260')).toBe('丁');
  });

  it('checkRegimesCnAuthority passes on real regimes data @m1', () => {
    const { map, issues: mapIssues } = loadCnAuthorityMap();
    expect(mapIssues).toEqual([]);
    const { entries } = loadBibliographyEntriesWithIssues();
    const groupById = buildGroupById(entries);
    const regimes = loadRegimes();
    const regimeList = regimes.items.map((item) => item.value);
    const issues = checkRegimesCnAuthority(regimeList, 'data-src/regimes', map, groupById);
    expect(issues).toEqual([]);
  });

  it('flags group 甲 source in regime primary sources when added to karakhanid @m1', () => {
    const { map, issues: mapIssues } = loadCnAuthorityMap();
    expect(mapIssues).toEqual([]);
    const { entries } = loadBibliographyEntriesWithIssues();
    const groupById = buildGroupById(entries);
    const regimes = loadRegimes();
    const regimeList = regimes.items.map((item) => item.value);
    const karakhanid = regimeList.find((r) => r.id === 'regime:karakhanid');
    expect(karakhanid).toBeDefined();
    const mutated = JSON.parse(JSON.stringify(karakhanid));
    mutated.sources.push({ id: 'bosworth-new-islamic-dynasties' });
    const issues = checkRegimesCnAuthority([mutated], 'data-src/regimes', map, groupById);
    expect(issues.length).toBeGreaterThan(0);
    const jiaIssue = issues.find((i) => i.message.includes('bosworth-new-islamic-dynasties'));
    expect(jiaIssue).toBeDefined();
    expect(jiaIssue?.level).toBe('error');
  });
});
