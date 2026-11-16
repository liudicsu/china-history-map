import { useEffect, useMemo, useState } from 'react';
import { AiBadge } from '@/app/AiBadge';
import { useMapCommands } from '@/store/map-commands';
import type { Lesson, LessonCitation, LessonQuiz } from '../../schema/lesson';
import { answerText, gradeQuiz, type QuizResponse } from './grade';
import { citationUrl } from './load';
import { readProgress, recordAnswer, resetLessonProgress, type LessonProgress } from './progress';

function CitationCard({ citation, index }: { citation: LessonCitation; index: number }) {
  const url = citationUrl(citation.locator.textBasis);
  return (
    <div className="lesson-citation" data-testid={`lesson-citation-${citation.key}`}>
      <div className="lesson-citation-label">
        [{index}] {citation.label}
      </div>
      <blockquote>「{citation.quote}」</blockquote>
      <div className="lesson-citation-basis">
        维基文库冻结版本 revid {citation.locator.textBasis.replace('wikisource@', '')}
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
  onAnswer,
}: {
  quiz: LessonQuiz;
  number: number;
  year: number | null;
  numbers: Map<string, number>;
  citations: Map<string, LessonCitation>;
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

export function LessonPanel({ lesson, onClose }: { lesson: Lesson; onClose: () => void }) {
  const go = useMapCommands((state) => state.go);
  const year = useMapCommands((state) => state.year);
  const [progress, setProgress] = useState<LessonProgress | undefined>(
    () => readProgress()[lesson.id],
  );
  const [attempt, setAttempt] = useState(0);
  const numbers = useMemo(
    () => new Map(lesson.citations.map((citation, index) => [citation.key, index + 1])),
    [lesson],
  );
  const citations = useMemo(
    () => new Map(lesson.citations.map((citation) => [citation.key, citation])),
    [lesson],
  );
  const quizIds = useMemo(() => lesson.quiz.map((quiz) => quiz.id), [lesson]);
  const showLessonMap = () => go({ year: lesson.t, camera: lesson.camera });

  // 打开课程：滑杆跳到本课年份，地图飞到本课视野。
  useEffect(() => {
    go({ year: lesson.t, camera: lesson.camera });
  }, [go, lesson]);

  const onAnswer = (quiz: LessonQuiz, correct: boolean) => {
    setProgress(recordAnswer(lesson.id, quizIds, quiz.id, correct));
  };

  return (
    <aside
      className="lesson-panel"
      data-testid="lesson-panel"
      data-lesson-id={lesson.id}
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
      <div>
        <button
          type="button"
          data-testid="lesson-reset"
          onClick={() => {
            resetLessonProgress(lesson.id);
            setProgress(undefined);
            setAttempt((value) => value + 1);
          }}
        >
          重练本课
        </button>{' '}
        <small>仅清除本课答题进度</small>
      </div>
      <p className="lesson-summary">{lesson.summary}</p>
      <div className="lesson-map-note" data-testid="lesson-map-note">
        {lesson.mapNote}
        <button type="button" onClick={showLessonMap} data-testid="lesson-show-map">
          回到 {lesson.t} 年地图
        </button>
      </div>
      {lesson.paragraphs.map((paragraph, index) => (
        <section key={index} className="lesson-paragraph" data-testid={`lesson-paragraph-${index}`}>
          {paragraph.title ? <h3>{paragraph.title}</h3> : null}
          <p>
            {paragraph.text}
            <CiteMarks cites={paragraph.cites} numbers={numbers} citations={citations} />
          </p>
        </section>
      ))}
      <h3 className="lesson-quiz-title">小测</h3>
      <ol className="lesson-quiz-list">
        {lesson.quiz.map((quiz, index) => (
          <QuizCard
            key={`${quiz.id}:${attempt}`}
            quiz={quiz}
            number={index + 1}
            year={year}
            numbers={numbers}
            citations={citations}
            onAnswer={onAnswer}
          />
        ))}
      </ol>
    </aside>
  );
}
