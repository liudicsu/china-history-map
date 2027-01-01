import { useEffect, useMemo, useRef, useState } from 'react';
import { AiBadge } from '@/app/AiBadge';
import { useMapCommands } from '@/store/map-commands';
import type { Lesson, LessonChapter, LessonCitation, LessonQuiz } from '../../schema/lesson';
import { answerText, gradeQuiz, type QuizResponse } from './grade';
import { citationUrl } from './load';
import {
  exportLearnJson,
  flushLearnState,
  hydrateLearnState,
  importLearnJson,
  readLessonNote,
  readProgress,
  recordAnswer,
  resetLessonProgress,
  writeLessonNote,
  type LessonProgress,
} from './progress';

function CitationCard({ citation, index }: { citation: LessonCitation; index: number }) {
  const url = citationUrl(citation.locator.textBasis);
  return (
    <div className="lesson-citation" data-testid={`lesson-citation-${citation.key}`}>
      <div className="lesson-citation-label">
        [{index}] {citation.label}
      </div>
      <blockquote>「{citation.quote}」</blockquote>
      <div className="lesson-citation-basis">
        维基文库收录版本 revid {citation.locator.textBasis.replace('wikisource@', '')}
        {url ? (
          <>
            {' · '}
            <a href={url} target="_blank" rel="noreferrer">
              查看原文（需联网）
            </a>
            <span data-testid="citation-online-note"> · 外链需联网；上方引文可在本课内阅读。</span>
          </>
        ) : null}
      </div>
    </div>
  );
}

function CiteMarks({
  cites,
  numbers,
  citations,
}: {
  cites: string[];
  numbers: Map<string, number>;
  citations: Map<string, LessonCitation>;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const opened = open ? citations.get(open) : undefined;
  return (
    <>
      <span className="lesson-cite-marks">
        {cites.map((key) => (
          <button
            key={key}
            type="button"
            className="lesson-cite"
            data-testid={`lesson-cite-${key}`}
            aria-expanded={open === key}
            aria-label={`出处 ${numbers.get(key) ?? ''}`}
            onClick={() => setOpen((current) => (current === key ? null : key))}
          >
            [{numbers.get(key)}]
          </button>
        ))}
      </span>
      {opened ? <CitationCard citation={opened} index={numbers.get(opened.key) ?? 0} /> : null}
    </>
  );
}

function QuizCard({
  quiz,
  number,
  year,
  numbers,
  citations,
  savedCorrect = false,
  onAnswer,
}: {
  quiz: LessonQuiz;
  number: number;
  year: number | null;
  numbers: Map<string, number>;
  citations: Map<string, LessonCitation>;
  savedCorrect?: boolean;
  onAnswer: (quiz: LessonQuiz, correct: boolean) => void;
}) {
  const [result, setResult] = useState<{ correct: boolean; picked?: number } | null>(null);
  const [input, setInput] = useState('');
  const submit = (response: QuizResponse, picked?: number) => {
    const correct = gradeQuiz(quiz, response);
    setResult({ correct, picked });
    onAnswer(quiz, correct);
  };
  const testId = `lesson-quiz-${quiz.id}`;

  return (
    <li className="lesson-quiz" data-testid={testId} data-kind={quiz.kind}>
      <div className="lesson-quiz-prompt">
        {number}. {quiz.prompt}
        {savedCorrect && result === null ? (
          <span className="lesson-quiz-saved" data-testid={`${testId}-saved-correct`} role="status">
            （本题已答对）
          </span>
        ) : null}
      </div>
      {quiz.kind === 'which-regime' ? (
        <div className="lesson-quiz-options" role="group" aria-label={`第 ${number} 题选项`}>
          {quiz.options.map((option, index) => (
            <button
              key={option}
              type="button"
              data-testid={`${testId}-option-${index}`}
              disabled={result !== null}
              className={
                result === null
                  ? undefined
                  : index === quiz.answer
                    ? 'is-answer'
                    : index === result.picked
                      ? 'is-wrong'
                      : undefined
              }
              onClick={() => submit({ kind: 'which-regime', choice: index }, index)}
            >
              {String.fromCharCode(65 + index)}. {option}
            </button>
          ))}
        </div>
      ) : null}
      {quiz.kind === 'name-at-time' ? (
        <form
          className="lesson-quiz-input"
          onSubmit={(event) => {
            event.preventDefault();
            if (result === null) submit({ kind: 'name-at-time', input });
          }}
        >
          <input
            type="text"
            value={input}
            disabled={result !== null}
            aria-label={`第 ${number} 题答案`}
            data-testid={`${testId}-input`}
            onChange={(event) => setInput(event.target.value)}
          />
          <button type="submit" disabled={result !== null} data-testid={`${testId}-submit`}>
            提交
          </button>
        </form>
      ) : null}
      {quiz.kind === 'scrub-to-year' ? (
        <div className="lesson-quiz-input">
          <span data-testid={`${testId}-year`}>时间轴当前：{year ?? '—'} 年</span>
          <button
            type="button"
            disabled={result !== null || year === null}
            data-testid={`${testId}-submit`}
            onClick={() => {
              if (year !== null) submit({ kind: 'scrub-to-year', year });
            }}
          >
            就是这一年
          </button>
        </div>
      ) : null}
      {result ? (
        <div
          className={`lesson-quiz-feedback ${result.correct ? 'is-correct' : 'is-incorrect'}`}
          data-testid={`${testId}-feedback`}
          data-correct={result.correct}
          role="status"
        >
          <strong>{result.correct ? '答对了。' : `答错了。正确答案：${answerText(quiz)}。`}</strong>
          <p>
            {quiz.explanation}
            <CiteMarks cites={quiz.cites} numbers={numbers} citations={citations} />
          </p>
          <button type="button" onClick={() => setResult(null)} data-testid={`${testId}-retry`}>
            再答一次
          </button>
        </div>
      ) : null}
    </li>
  );
}

const LESSON_SOURCE_TITLES: Readonly<Record<string, string>> = {
  'songshi-wikisource': '《宋史》（维基文库）',
  'jinshi-wikisource': '《金史》（维基文库）',
  'liaoshi-wikisource': '《辽史》（维基文库）',
  'yuanshi-wikisource': '《元史》（维基文库）',
  'xin-wudaishi-wikisource': '《新五代史》（维基文库）',
  'jianyan-xinian-yaolu': '《建炎以来系年要录》',
  'qidan-guozhi': '《契丹国志》',
  'xu-zizhi-tongjian': '《续资治通鉴》',
  'tan-atlas-6': '《中国历史地图集·第六册》',
  'ddbc-time': '法鼓文理学院时间规范数据库（年号与公元换算）',
};

export function buildCopyCitationText(
  lesson: Lesson,
  chapter: LessonChapter | null,
  pageUrl?: string,
): string {
  const year = chapter?.t ?? lesson.t;
  const title = chapter ? `${lesson.title} · ${chapter.title}` : lesson.title;
  const sourceLines = lesson.sources.map((source) => {
    const note = source.note ? `（${source.note}）` : '';
    // TR-224：复制引用文本面向读者，用来源书名而非内部来源 id。
    const name = LESSON_SOURCE_TITLES[source.id] ?? '课程引用史料';
    return `- ${name} [${source.license}]${note}`;
  });
  const resolvedUrl =
    pageUrl !== undefined
      ? pageUrl
      : typeof window !== 'undefined' && window.location?.href
        ? window.location.href
        : '';
  const linkLine = resolvedUrl
    ? `链接：${resolvedUrl}`
    : '深链提示：可在站点打开课程后分享含 t、sel、m、lesson 的 URL。';
  return [
    `引用：${title}（地图年份 ${year}）`,
    linkLine,
    `来源：`,
    ...sourceLines,
    `说明：本课正文由 AI 生成；引文逐字照录维基文库整理底本，并标注 revid。地图疆域借谭图近似，不是该年实测。`,
  ].join('\n');
}

export function LessonPanel({ lesson, onClose }: { lesson: Lesson; onClose: () => void }) {
  const go = useMapCommands((state) => state.go);
  const year = useMapCommands((state) => state.year);
  const chapters = lesson.chapters;
  const [chapterIndex, setChapterIndex] = useState(0);
  const [progress, setProgress] = useState<LessonProgress | undefined>(
    () => readProgress()[lesson.id],
  );
  const [attempt, setAttempt] = useState(0);
  const [note, setNote] = useState(() => readLessonNote(lesson.id));
  const [copyStatus, setCopyStatus] = useState<string | null>(null);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [importText, setImportText] = useState('');
  const [ready, setReady] = useState(false);
  const [confirmResetLessonId, setConfirmResetLessonId] = useState<string | null>(null);
  const confirmReset = confirmResetLessonId === lesson.id;
  const resetBtnRef = useRef<HTMLButtonElement | null>(null);

  const activeChapter = chapters && chapters.length > 0 ? chapters[chapterIndex] : null;
  const numbers = useMemo(
    () => new Map(lesson.citations.map((citation, index) => [citation.key, index + 1])),
    [lesson],
  );
  const citations = useMemo(
    () => new Map(lesson.citations.map((citation) => [citation.key, citation])),
    [lesson],
  );
  const quizIds = useMemo(() => lesson.quiz.map((quiz) => quiz.id), [lesson]);
  const visibleParagraphs = activeChapter ? activeChapter.paragraphs : lesson.paragraphs;
  const visibleQuizzes: LessonQuiz[] = activeChapter ? [activeChapter.quiz] : lesson.quiz;
  const mapNote = activeChapter?.mapNote ?? lesson.mapNote;
  const mapYear = activeChapter?.t ?? lesson.t;
  const mapCamera = activeChapter?.camera ?? lesson.camera;

  useEffect(() => {
    let cancelled = false;
    void hydrateLearnState().then(() => {
      if (cancelled) return;
      setProgress(readProgress()[lesson.id]);
      setNote(readLessonNote(lesson.id));
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [lesson.id]);

  useEffect(() => {
    go({ year: mapYear, camera: mapCamera });
  }, [go, mapYear, mapCamera]);

  const onAnswer = (quiz: LessonQuiz, correct: boolean) => {
    setProgress(recordAnswer(lesson.id, quizIds, quiz.id, correct));
    void flushLearnState();
  };

  const showLessonMap = () => go({ year: mapYear, camera: mapCamera });

  const copyCitation = async () => {
    const text = buildCopyCitationText(lesson, activeChapter);
    try {
      await navigator.clipboard.writeText(text);
      setCopyStatus('已复制引用');
    } catch {
      setCopyStatus('复制失败：浏览器拒绝剪贴板');
    }
  };

  const onExport = async () => {
    const text = exportLearnJson();
    setImportText(text);
    try {
      await navigator.clipboard.writeText(text);
      setImportStatus('已导出 JSON（已填入下方文本框）');
    } catch {
      setImportStatus('已导出到下方文本框（剪贴板不可用）');
    }
  };

  const onImport = async () => {
    try {
      const text = importText.trim() || (await navigator.clipboard.readText());
      importLearnJson(text);
      await flushLearnState();
      setProgress(readProgress()[lesson.id]);
      setNote(readLessonNote(lesson.id));
      setImportStatus('已导入学习数据');
    } catch (error) {
      setImportStatus(error instanceof Error ? error.message : '导入失败');
    }
  };

  return (
    <aside
      className="lesson-panel"
      data-testid="lesson-panel"
      data-lesson-id={lesson.id}
      data-ready={ready ? 'true' : 'false'}
      aria-label={`课程：${lesson.title}`}
    >
      <div className="lesson-panel-head">
        <h2>{lesson.title}</h2>
        <AiBadge />
        {progress?.completed ? (
          <span className="lesson-done" data-testid="lesson-completed">
            已完成
          </span>
        ) : null}
        <button type="button" className="lesson-close" onClick={onClose} aria-label="关闭课程">
          ×
        </button>
      </div>
      <div className="lesson-reset-row">
        <button
          ref={resetBtnRef}
          type="button"
          data-testid="lesson-reset"
          onClick={() => {
            if (note.trim().length > 0 && !confirmReset) {
              setConfirmResetLessonId(lesson.id);
              return;
            }
            setConfirmResetLessonId(null);
            resetLessonProgress(lesson.id);
            void flushLearnState().then(() => {
              setProgress(undefined);
              setNote('');
              setAttempt((value) => value + 1);
            });
          }}
        >
          重练本课
        </button>{' '}
        <small>仅清除本课答题进度与笔记</small>
        {confirmReset ? (
          <div className="lesson-reset-confirm" data-testid="lesson-reset-confirm-box" role="alert">
            <span>本课已有学习笔记，重练将一并清空，确定继续？</span>
            <button
              type="button"
              data-testid="lesson-reset-confirm"
              onClick={() => {
                setConfirmResetLessonId(null);
                resetLessonProgress(lesson.id);
                void flushLearnState().then(() => {
                  setProgress(undefined);
                  setNote('');
                  setAttempt((value) => value + 1);
                });
              }}
            >
              确认重练
            </button>
            <button
              type="button"
              data-testid="lesson-reset-cancel"
              onClick={() => {
                setConfirmResetLessonId(null);
                resetBtnRef.current?.focus();
              }}
            >
              取消
            </button>
          </div>
        ) : null}
      </div>
      <div className="lesson-toolbar">
        <button
          type="button"
          data-testid="lesson-copy-citation"
          onClick={() => void copyCitation()}
        >
          复制引用
        </button>
        <button type="button" data-testid="lesson-export-json" onClick={() => void onExport()}>
          导出进度 JSON
        </button>
        <button type="button" data-testid="lesson-import-json" onClick={() => void onImport()}>
          导入进度 JSON
        </button>
        <textarea
          className="lesson-import-box"
          data-testid="lesson-import-text"
          aria-label="学习进度导入 JSON"
          rows={3}
          placeholder="粘贴导出的 JSON，再点导入"
          value={importText}
          onChange={(event) => setImportText(event.target.value)}
        />
        {copyStatus ? (
          <span data-testid="lesson-copy-status" role="status">
            {copyStatus}
          </span>
        ) : null}
        {importStatus ? (
          <span data-testid="lesson-import-status" role="status">
            {importStatus}
          </span>
        ) : null}
      </div>
      <p className="lesson-summary">{lesson.summary}</p>
      {chapters && chapters.length > 0 ? (
        <nav className="lesson-chapters" data-testid="lesson-chapters" aria-label="课程章节">
          {chapters.map((chapter, index) => (
            <button
              key={chapter.id}
              type="button"
              data-testid={`lesson-chapter-${chapter.id}`}
              data-active={index === chapterIndex ? 'true' : 'false'}
              aria-current={index === chapterIndex}
              onClick={() => setChapterIndex(index)}
            >
              {index + 1}. {chapter.title}
            </button>
          ))}
        </nav>
      ) : null}
      <div className="lesson-map-note" data-testid="lesson-map-note">
        {mapNote}
        <button type="button" onClick={showLessonMap} data-testid="lesson-show-map">
          回到 {mapYear} 年地图
        </button>
      </div>
      {visibleParagraphs.map((paragraph, index) => (
        <section key={index} className="lesson-paragraph" data-testid={`lesson-paragraph-${index}`}>
          {paragraph.title ? <h3>{paragraph.title}</h3> : null}
          <p>
            {paragraph.text}
            <CiteMarks cites={paragraph.cites} numbers={numbers} citations={citations} />
          </p>
        </section>
      ))}
      <h3 className="lesson-quiz-title">
        {activeChapter ? `第 ${chapterIndex + 1} 章小测` : '小测'}
      </h3>
      <ol className="lesson-quiz-list" data-testid="lesson-quiz-list">
        {visibleQuizzes.map((quiz, index) => (
          <QuizCard
            key={`${quiz.id}:${attempt}:${chapterIndex}`}
            quiz={quiz}
            number={activeChapter ? chapterIndex + 1 : index + 1}
            year={year}
            numbers={numbers}
            citations={citations}
            savedCorrect={progress?.answers?.[quiz.id] === true}
            onAnswer={onAnswer}
          />
        ))}
      </ol>
      <label className="lesson-note">
        <span>本课笔记（Markdown，存 IndexedDB）</span>
        <textarea
          data-testid="lesson-note-input"
          value={note}
          rows={4}
          onChange={(event) => {
            const value = event.target.value;
            setNote(value);
            writeLessonNote(lesson.id, value);
            void flushLearnState();
          }}
        />
      </label>
    </aside>
  );
}
