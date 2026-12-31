/**
 * TR-97 课程门禁（DESIGN §18、TASKS 3.6）：
 * 正例——仓库内全部课程 0 error，第一课 1111 的引文、年份、题目与地图说明锁定；
 * 负例——引文改一字、revid 不符、未冻结页、年份越出滑杆、题目答案不唯一、「」短引不在所引引文内等各自报错。
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import {
  checkLesson,
  defaultLessonContext,
  loadLessons,
  resolveLessonRawPath,
  stripConversionMarkup,
} from '../../scripts/lib/lessons';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../..');
const lessonFile = 'data-src/lessons/liao-song-xia-1111.yaml';
const { context } = defaultLessonContext(repo);

function lesson(): Record<string, unknown> {
  return parse(readFileSync(join(repo, lessonFile), 'utf8')) as Record<string, unknown>;
}

function messages(data: unknown): string[] {
  return checkLesson(data, lessonFile, context).map((issue) => `${issue.path} ${issue.message}`);
}

type Mutable = Record<string, unknown> & {
  citations: Record<string, unknown>[];
  quiz: Record<string, unknown>[];
  paragraphs: Record<string, unknown>[];
};

describe('lessons gate (TR-97)', () => {
  it('all lessons in data-src/lessons pass with 0 errors', () => {
    const { lessons, issues } = loadLessons(repo);
    expect(issues.filter((issue) => issue.level === 'error')).toEqual([]);
    expect(lessons.map((item) => item.id)).toContain('liao-song-xia-1111');
  });

  it('lesson 1111: year, map note, three questions with unique answers', () => {
    const data = lesson() as Mutable;
    expect(data.t).toBe(1111);
    expect(data.aiGenerated).toBe(true);
    expect(String(data.mapNote)).toContain('图上疆域取自谭图 1111 年图幅');
    expect(data.quiz.map((item) => item.kind)).toEqual([
      'which-regime',
      'name-at-time',
      'scrub-to-year',
    ]);
    const [q1, q2, q3] = data.quiz;
    expect((q1.options as string[])[q1.answer as number]).toBe('辽');
    expect(q2.accept).toEqual(['贞观', '貞觀']);
    expect(q3.answer).toBe(1114);
    expect(q3.tolerance).toBe(0);
  });

  it('every citation quote occurs verbatim in its frozen page (after stripping -{x}-)', () => {
    const data = lesson() as Mutable;
    expect(data.citations.length).toBeGreaterThanOrEqual(10);
    for (const citation of data.citations) {
      const locator = citation.locator as { book: string; page: string; textBasis: string };
      const raw = readFileSync(resolveLessonRawPath(context, locator.book, locator.page), 'utf8');
      expect(stripConversionMarkup(raw)).toContain(citation.quote as string);
      const pinned = context.pinned.get(`${locator.book}\u0000${locator.page}`);
      expect(locator.textBasis).toBe(`wikisource@${pinned?.revid}`);
    }
  });

  it('stripConversionMarkup only removes -{x}- markers', () => {
    expect(stripConversionMarkup('甲-{乙}-丙')).toBe('甲乙丙');
    expect(stripConversionMarkup('甲{乙}丙')).toBe('甲{乙}丙');
  });

  it('fails when a quote differs by one character', () => {
    const data = lesson() as Mutable;
    data.citations[0].quote = String(data.citations[0].quote).replace('鉤', '钩');
    expect(messages(data).some((line) => line.includes('未在冻结原文中逐字出现'))).toBe(true);
  });

  it('fails when the revid differs from the pinned revision', () => {
    const data = lesson() as Mutable;
    (data.citations[0].locator as Record<string, unknown>).textBasis = 'wikisource@1';
    expect(messages(data).some((line) => line.includes('revid 与冻结不一致'))).toBe(true);
  });

  it('fails when the page is not frozen', () => {
    const data = lesson() as Mutable;
    (data.citations[0].locator as Record<string, unknown>).page = '卷99';
    expect(messages(data).some((line) => line.includes('未冻结'))).toBe(true);
  });

  it('fails when the lesson year or scrub answer is outside the slider range 907–1368', () => {
    const early = lesson() as Mutable;
    early.t = 906;
    expect(messages(early).some((line) => line.startsWith('$.t '))).toBe(true);
    const late = lesson() as Mutable;
    late.quiz[2].answer = 1369;
    expect(messages(late).some((line) => line.startsWith('$.quiz[2].answer'))).toBe(true);
  });

  it('fails when a question has no single correct answer', () => {
    const outOfRange = lesson() as Mutable;
    outOfRange.quiz[0].answer = 4;
    expect(messages(outOfRange).some((line) => line.startsWith('$.quiz[0].answer'))).toBe(true);

    const duplicate = lesson() as Mutable;
    duplicate.quiz[0].options = ['北宋', '遼', '辽', '金'];
    expect(messages(duplicate).some((line) => line.includes('答案不唯一'))).toBe(true);

    const twoNames = lesson() as Mutable;
    twoNames.quiz[1].accept = ['贞观', '天庆'];
    expect(messages(twoNames).some((line) => line.includes('只有一个答案'))).toBe(true);

    const badTolerance = lesson() as Mutable;
    badTolerance.quiz[2].tolerance = -1;
    expect(messages(badTolerance).some((line) => line.startsWith('$.quiz[2].tolerance'))).toBe(
      true,
    );

    const badKind = lesson() as Mutable;
    badKind.quiz[0].kind = 'pick-on-map';
    expect(messages(badKind).some((line) => line.startsWith('$.quiz[0].kind'))).toBe(true);
  });

  it('fails when an inline 「」 quote is not inside the cited quotes', () => {
    const data = lesson() as Mutable;
    data.paragraphs[0].text = `${String(data.paragraphs[0].text)}「靖康元年」`;
    expect(messages(data).some((line) => line.includes('「靖康元年」不在本段所引引文之内'))).toBe(
      true,
    );
  });

  it('fails on unknown cite keys, unused citations and a missing aiGenerated flag', () => {
    const unknown = lesson() as Mutable;
    unknown.paragraphs[0].cites = ['no-such-key'];
    const lines = messages(unknown);
    expect(lines.some((line) => line.includes('不存在的引文 key'))).toBe(true);
    expect(lines.some((line) => line.includes('引文未被任何叙事段或题目引用'))).toBe(true);

    const unlabeled = lesson() as Mutable;
    delete unlabeled.aiGenerated;
    expect(messages(unlabeled).some((line) => line.startsWith('$.aiGenerated'))).toBe(true);
  });

  it('fails when the id does not match the file name', () => {
    const data = lesson() as Mutable;
    data.id = 'other';
    expect(messages(data).some((line) => line.startsWith('$.id'))).toBe(true);
  });
});

/**
 * TR-98：第二课「1142 绍兴和议：宋金划淮」、第三课「1234 蔡州：金亡」。
 * 锁年份、镜头、三题答案、引文逐字与 revid / sha256、日期出入的讲解，以及课程按年份排序。
 */
type LessonDoc = Mutable & { t: number; camera: { center: [number, number]; zoom: number } };

function load(file: string): LessonDoc {
  return parse(readFileSync(join(repo, file), 'utf8')) as LessonDoc;
}

const lesson1142File = 'data-src/lessons/song-jin-1142.yaml';
const lesson1234File = 'data-src/lessons/caizhou-jin-1234.yaml';
const lesson1279File = 'data-src/lessons/yashan-song-1279.yaml';
const lesson1004File = 'data-src/lessons/chanyuan-1004.yaml';
const lesson960File = 'data-src/lessons/chenqiao-960.yaml';
const lesson1127File = 'data-src/lessons/jingkang-1127.yaml';
const lesson1161File = 'data-src/lessons/caishi-1161.yaml';
const lesson1165File = 'data-src/lessons/longxing-1165.yaml';
const lesson1208File = 'data-src/lessons/jiading-1208.yaml';
const lesson1276File = 'data-src/lessons/linan-1276.yaml';
const lesson1125File = 'data-src/lessons/mieliao-1125.yaml';
const lesson1215File = 'data-src/lessons/zhongdu-1215.yaml';
const lesson1227File = 'data-src/lessons/xia-1227.yaml';
const allLessonFiles = [
  lesson960File,
  lesson1004File,
  'data-src/lessons/liao-song-xia-1111.yaml',
  lesson1125File,
  lesson1127File,
  lesson1142File,
  lesson1161File,
  lesson1165File,
  lesson1208File,
  lesson1215File,
  lesson1227File,
  lesson1234File,
  lesson1276File,
  lesson1279File,
];

describe('lessons gate (TR-98: 1142 绍兴和议, 1234 蔡州金亡)', () => {
  it('ships all fifteen lessons in order 907 → 960 → … → 1279 (TR-169)', () => {
    const { lessons, issues } = loadLessons(repo);
    expect(issues.filter((issue) => issue.level === 'error')).toEqual([]);
    expect(lessons.map((item) => [item.t, item.id])).toEqual([
      [907, 'five-dynasties-to-yuan'],
      [960, 'chenqiao-960'],
      [1004, 'chanyuan-1004'],
      [1111, 'liao-song-xia-1111'],
      [1125, 'mieliao-1125'],
      [1127, 'jingkang-1127'],
      [1142, 'song-jin-1142'],
      [1161, 'caishi-1161'],
      [1165, 'longxing-1165'],
      [1208, 'jiading-1208'],
      [1215, 'zhongdu-1215'],
      [1227, 'xia-1227'],
      [1234, 'caizhou-jin-1234'],
      [1276, 'linan-1276'],
      [1279, 'yashan-song-1279'],
    ]);
  });

  it('lesson 1142: year, camera on the 淮河–秦岭 line, 3–4 paragraphs, three answers', () => {
    const data = load(lesson1142File);
    expect(data.id).toBe('song-jin-1142');
    expect(data.title).toBe('1142 绍兴和议：宋金划淮');
    expect(data.t).toBe(1142);
    expect(data.aiGenerated).toBe(true);
    const [lng, lat] = data.camera.center;
    expect(lng).toBeGreaterThanOrEqual(106);
    expect(lng).toBeLessThanOrEqual(120);
    expect(lat).toBeGreaterThanOrEqual(31.5);
    expect(lat).toBeLessThanOrEqual(34.5);
    expect(data.paragraphs.length).toBeGreaterThanOrEqual(3);
    expect(data.paragraphs.length).toBeLessThanOrEqual(4);
    expect(String(data.mapNote)).toContain('不是 1142 年的实测图幅');
    expect(data.quiz.map((item) => item.kind)).toEqual([
      'which-regime',
      'name-at-time',
      'scrub-to-year',
    ]);
    const [q1, q2, q3] = data.quiz;
    expect((q1.options as string[])[q1.answer as number]).toBe('金');
    expect(q2.accept).toEqual(['淮']);
    expect(q3.answer).toBe(1141);
    expect(q3.tolerance).toBe(0);
    // 宋史系和议成于绍兴十一年（1141），金史系受誓、册封于皇统二年（1142）：讲解须写明两说。
    expect(String(q3.explanation)).toContain('1141');
    expect(String(q3.explanation)).toContain('皇统二年（1142）');
  });

  it('lesson 1142: tribute amounts and the 大散关 border are quoted, not paraphrased', () => {
    const data = load(lesson1142File);
    const byKey = new Map(data.citations.map((item) => [item.key, String(item.quote)]));
    expect(byKey.get('song29-heyicheng')).toContain('歲奉銀二十五萬兩、絹二十五萬匹');
    expect(byKey.get('jin4-caoxun')).toContain('歲幣銀、絹二十五萬兩、匹');
    expect(byKey.get('song30-sanguan')).toContain('以大散關為界');
    expect(byKey.get('jin4-chensong')).toContain('以臣宋告中外');
    expect(byKey.get('yaolu142-huajiang')).toContain('淮水中流');
  });

  it('lesson 1234: year, camera on 蔡州, 3–4 paragraphs, three answers, date conflicts explained', () => {
    const data = load(lesson1234File);
    expect(data.id).toBe('caizhou-jin-1234');
    expect(data.title).toBe('1234 蔡州：金亡');
    expect(data.t).toBe(1234);
    expect(data.aiGenerated).toBe(true);
    const [lng, lat] = data.camera.center;
    expect(Math.abs(lng - 114.4)).toBeLessThanOrEqual(1);
    expect(Math.abs(lat - 33.0)).toBeLessThanOrEqual(1);
    expect(data.paragraphs.length).toBeGreaterThanOrEqual(3);
    expect(data.paragraphs.length).toBeLessThanOrEqual(4);
    expect(String(data.mapNote)).toContain('金已亡，本年不画金');
    const [q1, q2, q3] = data.quiz;
    expect(data.quiz.map((item) => item.kind)).toEqual([
      'which-regime',
      'name-at-time',
      'scrub-to-year',
    ]);
    expect((q1.options as string[])[q1.answer as number]).toBe('蒙古（大元）');
    expect(q2.accept).toEqual(['承麟']);
    expect(q3.answer).toBe(1233);
    expect(q3.tolerance).toBe(0);
    // 宋史把奔蔡概括在绍定五年（1232）十二月、把宋军合围系在冬十月，与金史 / 元史不同：讲解须注明。
    expect(String(q3.explanation)).toContain('绍定五年（1232）');
    expect(String(q1.explanation)).toContain('冬十月');
  });

  it('every citation of every lesson occurs verbatim in its frozen page with the pinned revid and sha256', () => {
    for (const file of allLessonFiles) {
      const data = load(file);
      for (const citation of data.citations) {
        const locator = citation.locator as { book: string; page: string; textBasis: string };
        const raw = readFileSync(resolveLessonRawPath(context, locator.book, locator.page), 'utf8');
        expect(stripConversionMarkup(raw)).toContain(citation.quote as string);
        const pinned = context.pinned.get(`${locator.book}\u0000${locator.page}`);
        expect(pinned?.sha256, `${file} ${locator.book}/${locator.page}`).toMatch(/^[0-9a-f]{64}$/);
        expect(locator.textBasis).toBe(`wikisource@${pinned?.revid}`);
      }
    }
  });

  it('new freeze: 建炎以来系年要录 卷142 is pinned (revid 2330118 + sha256)', () => {
    expect(context.pinned.get('建炎以来系年要录\u0000卷142')).toEqual({
      revid: 2330118,
      sha256: '96235dc5852c51079d4ba961345a54cef291bec4eb0469835cc239413abf4001',
    });
  });

  it('negative cases on the new lessons: a changed character or a wrong revid is caught', () => {
    const changed = load(lesson1142File);
    const yaolu = changed.citations.find((item) => item.key === 'yaolu142-suigong');
    if (!yaolu) throw new Error('missing yaolu142-suigong');
    yaolu.quote = String(yaolu.quote).replace('泗州', '楚州');
    expect(
      checkLesson(changed, lesson1142File, context).some((issue) =>
        issue.message.includes('未在冻结原文中逐字出现'),
      ),
    ).toBe(true);

    const wrongRevid = load(lesson1234File);
    (wrongRevid.citations[0].locator as Record<string, unknown>).textBasis = 'wikisource@2432701';
    expect(
      checkLesson(wrongRevid, lesson1234File, context).some((issue) =>
        issue.message.includes('revid 与冻结不一致'),
      ),
    ).toBe(true);

    const badInline = load(lesson1234File);
    badInline.paragraphs[2].text = `${String(badInline.paragraphs[2].text)}「承麟即位于汴京」`;
    expect(
      checkLesson(badInline, lesson1234File, context).some((issue) =>
        issue.message.includes('不在本段所引引文之内'),
      ),
    ).toBe(true);
  });
});

/**
 * TR-99：第四课「1279 崖山：宋亡」。
 * 锁年份、镜头（崖山 / 新会）、三题答案、日期出入的讲解、新冻结页（宋史卷451、元史卷156），
 * 以及课程只讲崖山、不加都城点或地名点。
 */
describe('lessons gate (TR-99: 1279 崖山宋亡)', () => {
  it('lesson 1279: year, camera on 崖山 / 新会, 3–4 paragraphs, three answers', () => {
    const data = load(lesson1279File);
    expect(data.id).toBe('yashan-song-1279');
    expect(data.title).toBe('1279 崖山：宋亡');
    expect(data.t).toBe(1279);
    expect(data.aiGenerated).toBe(true);
    const [lng, lat] = data.camera.center;
    expect(Math.abs(lng - 113.05)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(lat - 22.35)).toBeLessThanOrEqual(0.5);
    expect(data.paragraphs.length).toBeGreaterThanOrEqual(3);
    expect(data.paragraphs.length).toBeLessThanOrEqual(4);
    expect(String(data.mapNote)).toContain('不是 1279 年的实测图幅');
    expect(String(data.mapNote)).toContain('图上没有标点');
    expect(data.quiz.map((item) => item.kind)).toEqual([
      'which-regime',
      'name-at-time',
      'scrub-to-year',
    ]);
    const [q1, q2, q3] = data.quiz;
    expect((q1.options as string[])[q1.answer as number]).toBe('元');
    expect(q2.accept).toEqual(['陆秀夫', '陸秀夫']);
    expect(q3.answer).toBe(1276);
    expect(q3.tolerance).toBe(0);
  });

  it('lesson 1279: the key events are quoted from the official histories, not paraphrased', () => {
    const data = load(lesson1279File);
    const byKey = new Map(data.citations.map((item) => [item.key, String(item.quote)]));
    expect(byKey.get('song47-gaoting')).toContain('上傳國璽降');
    expect(byKey.get('song47-lishi')).toContain('立昰于福州');
    expect(byKey.get('song47-xiju')).toContain('昺徙居崖山');
    expect(byKey.get('song47-fuhai')).toContain('乃負昺投海中');
    expect(byKey.get('song451-fuhai')).toContain('即負王赴海死');
    expect(byKey.get('song47-songwang')).toContain('宋遂亡');
    expect(byKey.get('yuan156-fushui')).toContain('嶺海悉平');
  });

  it('lesson 1279: date conflicts between 宋史 and 元史 are explained in the text', () => {
    const data = load(lesson1279File);
    // 祥曦殿上表：宋史辛丑、元史庚子；崖山决战：宋史二王纪癸未、元史张弘范传「明日」（甲申）。
    expect(String(data.paragraphs[0].text)).toContain('二月庚子');
    expect(String(data.paragraphs[0].text)).toContain('辛丑');
    expect(String(data.paragraphs[3].text)).toContain('二月癸未');
    expect(String(data.paragraphs[3].text)).toContain('「明日」');
  });

  it('new freezes: 宋史 卷451 and 元史 卷156 are pinned (revid + sha256)', () => {
    expect(context.pinned.get('宋史\u0000卷451')).toEqual({
      revid: 1491442,
      sha256: '706b1a8b0afc6d5e194b0733d036435e194884cb4502c54f8e54d44a9c87dd78',
    });
    expect(context.pinned.get('元史\u0000卷156')).toEqual({
      revid: 2277334,
      sha256: '590fd34a2270d1c605853080ccd827b10a25e9c975d3c575d6701b819fa59a97',
    });
  });

  it('lesson only: no 崖山 capital point or place point is added', () => {
    for (const file of [
      'data-src/regimes/territory/capitals.yaml',
      'data-src/regimes/territory/places.yaml',
    ]) {
      const text = readFileSync(join(repo, file), 'utf8');
      expect(text.includes('崖山') || text.includes('厓山'), file).toBe(false);
    }
  });

  it('negative cases on lesson 1279: a changed character or an inline quote not in the citations is caught', () => {
    const changed = load(lesson1279File);
    const fuhai = changed.citations.find((item) => item.key === 'song451-fuhai');
    if (!fuhai) throw new Error('missing song451-fuhai');
    fuhai.quote = String(fuhai.quote).replace('四十四', '四十三');
    expect(
      checkLesson(changed, lesson1279File, context).some((issue) =>
        issue.message.includes('未在冻结原文中逐字出现'),
      ),
    ).toBe(true);

    const badInline = load(lesson1279File);
    badInline.paragraphs[1].text = `${String(badInline.paragraphs[1].text)}「帝昺即位于福州」`;
    expect(
      checkLesson(badInline, lesson1279File, context).some((issue) =>
        issue.message.includes('不在本段所引引文之内'),
      ),
    ).toBe(true);
  });
});

/**
 * TR-102：第五课「1004 澶渊之盟」。
 * 锁年份、镜头（澶州一带）、三题答案、两史出入的讲解、新冻结页（宋史卷007），以及不加澶州点。
 */
describe('lessons gate (TR-102: 1004 澶渊之盟)', () => {
  it('lesson 1004: year, camera on 澶州, 3–4 paragraphs, three answers', () => {
    const data = load(lesson1004File);
    expect(data.id).toBe('chanyuan-1004');
    expect(data.title).toBe('1004 澶渊之盟');
    expect(data.t).toBe(1004);
    expect(data.aiGenerated).toBe(true);
    const [lng, lat] = data.camera.center;
    expect(Math.abs(lng - 115.0)).toBeLessThanOrEqual(1);
    expect(Math.abs(lat - 36.0)).toBeLessThanOrEqual(1);
    expect(data.paragraphs.length).toBeGreaterThanOrEqual(3);
    expect(data.paragraphs.length).toBeLessThanOrEqual(4);
    expect(String(data.mapNote)).toContain('不是 1004 年的实测图幅');
    expect(String(data.mapNote)).toContain('图上没有标点');
    expect(data.quiz.map((item) => item.kind)).toEqual([
      'which-regime',
      'name-at-time',
      'scrub-to-year',
    ]);
    const [q1, q2, q3] = data.quiz;
    expect((q1.options as string[])[q1.answer as number]).toBe('宋');
    expect(q2.accept).toEqual(['曹利用']);
    expect(q3.answer).toBe(1005);
    expect(q3.tolerance).toBe(0);
  });

  it('lesson 1004: the oath, the tribute and the 澶州 events are quoted, not paraphrased', () => {
    const data = load(lesson1004File);
    const byKey = new Map(data.citations.map((item) => [item.key, String(item.quote)]));
    expect(byKey.get('liao14-suishu')).toContain('願歲輸銀十萬兩，絹二十萬匹');
    expect(byKey.get('song7-cichan')).toContain('帝次澶州');
    expect(byKey.get('song7-shishu')).toContain('契丹使丁振以誓書來');
    expect(byKey.get('liao14-chanyuan')).toContain('蕭撻凜中伏弩死');
    expect(byKey.get('song7-tanlan')).toContain('俄中伏弩死');
    expect(byKey.get('liao14-suibi')).toContain('宋歲幣始至');
  });

  it('lesson 1004: conflicts between 宋史 and 辽史 are explained in the text', () => {
    const data = load(lesson1004File);
    const text = data.paragraphs.map((item) => String(item.text));
    // 瀛州：辽史十月丙戌、宋史十一月；挞览之死：辽史壬申、宋史甲戌之后丙子之前；谁先求和两说；银绢数目只见辽史。
    expect(text[0]).toContain('十月丙戌');
    expect(text[0]).toContain('十一月');
    expect(text[1]).toContain('壬申');
    expect(text[1]).toContain('甲戌之后、丙子之前');
    expect(text[1]).toContain('公历 1005 年 1 月');
    expect(text[2]).toContain('不判定哪一方先开口');
    expect(text[3]).toContain('数目只见于《辽史》');
  });

  it('new freeze: 宋史 卷007 is pinned (revid 7908329 + sha256)', () => {
    expect(context.pinned.get('宋史\u0000卷007')).toEqual({
      revid: 7908329,
      sha256: '63f0dd610680e2a04b4efe526c63cc0c6d36c0867e85b961031d75243014b05b',
    });
  });

  it('lesson only: no 澶州 / 澶渊 capital point or place point is added', () => {
    for (const file of [
      'data-src/regimes/territory/capitals.yaml',
      'data-src/regimes/territory/places.yaml',
    ]) {
      const text = readFileSync(join(repo, file), 'utf8');
      expect(text.includes('澶州') || text.includes('澶淵') || text.includes('澶渊'), file).toBe(
        false,
      );
    }
  });

  it('negative cases on lesson 1004: a changed amount or an inline quote not in the citations is caught', () => {
    const changed = load(lesson1004File);
    const suishu = changed.citations.find((item) => item.key === 'liao14-suishu');
    if (!suishu) throw new Error('missing liao14-suishu');
    suishu.quote = String(suishu.quote).replace('十萬兩', '二十萬兩');
    expect(
      checkLesson(changed, lesson1004File, context).some((issue) =>
        issue.message.includes('未在冻结原文中逐字出现'),
      ),
    ).toBe(true);

    const badInline = load(lesson1004File);
    badInline.paragraphs[3].text = `${String(badInline.paragraphs[3].text)}「岁输银三十万两」`;
    expect(
      checkLesson(badInline, lesson1004File, context).some((issue) =>
        issue.message.includes('不在本段所引引文之内'),
      ),
    ).toBe(true);
  });
});

describe('lessons gate (TR-103: 960 陈桥兵变与北宋建立)', () => {
  it('locks the founding year, three question kinds/answers, no map point and the distinction from unification', () => {
    const data = load(lesson960File);
    expect([data.id, data.title, data.t, data.aiGenerated]).toEqual([
      'chenqiao-960',
      '960 陈桥兵变与北宋建立',
      960,
      true,
    ]);
    expect(data.paragraphs).toHaveLength(4);
    expect(data.quiz.map((q) => q.kind)).toEqual(['which-regime', 'name-at-time', 'scrub-to-year']);
    const [q1, q2, q3] = data.quiz;
    expect((q1.options as string[])[q1.answer as number]).toBe('宋');
    expect(q2.accept).toEqual(['赵匡胤', '趙匡胤']);
    expect([q3.answer, q3.tolerance]).toEqual([979, 0]);
    expect(String(data.summary)).toContain('建国不等于统一');
    expect(String(data.mapNote)).toContain('不是 960 年的实测图幅');
    expect(String(data.mapNote)).toContain('图上没有新增标点');
    expect(String(data.paragraphs[2].text)).toContain('不能理解为此时已经控制天下');
    expect(String(data.paragraphs[3].text)).toContain('不能提前放到 960 年');
    expect(String(data.paragraphs[3].text)).toContain('辽仍然存在');
    expect(String(q3.explanation)).toContain('答案不是 960');
  });

  it('only uses already-frozen official histories, with yellow clothes and later conquests quoted exactly', () => {
    const data = load(lesson960File);
    expect(
      data.citations.every((c) => ['宋史', '辽史'].includes((c.locator as { book: string }).book)),
    ).toBe(true);
    const byKey = new Map(data.citations.map((c) => [c.key, String(c.quote)]));
    expect(byKey.get('song1-huangyi')).toContain('有以黃衣加太祖身');
    expect(byKey.get('song1-guohao')).toContain('定有天下之號曰宋');
    expect(byKey.get('song1-nantang')).toBe('戊申，賜書南唐。');
    expect(byKey.get('song3-jiangnan')).toContain('江南平');
    expect(byKey.get('song4-beihan')).toContain('繼元降，北漢平');
    expect(String(data.paragraphs[1].text)).toContain('原文写的是黄衣');
  });

  it('rejects an invented quote, wrong revid, and an unsupported inline unification claim', () => {
    const invented = load(lesson960File);
    invented.citations.find((c) => c.key === 'song1-huangyi')!.quote = '有以黃袍加太祖身';
    expect(
      checkLesson(invented, lesson960File, context).some((i) =>
        i.message.includes('未在冻结原文中逐字出现'),
      ),
    ).toBe(true);
    const wrongRevid = load(lesson960File);
    (wrongRevid.citations[0].locator as Record<string, unknown>).textBasis = 'wikisource@1';
    expect(
      checkLesson(wrongRevid, lesson960File, context).some((i) =>
        i.message.includes('revid 与冻结不一致'),
      ),
    ).toBe(true);
    const unsupported = load(lesson960File);
    unsupported.paragraphs[2].text += '「建隆元年尽平天下」';
    expect(
      checkLesson(unsupported, lesson960File, context).some((i) =>
        i.message.includes('不在本段所引引文之内'),
      ),
    ).toBe(true);
  });
});

describe('TR109 960 citations do not misdate the 1004 southern campaign', () => {
  it('removes the mismatched reference only from 960, preserving narrative conclusions and the valid 1004 use', () => {
    const data = load(lesson960File);
    expect(data.citations.some((c) => c.key === 'liao14-nanfa')).toBe(false);
    expect(data.paragraphs.some((p) => (p.cites as string[]).includes('liao14-nanfa'))).toBe(false);
    expect(String(data.paragraphs[3].text)).toContain('辽仍然存在');
    expect(load(lesson1004File).citations.some((c) => c.key === 'liao14-nanfa')).toBe(true);
    const wrongReference = load(lesson960File);
    (wrongReference.paragraphs[3].cites as string[]).push('liao14-nanfa');
    expect(
      checkLesson(wrongReference, lesson960File, context).some((i) =>
        i.message.includes('引用了不存在的引文 key'),
      ),
    ).toBe(true);
  });
});

describe('lessons gate (TR-112: 1127 靖康之变)', () => {
  it('lesson 1127: year, camera on 开封, 3–4 paragraphs, three answers, chronology explained', () => {
    const data = load(lesson1127File);
    expect(data.id).toBe('jingkang-1127');
    expect(data.title).toBe('1127 靖康之变：开封城破与北宋灭亡');
    expect(data.t).toBe(1127);
    expect(data.aiGenerated).toBe(true);
    const [lng, lat] = data.camera.center;
    expect(Math.abs(lng - 114.3)).toBeLessThanOrEqual(1);
    expect(Math.abs(lat - 34.8)).toBeLessThanOrEqual(1);
    expect(data.paragraphs.length).toBeGreaterThanOrEqual(3);
    expect(data.paragraphs.length).toBeLessThanOrEqual(4);
    expect(String(data.mapNote)).toContain('唯一仍标缺的北宋年');
    expect(String(data.mapNote)).toContain('不借面');
    expect(String(data.mapNote)).toContain('不是 1127 年的实测图幅');
    expect(String(data.mapNote)).toContain('借 1111 谭图（非本年实测）');
    expect(String(data.summary)).not.toMatch(/统一天下|重新统一了/);
    expect(data.quiz.map((item) => item.kind)).toEqual([
      'which-regime',
      'name-at-time',
      'scrub-to-year',
    ]);
    const [q1, q2, q3] = data.quiz;
    expect((q1.options as string[])[q1.answer as number]).toBe('南宋');
    expect(String(q1.explanation)).toContain('不是天下重新统一');
    expect(q2.accept).toEqual(['楚']);
    expect(q3.answer).toBe(1127);
    expect(q3.tolerance).toBe(0);
    expect(String(q3.explanation)).toContain('靖康元年');
    expect(String(q3.explanation)).toContain('1126');
    expect(String(q3.explanation)).toContain('不是靖康二年');
  });

  it('lesson 1127: city fall, captivity and accession are quoted from already-frozen pages', () => {
    const data = load(lesson1127File);
    const byKey = new Map(data.citations.map((item) => [item.key, String(item.quote)]));
    expect(byKey.get('song23-xian')).toContain('京城陷');
    expect(byKey.get('jin3-kepian')).toContain('克汴城');
    expect(byKey.get('song23-beiguei')).toContain('金人以帝及皇后、皇太子北歸');
    expect(byKey.get('song23-nanjing')).toContain('康王即位于南京');
    expect(byKey.get('song24-jiwei')).toContain('改元建炎');
    expect(byKey.get('jin3-guide')).toContain('即位于歸德');
    expect(byKey.get('song24-danchu')).toContain('稱大楚');
    const bases = new Set(
      data.citations.map((item) => (item.locator as { textBasis: string }).textBasis),
    );
    expect(bases).toEqual(
      new Set([
        'wikisource@2630041',
        'wikisource@7908325',
        'wikisource@2432693',
        'wikisource@2170913',
      ]),
    );
  });
});

describe('lessons gate (TR-113: 1161 采石之战)', () => {
  it('lesson 1161: year, camera on 采石 / 长江, 3–4 paragraphs, three answers, chronology explained', () => {
    const data = load(lesson1161File);
    expect(data.id).toBe('caishi-1161');
    expect(data.title).toBe('1161 采石之战：完颜亮南侵失败');
    expect(data.t).toBe(1161);
    expect(data.aiGenerated).toBe(true);
    const [lng, lat] = data.camera.center;
    expect(Math.abs(lng - 118.5)).toBeLessThanOrEqual(1);
    expect(Math.abs(lat - 31.8)).toBeLessThanOrEqual(1);
    expect(data.paragraphs.length).toBeGreaterThanOrEqual(3);
    expect(data.paragraphs.length).toBeLessThanOrEqual(4);
    expect(String(data.mapNote)).toContain('不是 1161 年的实测图幅');
    expect(String(data.mapNote)).toContain('借 1111 谭图（非本年实测）');
    expect(String(data.mapNote)).toContain('1161–1164');
    expect(String(data.mapNote)).toContain('按失守口径未画的面');
    expect(String(data.summary)).not.toMatch(/疆域大定|隆兴和议完成|重新划定疆域/);
    expect(data.quiz.map((item) => item.kind)).toEqual([
      'which-regime',
      'name-at-time',
      'scrub-to-year',
    ]);
    const [q1, q2, q3] = data.quiz;
    expect((q1.options as string[])[q1.answer as number]).toBe('南宋');
    expect(String(q1.explanation)).toContain('不等于宋金疆域就此大定');
    expect(q2.accept).toEqual(['虞允文']);
    expect(q3.answer).toBe(1161);
    expect(q3.tolerance).toBe(0);
    expect(String(q3.explanation)).toContain('绍兴三十一年');
    expect(String(q3.explanation)).toContain('不能拖到数年后（1165 年）的隆兴和议');
  });

  it('lesson 1161: invasion, Caishi, accession and Liang’s death are quoted from already-frozen pages', () => {
    const data = load(lesson1161File);
    const byKey = new Map(data.citations.map((item) => [item.key, String(item.quote)]));
    expect(byKey.get('song32-caishi')).toContain('東採石');
    expect(byKey.get('song32-caishi')).toContain('虞允文');
    expect(byKey.get('song32-shi')).toContain('揚州龜山寺');
    expect(byKey.get('jin5-yushi')).toContain('瓜洲渡');
    expect(byKey.get('jin5-liaoyang')).toContain('即位于遼陽');
    expect(byKey.get('jin6-dading')).toContain('改元大定');
    expect(byKey.get('song32-gewang')).toContain('葛王褒');
    const bases = new Set(
      data.citations.map((item) => (item.locator as { textBasis: string }).textBasis),
    );
    expect(bases).toEqual(
      new Set(['wikisource@2315065', 'wikisource@8738104', 'wikisource@2432736']),
    );
  });
});

describe('lessons gate (TR-114: 1165 隆兴和议)', () => {
  it('lesson 1165: year, camera on 淮海 / 符离, 3–4 paragraphs, three answers, chronology explained', () => {
    const data = load(lesson1165File);
    expect(data.id).toBe('longxing-1165');
    expect(data.title).toBe('1165 隆兴和议：叔侄之国');
    expect(data.t).toBe(1165);
    expect(data.aiGenerated).toBe(true);
    const [lng, lat] = data.camera.center;
    expect(Math.abs(lng - 117.8)).toBeLessThanOrEqual(1);
    expect(Math.abs(lat - 33.6)).toBeLessThanOrEqual(1);
    expect(data.paragraphs.length).toBeGreaterThanOrEqual(3);
    expect(data.paragraphs.length).toBeLessThanOrEqual(4);
    expect(String(data.mapNote)).toContain('不是 1165 年的实测图幅');
    expect(String(data.mapNote)).toContain('借 1111 谭图（非本年实测）');
    expect(String(data.mapNote)).toContain('1165–1205');
    expect(String(data.mapNote)).toContain('恢复借图范围内的全部 183 面');
    expect(String(data.mapNote)).toContain('并不是按海、泗、唐、邓等和议条款重画');
    expect(String(data.summary)).toContain('不是疆域大定');
    expect(String(data.summary)).not.toMatch(/南宋建立|重新划定疆域/);
    expect(JSON.stringify(data)).not.toMatch(/淮汗|淮汉|淮漢/);
    expect(data.quiz.map((item) => item.kind)).toEqual([
      'which-regime',
      'name-at-time',
      'scrub-to-year',
    ]);
    const [q1, q2, q3] = data.quiz;
    expect((q1.options as string[])[q1.answer as number]).toBe('金');
    expect(q1.answer).toBe(1);
    expect(String(q1.explanation)).toContain('不等于本课地图已按海、泗、唐、邓等条款重画');
    expect(q2.accept).toEqual(['侄', '姪']);
    expect(q3.answer).toBe(1165);
    expect(q3.tolerance).toBe(0);
    expect(String(q3.explanation)).toContain('1165 年 1 月 14 日');
    expect(String(q3.explanation)).toContain('不是仍停留在 1164 年');
  });

  it('lesson 1165: treaty terms and Wei Qi letter are quoted from already-frozen pages', () => {
    const data = load(lesson1165File);
    const byKey = new Map(data.citations.map((item) => [item.key, String(item.quote)]));
    expect(byKey.get('song33-zhi')).toContain('得其要約');
    expect(byKey.get('song33-zhi')).toContain('叔侄之國');
    expect(byKey.get('song33-zhi')).toContain('地界如紹興之時');
    expect(byKey.get('song33-fuli')).toContain('符離');
    expect(byKey.get('jin6-weishu')).toContain('侄宋皇帝');
    expect(byKey.get('jin6-weishu')).toContain('歲幣二十萬');
    expect(byKey.get('song32-yihe')).toContain('持檄詣鎮江軍中議和');
    const bases = new Set(
      data.citations.map((item) => (item.locator as { textBasis: string }).textBasis),
    );
    expect(bases).toEqual(
      new Set(['wikisource@7908408', 'wikisource@2432736', 'wikisource@2315065']),
    );
  });
});

describe('lessons gate (TR-115: 1208 开禧北伐与嘉定和议)', () => {
  it('lesson 1208: year, camera on 两淮, 3–4 paragraphs, three answers, chronology explained', () => {
    const data = load(lesson1208File);
    expect(data.id).toBe('jiading-1208');
    expect(data.title).toBe('1208 开禧北伐与嘉定和议');
    expect(data.t).toBe(1208);
    expect(data.aiGenerated).toBe(true);
    const [lng, lat] = data.camera.center;
    expect(Math.abs(lng - 118.8)).toBeLessThanOrEqual(1);
    expect(Math.abs(lat - 32.9)).toBeLessThanOrEqual(1);
    expect(data.paragraphs.length).toBeGreaterThanOrEqual(3);
    expect(data.paragraphs.length).toBeLessThanOrEqual(4);
    expect(String(data.mapNote)).toContain('不是 1208 年的实测图幅');
    expect(String(data.mapNote)).toContain('借 1111 谭图（非本年实测）');
    expect(String(data.mapNote)).toContain('1206–1208');
    expect(String(data.mapNote)).toContain('不是按嘉定和议条款重画');
    expect(String(data.mapNote)).toContain('不要套借图标签');
    expect(String(data.summary)).toContain('不是疆域大定');
    expect(String(data.summary)).not.toMatch(/南宋建立|重新划定疆域/);
    const blob = JSON.stringify(data);
    expect(blob).not.toMatch(/开福|韩佪|韓佪|韩佴|韓佴|卷レ|卷ヲ/);
    expect(blob).toContain('韩侂胄');
    expect(data.quiz.map((item) => item.kind)).toEqual([
      'which-regime',
      'name-at-time',
      'scrub-to-year',
    ]);
    const [q1, q2, q3] = data.quiz;
    expect((q1.options as string[])[q1.answer as number]).toBe('南宋');
    expect(q1.answer).toBe(1);
    expect(q2.accept).toEqual(['韩侂胄', '韓侂冑']);
    expect(q3.answer).toBe(1208);
    expect(q3.tolerance).toBe(0);
    expect(String(q3.explanation)).toContain('1208 年 10 月 12 日');
    expect(String(q3.explanation)).toContain('下诏伐金');
  });

  it('lesson 1208: war, Wu Xi, Han and the peace are quoted from already-frozen pages', () => {
    const data = load(lesson1208File);
    const byKey = new Map(data.citations.map((item) => [item.key, String(item.quote)]));
    expect(byKey.get('song38-fajin')).toContain('下詔伐金');
    expect(byKey.get('song38-zhuwu')).toContain('共誅吳曦');
    expect(byKey.get('song38-zhuhan')).toContain('韓侂胄');
    expect(byKey.get('song38-zhuhan')).toContain('玉津園');
    expect(byKey.get('song39-hecheng')).toContain('詔以和議成諭天下');
    expect(byKey.get('song39-guihao')).toContain('金人歸濠州');
    expect(byKey.get('jin12-xuping')).toContain('以許宋平');
    expect(byKey.get('jin98-huajie')).toContain('自盱眙至唐、鄧畫界仍舊');
    const bases = new Set(
      data.citations.map((item) => (item.locator as { textBasis: string }).textBasis),
    );
    expect(bases).toEqual(
      new Set([
        'wikisource@2285218',
        'wikisource@7908412',
        'wikisource@2432653',
        'wikisource@2432732',
      ]),
    );
    for (const item of data.citations) {
      expect(String((item.locator as { page: string }).page)).not.toMatch(/レ|ヲ/);
    }
  });
});

describe('lessons gate (TR-116: 1276 临安降)', () => {
  it('lesson 1276: year, camera on 临安/两浙, 3–4 paragraphs, three answers, chronology explained', () => {
    const data = load(lesson1276File);
    expect(data.id).toBe('linan-1276');
    expect(data.title).toBe('1276 临安降');
    expect(data.t).toBe(1276);
    expect(data.aiGenerated).toBe(true);
    const [lng, lat] = data.camera.center;
    expect(Math.abs(lng - 120.17)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(lat - 30.27)).toBeLessThanOrEqual(0.5);
    expect(data.paragraphs.length).toBeGreaterThanOrEqual(3);
    expect(data.paragraphs.length).toBeLessThanOrEqual(4);
    expect(String(data.mapNote)).toContain('不是 1276 年的实测图幅');
    expect(String(data.mapNote)).toContain('借 1111 谭图（非本年实测）');
    expect(String(data.mapNote)).toContain('核心区收录 89 面');
    expect(String(data.mapNote)).toContain('收录 68 面');
    expect(String(data.mapNote)).toContain('不是按临安出降条款重画');
    expect(String(data.mapNote)).toContain('未另行增补和林、上都、大都');
    expect(String(data.summary)).toContain('不是疆域大定');
    expect(String(data.summary)).toContain('也不是统一');
    expect(String(data.summary)).not.toMatch(/南宋建立/);
    const blob = JSON.stringify(data);
    expect(blob).not.toMatch(/菠 t|苤 t|卷レ|卷ヲ/);
    expect(data.quiz.map((item) => item.kind)).toEqual([
      'which-regime',
      'name-at-time',
      'scrub-to-year',
    ]);
    const [q1, q2, q3] = data.quiz;
    expect((q1.options as string[])[q1.answer as number]).toBe('大元');
    expect(q1.answer).toBe(1);
    expect(q2.accept).toEqual(['瀛国公', '瀛國公']);
    expect(q3.answer).toBe(1276);
    expect(q3.tolerance).toBe(0);
    expect(String(q3.explanation)).toContain('1276 年 1 月 18 日');
    expect(String(q3.explanation)).toContain('1273');
    expect(String(q3.explanation)).toContain('1275');
    expect(String(q3.explanation)).toContain('1279');
    expect(String(q1.explanation)).toContain('不等于按出降条款重画了全部疆域');
  });

  it('lesson 1276: surrender, seal and later events are quoted from already-frozen pages', () => {
    const data = load(lesson1276File);
    const byKey = new Map(data.citations.map((item) => [item.key, String(item.quote)]));
    expect(byKey.get('song47-gaoting')).toContain('皋亭山');
    expect(byKey.get('song47-gaoting')).toContain('上傳國璽降');
    expect(byKey.get('song47-xuehao')).toContain('削去帝號');
    expect(byKey.get('song47-zhaoyu')).toContain('詔諭郡縣使降');
    expect(byKey.get('yuan8-xiangyang')).toContain('呂文煥以城降');
    expect(byKey.get('yuan8-dingjia')).toContain('大軍次丁家洲');
    expect(byKey.get('yuan9-yuxi')).toContain('齎傳國玉璽及降表詣軍前');
    expect(byKey.get('yuan9-yingguo')).toContain('封瀛國公');
    expect(byKey.get('song47-shangdu')).toContain('五月丙申，朝於上都');
    expect(byKey.get('song47-lishi')).toContain('改元景炎');
    const bases = new Set(
      data.citations.map((item) => (item.locator as { textBasis: string }).textBasis),
    );
    expect(bases).toEqual(
      new Set(['wikisource@2642866', 'wikisource@2307786', 'wikisource@1812917']),
    );
    for (const item of data.citations) {
      expect(String((item.locator as { page: string }).page)).toMatch(/^卷0(47|08|09)$/);
    }
  });
});

describe('lessons gate (TR-117: 1125 灭辽)', () => {
  it('lesson 1125: year, camera on 燕云/山西, 3–4 paragraphs, three answers, chronology explained', () => {
    const data = load(lesson1125File);
    expect(data.id).toBe('mieliao-1125');
    expect(data.title).toBe('1125 灭辽：天祚被俘');
    expect(data.t).toBe(1125);
    expect(data.aiGenerated).toBe(true);
    const [lng, lat] = data.camera.center;
    expect(Math.abs(lng - 114.8)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(lat - 39.8)).toBeLessThanOrEqual(0.5);
    expect(data.paragraphs.length).toBeGreaterThanOrEqual(3);
    expect(data.paragraphs.length).toBeLessThanOrEqual(4);
    expect(String(data.mapNote)).toContain('不是 1125 年的实测图幅');
    expect(String(data.mapNote)).toContain('借 1111 谭图（非本年实测）');
    expect(String(data.mapNote)).toContain('禁止回填');
    expect(String(data.mapNote)).toContain('不是按灭辽过程重画');
    expect(String(data.mapNote)).toContain('东京道两面');
    expect(String(data.mapNote)).toContain('上京道临潢附近一面');
    expect(String(data.mapNote)).toContain('中京道一面');
    expect(String(data.mapNote)).toContain('南京道一面自 1126 年起画');
    expect(String(data.mapNote)).toContain('西京道一面本年亦不画');
    expect(String(data.mapNote)).toContain('实画 4 面');
    expect(String(data.mapNote)).toContain('从 1127 年起');
    expect(String(data.summary)).toContain('不是统一');
    expect(String(data.summary)).toContain('也不是疆域大定');
    expect(String(data.summary)).not.toMatch(/南宋建立/);
    const blob = JSON.stringify(data);
    expect(blob).not.toMatch(/天禸|逸交|菠 t|苤 t|卷レ|卷ヲ/);
    expect(data.quiz.map((item) => item.kind)).toEqual([
      'which-regime',
      'name-at-time',
      'scrub-to-year',
    ]);
    const [q1, q2, q3] = data.quiz;
    expect((q1.options as string[])[q1.answer as number]).toBe('金');
    expect(q1.answer).toBe(1);
    expect(q2.accept).toEqual(['天祚']);
    expect(q3.answer).toBe(1125);
    expect(q3.tolerance).toBe(0);
    expect(String(q3.explanation)).toContain('1125');
    expect(String(q3.explanation)).toContain('1118');
    expect(String(q3.explanation)).toContain('1122');
    expect(String(q3.explanation)).toContain('1123');
    expect(String(q3.explanation)).toContain('1127');
    expect(String(q1.explanation)).toContain('这并非按灭辽过程重画的实测疆界');
    expect(String(q1.explanation)).toContain('燕山');
  });

  it('lesson 1125: capture, cession and earlier events are quoted from already-frozen pages', () => {
    const data = load(lesson1125File);
    const byKey = new Map(data.citations.map((item) => [item.key, String(item.quote)]));
    expect(byKey.get('liao30-suohuo')).toContain('應州新城東');
    expect(byKey.get('liao30-suohuo')).toContain('完顏婁室');
    expect(byKey.get('jin3-huozhu')).toContain('獲遼主于余睹穀');
    expect(byKey.get('jin3-huozhu')).not.toContain('天祚');
    expect(byKey.get('jin3-fengwang')).toContain('降封遼主爲海濱王詔中外');
    expect(byKey.get('liao30-haibin')).toContain('降封海濱王');
    expect(byKey.get('liao30-jianfu')).toContain('改保大二年為建福元年');
    expect(byKey.get('liao30-fen')).toContain('自此遼國分矣');
    expect(byKey.get('jin2-jiagong')).toContain('今當與宋夾攻');
    expect(byKey.get('jin2-fenyan')).toContain('分割所與燕京六州之地');
    expect(byKey.get('jin2-zhangjue')).toContain('改平州爲南京');
    expect(byKey.get('song22-jiagong')).toContain('金人來約夾攻');
    expect(byKey.get('song22-laigui')).toContain('燕京、涿、易、檀、順、景、薊州來歸');
    expect(byKey.get('song22-hanshou')).toContain('函其首送之');
    expect(byKey.get('liao29-saimeng')).toContain('與宋以塞盟');
    expect(byKey.get('liao29-baoda3')).toContain('仍稱保大三年');
    expect(byKey.get('liao29-aguda')).toContain('金主阿骨打死');
    const bases = new Set(
      data.citations.map((item) => (item.locator as { textBasis: string }).textBasis),
    );
    expect(bases).toEqual(
      new Set([
        'wikisource@7906448',
        'wikisource@2432693',
        'wikisource@8737798',
        'wikisource@7906191',
        'wikisource@2315056',
      ]),
    );
    for (const item of data.citations) {
      const page = String((item.locator as { page: string }).page);
      expect(page).toMatch(/^卷(2|3|29|30|022)$/);
      expect(page).not.toMatch(/^卷0(27|28|29|30)$/);
    }
  });
});

describe('lessons gate (TR-118: 1227 西夏亡)', () => {
  it('keeps the campaign, succession, surrender and fall separate, with three quiz kinds', () => {
    const data = load(lesson1227File);
    expect(checkLesson(data, lesson1227File, context)).toEqual([]);
    expect(data.id).toBe('xia-1227');
    expect(data.title).toBe('1227 西夏亡');
    expect(data.t).toBe(1227);
    expect(data.aiGenerated).toBe(true);
    expect(data.camera.center).toEqual([104.5, 38.2]);
    expect(data.paragraphs).toHaveLength(4);
    const text = JSON.stringify(data);
    expect(text).toContain('1226');
    expect(text).toContain('1227 年 7 月 15 日至 8 月 13 日');
    expect(text).toContain('不折中');
    expect(text).toContain('不是统一');
    expect(text).toContain('不是疆域大定');
    expect(text).toContain('不把德旺的献宗庙号移给睍');
    expect(text).not.toMatch(/天禸|逸交|南宋建立/);
    expect(data.quiz.map((q) => q.kind)).toEqual(['which-regime', 'name-at-time', 'scrub-to-year']);
    const [q1, q2, q3] = data.quiz;
    expect((q1.options as string[])[q1.answer as number]).toBe('南宋');
    expect(q1.answer).toBe(1);
    expect(q2.accept).toEqual(['睍']);
    expect(q3.answer).toBe(1227);
    expect(q3.tolerance).toBe(0);
    expect(String(q1.explanation)).toContain('不以暂无可靠依据的西夏缺面作答');
    const map = String(data.mapNote);
    for (const phrase of [
      '西夏 1207–1227',
      '缺面不表示无人或无主',
      '禁止回填',
      '南宋 175 面',
      '金 18 面',
      '蒙古／元 94 面',
      '后理 1 面',
      '1143–1253',
      '1111 谭图',
      '1142 谭图',
      '1208 谭图',
      '借 1142 谭图（非本年实测）',
      '不是 1227 年的实测图幅',
      '不是按灭夏过程重画',
      '各府州在退出当年即不再绘制',
    ])
      expect(map).toContain(phrase);
  });

  it('uses only pinned Song486/Yuan001, keeping 睍 and 晛 and each timing intact', () => {
    const data = load(lesson1227File);
    const quotes = new Map(data.citations.map((c) => [c.key, String(c.quote)]));
    expect(quotes.get('song486-end')).toBe(
      '清平郡王之子南平王睍立，二年丁亥秋，為大元所取，國遂亡。',
    );
    expect(quotes.get('yuan1-surrender')).toBe('是月，夏主李晛降。');
    for (const c of data.citations) {
      const loc = c.locator as { book: string; page: string; textBasis: string };
      expect([
        ['宋史', '卷486'],
        ['元史', '卷001'],
      ]).toContainEqual([loc.book, loc.page]);
      const pin = context.pinned.get(`${loc.book}\u0000${loc.page}`);
      expect(loc.textBasis).toBe(`wikisource@${pin?.revid}`);
      expect(
        stripConversionMarkup(
          readFileSync(resolveLessonRawPath(context, loc.book, loc.page), 'utf8'),
        ),
      ).toContain(c.quote);
    }
  });

  it('rejects a changed quoted name, a zero-padding mistake, and a wrong pinned revision', () => {
    const changed = load(lesson1227File);
    changed.citations[3].quote = String(changed.citations[3].quote).replace('睍', '晛');
    expect(checkLesson(changed, lesson1227File, context).some((i) => i.level === 'error')).toBe(
      true,
    );
    const page = load(lesson1227File);
    (page.citations[0].locator as { page: string }).page = '卷1';
    expect(checkLesson(page, lesson1227File, context).some((i) => i.level === 'error')).toBe(true);
    const revision = load(lesson1227File);
    (revision.citations[0].locator as { textBasis: string }).textBasis = 'wikisource@1';
    expect(checkLesson(revision, lesson1227File, context).some((i) => i.level === 'error')).toBe(
      true,
    );
  });
});

describe('lessons gate (TR-119: 1215 中都陷与贞祐南迁)', () => {
  it('keeps 1211/1214/1215 separate, with the painted Zhongdu donor and three quiz kinds', () => {
    const data = load(lesson1215File);
    expect(checkLesson(data, lesson1215File, context)).toEqual([]);
    expect([data.id, data.title, data.t, data.aiGenerated]).toEqual([
      'zhongdu-1215',
      '1215 中都陷：贞祐南迁之后',
      1215,
      true,
    ]);
    expect(data.camera.center).toEqual([116.35, 39.9]);
    expect(data.camera.zoom).toBe(6);
    expect(data.paragraphs.length).toBeGreaterThanOrEqual(3);
    expect(data.paragraphs.length).toBeLessThanOrEqual(4);
    const blob = JSON.stringify(data);
    for (const phrase of [
      '1211 年 2 月 15 日至 3 月 16 日',
      '1214 年 6 月 10 日至 7 月 8 日',
      '1215 年 5 月 30 日至 6 月 28 日',
      '承晖死之',
      '完颜福兴仰药死',
      '抹撚尽忠弃城走',
      '明安入守之',
      '1227',
      '1234',
      '二书地名与措辞各自保留',
      '不另推具体儒略历日',
      '不是金亡',
      '不是统一',
      '不是疆域大定',
    ])
      expect(blob).toContain(phrase);
    expect(blob).not.toMatch(/天禸|逸交|南宋建立/);
    expect(data.quiz.map((q) => q.kind)).toEqual(['which-regime', 'name-at-time', 'scrub-to-year']);
    const [q1, q2, q3] = data.quiz;
    expect(q1.options).toEqual(['金', '蒙古（大元）', '南宋']);
    expect(q1.answer).toBe(1);
    expect(String(q1.explanation)).toContain('原辽南京道借图面');
    expect(String(q1.explanation)).toContain('不按城陷过程在 1215 改画');
    expect(q2.accept).toEqual(['汴']);
    expect([q3.answer, q3.tolerance]).toEqual([1215, 0]);
    const map = String(data.mapNote);
    for (const phrase of [
      '南宋 183 面',
      '1209–1216',
      '金 58 面',
      '1211–1233',
      '蒙古／元 53 面',
      '北宋源 49 面、辽源 3 面',
      '漠北 1 面借 1208 谭图',
      '1209–1368',
      '后理 1 面',
      '1143–1253',
      '295 面',
      '西夏 1215 年仍标缺数据（1207–1227）',
      '缺面不表示无人或无主',
      '禁止回填',
      '辽 1122–1125',
      '北宋 1127',
      '金 1200 未借的 3 面',
      '明 1368',
      '未另行增补和林、上都、大都',
      '不是 1215 年的实测图幅',
      '借 1111 谭图（非本年实测）',
      '借 1142 谭图（非本年实测）',
      '借 1208 谭图（非本年实测）',
      '不是按贞祐南迁路线或中都陷过程重画',
      '各府州在退出当年即不再绘制',
    ])
      expect(map).toContain(phrase);
  });

  it('distinguishes the TR-82 window endpoint from the Jin piece exit year', () => {
    const pieceId = 'piece:khitan-liao-tan-m051b-nanjing-1111';
    const windows = parse(
      readFileSync(join(repo, 'data-src/regimes/territory/borrow-windows.yaml'), 'utf8'),
    ) as { tr: string; donorRegimeId?: string; windows: { from: number; to: number }[] }[];
    const entries = parse(
      readFileSync(join(repo, 'data-src/regimes/territory/borrow-entry-years.yaml'), 'utf8'),
    ) as { regimeId: string; pieceId: string; from: number; to?: number; tr: string }[];
    expect(windows.find((w) => w.tr === 'TR-82')?.windows).toEqual([{ from: 1116, to: 1141 }]);
    expect(
      windows.find((w) => w.tr === 'TR-86' && w.donorRegimeId === 'regime:khitan-liao')?.windows,
    ).toEqual([{ from: 1211, to: 1233 }]);
    expect(entries.find((e) => e.pieceId === pieceId && e.regimeId === 'regime:jin')).toMatchObject(
      {
        from: 1126,
        to: 1211,
      },
    );
    expect(
      entries.find((e) => e.pieceId === pieceId && e.regimeId === 'regime:mongol-yuan'),
    ).toMatchObject({ from: 1211, tr: 'TR-86' });
    const explanation = String(load(lesson1215File).quiz[0].explanation);
    expect(explanation).toContain('金的退出年为 1211');
    expect(explanation).toContain('自 1211 年起即不再绘为金');
    expect(explanation).toContain('而非金早期借辽面时段（1116–1141）的终点');
    expect(explanation).toContain('蒙古／元按 1211–1233 借辽面时段自 1211 年起绘制该面');
    expect(explanation).not.toContain('金在 TR-82 窗的 to 为 1211');
  });

  it('uses only the eight pinned 金史卷14 / 元史卷001 quotes, keeping both fall narratives', () => {
    const data = load(lesson1215File);
    const byKey = new Map(data.citations.map((c) => [c.key, String(c.quote)]));
    expect(byKey.size).toBe(8);
    expect(byKey.get('yuan1-invasion')).toBe(
      '二月，帝自將南伐，敗金將定薛於野狐嶺，取大水濼、豐利等縣。',
    );
    expect(byKey.get('jin14-move')).toBe('上決意南遷，詔告國內。');
    expect(byKey.get('jin14-depart')).toBe('壬午，車駕發中都。');
    expect(byKey.get('jin14-arrive')).toBe('秋七月，車駕至南京。');
    expect(byKey.get('yuan1-bian')).toBe(
      '夏五月，金主遷汴，以完顏福興及參政抹撚盡忠輔其太子守忠，留守中都。',
    );
    expect(byKey.get('jin14-fall')).toBe(
      '五月庚申，招撫山西軍民，仍降詔諭之。是日，中都破，尚書右丞相兼都元帥定國公承暉死之。',
    );
    expect(byKey.get('yuan1-fall')).toBe(
      '五月庚申，金中都留守完顏福興仰藥死，抹撚盡忠棄城走，明安入守之。',
    );
    expect(byKey.get('yuan1-inventory')).toBe('遣忽都忽等籍中都帑藏。');
    for (const c of data.citations) {
      const loc = c.locator as { book: string; page: string; textBasis: string };
      const jin = loc.book === '金史';
      expect([loc.book, loc.page]).toEqual(jin ? ['金史', '卷14'] : ['元史', '卷001']);
      expect(loc.textBasis).toBe(jin ? 'wikisource@2432741' : 'wikisource@2259382');
      const pin = context.pinned.get(`${loc.book}\u0000${loc.page}`);
      expect(pin?.sha256, `${loc.book}/${loc.page}`).toBe(
        jin
          ? '3bb1a3101e3fe182daad3a24faf32b56af622a016cf09d9810492768d2c3a64c'
          : 'eafe7174b4d24ede38adcbb4ee7322b8996a2db0221f886405e615d82f70ac4d',
      );
      expect(
        stripConversionMarkup(
          readFileSync(resolveLessonRawPath(context, loc.book, loc.page), 'utf8'),
        ),
      ).toContain(c.quote);
    }
  });

  it('rejects a changed quote, an unfrozen page, a wrong revision and an unsupported inline quote', () => {
    const changed = load(lesson1215File);
    const fall = changed.citations.find((c) => c.key === 'jin14-fall');
    if (!fall) throw new Error('missing jin14-fall');
    fall.quote = String(fall.quote).replace('中都破', '中都陷');
    expect(
      checkLesson(changed, lesson1215File, context).some((i) =>
        i.message.includes('未在冻结原文中逐字出现'),
      ),
    ).toBe(true);

    const page = load(lesson1215File);
    (page.citations[0].locator as { page: string }).page = '卷99';
    expect(
      checkLesson(page, lesson1215File, context).some((i) => i.message.includes('未冻结')),
    ).toBe(true);

    const revision = load(lesson1215File);
    (revision.citations[0].locator as { textBasis: string }).textBasis = 'wikisource@1';
    expect(
      checkLesson(revision, lesson1215File, context).some((i) =>
        i.message.includes('revid 与冻结不一致'),
      ),
    ).toBe(true);

    const inline = load(lesson1215File);
    inline.quiz[1].explanation += '「中都于贞祐二年陷落」';
    expect(
      checkLesson(inline, lesson1215File, context).some((i) =>
        i.message.includes('不在本段所引引文之内'),
      ),
    ).toBe(true);
  });
});

describe('lessons wikisource-frozen read-only fallback (TR-203)', () => {
  it('resolves frozen pages when data-raw/wikisource is absent and still catches tampered quotes', () => {
    const frozenOnlyContext = {
      ...context,
      rawDir: join(repo, 'nonexistent-data-raw-wikisource'),
      fallbackRawDir: join(repo, 'data-src', 'wikisource-frozen'),
    };
    const resolved = resolveLessonRawPath(frozenOnlyContext, '宋史', '卷001');
    expect(resolved).toBe(join(repo, 'data-src', 'wikisource-frozen', '宋史', '卷001.txt'));

    const clean = lesson();
    expect(checkLesson(clean, lessonFile, frozenOnlyContext)).toEqual([]);

    const tampered = lesson() as Mutable;
    tampered.citations[0].quote = String(tampered.citations[0].quote).replace('鉤', '钩');
    expect(
      checkLesson(tampered, lessonFile, frozenOnlyContext).some((i) =>
        i.message.includes('未在冻结原文中逐字出现'),
      ),
    ).toBe(true);
  });
});

describe('TR-213 P1-1 & P1-4: reader-facing lesson copy quality', () => {
  it('mieliao-1125 accurately calls 天祚 a 尊号简称/史书通称 rather than 庙号', () => {
    const data = load('data-src/lessons/mieliao-1125.yaml');
    const q2 = data.quiz[1];
    expect(String(q2?.prompt ?? '')).not.toContain('庙号');
    expect(String(q2?.prompt ?? '')).toContain('尊号简称');
    const readerTexts = [
      String(data.title),
      String(data.summary),
      String(data.mapNote),
      ...data.paragraphs.map((p) => String(p.text)),
      ...data.quiz.flatMap((q) => [String(q.prompt), String(q.explanation)]),
    ].join('\n');
    expect(readerTexts).not.toContain('所称庙号');
    expect(readerTexts).not.toContain('没有的庙号');
    expect(readerTexts).toContain('无庙号');
    expect(readerTexts).toContain('尊号简称');
  });

  it('keeps internal engineering tokens out of all 15 lessons reader-facing fields', () => {
    const internalRe =
      /本票|本库|不设\s*quote|pass:|piece:|unit:|regime:|story:|lesson:|\bDEM\b|\bt=\d+|不改几何|不发明|不新绘|不新造|已冻|未冻结|冻结引文|卷0\d{2}|DATA\s*§|\bMVP\b|TR-\d+|OPEN_ISSUES|data-src|npm\s+run|GeoJSON|PMTiles|研究笔记|仍待核|左闭右开|不挂作|firstJdn|lastJdn|jdnToDate|era:ddbc-/i;
    const lessonFiles = readdirSync(join(repo, 'data-src/lessons'))
      .filter((name) => name.endsWith('.yaml'))
      .sort()
      .map((name) => join('data-src/lessons', name));
    expect(lessonFiles).toHaveLength(15);
    for (const file of lessonFiles) {
      const data = load(file);
      const paragraphs = Array.isArray(data.paragraphs) ? data.paragraphs : [];
      const quizzes = Array.isArray(data.quiz) ? data.quiz : [];
      const fields: [string, string][] = [
        ['title', String(data.title ?? '')],
        ['summary', String(data.summary ?? '')],
        ['mapNote', String(data.mapNote ?? '')],
        ...paragraphs.map((p, idx): [string, string] => [
          `paragraphs[${idx}].text`,
          String(p.text ?? ''),
        ]),
        ...quizzes.flatMap((q, idx): [string, string][] => [
          [`quiz[${idx}].prompt`, String(q.prompt ?? '')],
          [`quiz[${idx}].explanation`, String(q.explanation ?? '')],
        ]),
        ...(Array.isArray(data.sources)
          ? (data.sources as { note?: unknown }[]).map((s, idx): [string, string] => [
              `sources[${idx}].note`,
              String(s.note ?? ''),
            ])
          : []),
      ];
      for (const [field, text] of fields) {
        expect(text, `${file} ${field}`).not.toMatch(internalRe);
      }
    }
  });

  it('TR-217 P1-1/P1-2: keeps historical eras and calendar wording accurate', () => {
    const overview = load('data-src/lessons/five-dynasties-to-yuan.yaml') as unknown as {
      chapters: { id: string; paragraphs: { text: string }[] }[];
    };
    const ch1127 = overview.chapters.find((c) => c.id === 'ch-1127')!;
    expect(ch1127.paragraphs[0].text).toContain('靖康元年闰十一月');
    expect(ch1127.paragraphs[0].text).toContain('靖康二年（1127）四月');
    expect(ch1127.paragraphs[0].text).not.toContain('靖康二年（1127），金军破开封');

    const yashan = load('data-src/lessons/yashan-song-1279.yaml') as unknown as {
      paragraphs: { title: string; text: string }[];
    };
    const p3 = yashan.paragraphs.find((p) => p.title === '移驻崖山')!;
    expect(p3.text).toContain('景炎三年（1278）四月');
    expect(p3.text).toContain('次月改元祥兴');
    expect(p3.text).not.toContain('祥兴元年（1278）四月');

    const mieliao = load('data-src/lessons/mieliao-1125.yaml') as unknown as {
      paragraphs: { title: string; text: string }[];
      quiz: { id: string; explanation: string }[];
    };
    const mP4 = mieliao.paragraphs.find((p) => p.title === '天祚被获')!;
    const mQ3 = mieliao.quiz.find((q) => q.id === 'q3')!;
    expect(mP4.text).not.toContain('保大五年二月整月已是 1125 年 3 月 7 日至 3 月 26 日');
    expect(mP4.text).not.toContain('仍在保大五年二月的末日');
    expect(mP4.text).toContain('3 月 7 日至 4 月 5 日');
    expect(mQ3.explanation).not.toContain(
      '保大五年二月整月按 DDBC 月表已是 1125 年 3 月 7 日至 3 月 26 日',
    );
    expect(mQ3.explanation).toContain('3 月 7 日至 4 月 5 日');

    const caishi = load('data-src/lessons/caishi-1161.yaml') as unknown as {
      summary: string;
      paragraphs: { text: string }[];
      quiz: { explanation: string }[];
    };
    const caishiText = [
      caishi.summary,
      ...caishi.paragraphs.map((p) => p.text),
      ...caishi.quiz.map((q) => q.explanation),
    ].join('\n');
    expect(caishiText).not.toContain('隔年');
  });

  it('TR-217 P1-3: rejects internal engineering jargon in reader-facing lesson fields while ignoring verbatim quotes', () => {
    const base = load('data-src/lessons/caishi-1161.yaml') as unknown as {
      paragraphs: { title: string; text: string; cites: string[] }[];
      quiz: { explanation: string }[];
      citations: { key: string; label: string; quote: string; locator: unknown }[];
    };
    const badParagraph = structuredClone(base);
    badParagraph.paragraphs[0].text += '（本票不改几何，取 t=1161）';
    const issues1 = checkLesson(badParagraph, 'data-src/lessons/caishi-1161.yaml', context);
    expect(
      issues1.some(
        (i) =>
          i.level === 'error' &&
          i.path === '$.paragraphs[0].text' &&
          i.message.includes('内部工程术语'),
      ),
    ).toBe(true);

    const badQuiz = structuredClone(base);
    badQuiz.quiz[0].explanation += ' 详见 DATA §8。';
    const issues2 = checkLesson(badQuiz, 'data-src/lessons/caishi-1161.yaml', context);
    expect(
      issues2.some(
        (i) =>
          i.level === 'error' &&
          i.path === '$.quiz[0].explanation' &&
          i.message.includes('内部工程术语'),
      ),
    ).toBe(true);

    // Verbatim quote and locator.page (e.g. 卷032) must NOT trigger reader-jargon errors
    const cleanIssues = checkLesson(base, 'data-src/lessons/caishi-1161.yaml', context);
    expect(cleanIssues.filter((i) => i.message.includes('内部工程术语'))).toHaveLength(0);
  });
});
