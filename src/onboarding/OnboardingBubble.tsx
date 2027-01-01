import { ONBOARDING_STEPS, type OnboardingStep, type OnboardingStepId } from './model';
import './onboarding.css';

export interface OnboardingBubbleProps {
  step: OnboardingStep;
  guidedCompare?: boolean;
  onDemo: (stepId: OnboardingStepId) => void;
  onPrev: () => void;
  onNext: () => void;
  onSkip: () => void;
}

/**
 * DESIGN §3.9 首次访问 4 步轻引导地图指示气泡（无全屏模态遮罩）。
 */
export function OnboardingBubble({
  step,
  guidedCompare = false,
  onDemo,
  onPrev,
  onNext,
  onSkip,
}: OnboardingBubbleProps) {
  const total = ONBOARDING_STEPS.length;
  const isFirst = step.index === 0;
  const isLast = step.index === total - 1;

  return (
    <aside
      className={`onboarding-bubble onboarding-bubble--${step.targetHint}${guidedCompare ? ' onboarding-bubble--guided-compare' : ''}`}
      data-testid="onboarding-bubble"
      data-step={step.id}
      data-step-index={step.index}
      data-guided-compare={guidedCompare ? 'true' : undefined}
      role="region"
      aria-label="新手引导"
    >
      <div className="onboarding-bubble__header">
        <span className="onboarding-bubble__progress" data-testid="onboarding-progress">
          引导 {step.index + 1} / {total}
        </span>
        <button
          type="button"
          className="onboarding-bubble__skip"
          data-testid="onboarding-skip"
          onClick={onSkip}
        >
          跳过
        </button>
      </div>

      <h2 className="onboarding-bubble__title" data-testid="onboarding-title">
        {step.index + 1}. {step.title}
      </h2>
      <p className="onboarding-bubble__desc">{step.description}</p>

      <div className="onboarding-bubble__actions">
        <button
          type="button"
          className="onboarding-bubble__demo"
          data-testid="onboarding-demo"
          onClick={() => onDemo(step.id)}
        >
          {step.demoLabel}
        </button>
        <div className="onboarding-bubble__nav">
          {!isFirst ? (
            <button
              type="button"
              className="onboarding-bubble__btn"
              data-testid="onboarding-prev"
              onClick={onPrev}
            >
              上一步
            </button>
          ) : null}
          <button
            type="button"
            className="onboarding-bubble__btn onboarding-bubble__btn--primary"
            data-testid="onboarding-next"
            onClick={onNext}
          >
            {isLast ? '完成' : '下一步'}
          </button>
        </div>
      </div>
    </aside>
  );
}
