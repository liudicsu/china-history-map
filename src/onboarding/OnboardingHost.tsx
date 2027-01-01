import {
  createInitialOnboardingState,
  getCurrentOnboardingStep,
  nextOnboardingStep,
  ONBOARDING_DEMO_HANGZHOU,
  ONBOARDING_DEMO_STORY_ID,
  ONBOARDING_DEMO_YEAR,
  prevOnboardingStep,
  skipOnboarding,
  type OnboardingStepId,
} from './model';
import { OnboardingBubble } from './OnboardingBubble';

export type OnboardingDemoPayload =
  | { kind: 'timeline'; year: number }
  | {
      kind: 'county';
      unitId: string;
      year: number;
      center: readonly [number, number];
      zoom: number;
    }
  | { kind: 'mode' }
  | { kind: 'story'; storyId: string };

export interface OnboardingHostProps {
  /** 当前步骤保存在上层，临时隐藏引导气泡后重新挂载仍可恢复。 */
  stepIndex: number;
  guidedCompare?: boolean;
  onStepChange: (stepIndex: number) => void;
  onDemo: (payload: OnboardingDemoPayload) => void;
  onDismiss: () => void;
}

/**
 * 懒加载的新手引导宿主：把 4 步引导文案、演示坐标与状态机收敛到非首屏异步 chunk 中，
 * 避免老用户或跳过引导时把引导文案静态打入首屏入口包。
 */
export function OnboardingHost({
  stepIndex,
  guidedCompare = false,
  onStepChange,
  onDemo,
  onDismiss,
}: OnboardingHostProps) {
  const state = { ...createInitialOnboardingState(), stepIndex };
  const step = getCurrentOnboardingStep(state);

  if (!step) return null;

  const handleDemo = (stepId: OnboardingStepId) => {
    if (stepId === 'timeline') {
      onDemo({ kind: 'timeline', year: ONBOARDING_DEMO_YEAR });
      return;
    }
    if (stepId === 'county') {
      onDemo({
        kind: 'county',
        unitId: ONBOARDING_DEMO_HANGZHOU.unitId,
        year: ONBOARDING_DEMO_HANGZHOU.year,
        center: ONBOARDING_DEMO_HANGZHOU.center,
        zoom: ONBOARDING_DEMO_HANGZHOU.zoom,
      });
      return;
    }
    if (stepId === 'mode') {
      onDemo({ kind: 'mode' });
      return;
    }
    onDemo({ kind: 'story', storyId: ONBOARDING_DEMO_STORY_ID });
  };

  const handleNext = () => {
    const next = nextOnboardingStep(state);
    if (!next.active) {
      onStepChange(0);
      onDismiss();
      return;
    }
    onStepChange(next.stepIndex);
  };

  const handleSkip = () => {
    skipOnboarding(state);
    onStepChange(0);
    onDismiss();
  };

  return (
    <OnboardingBubble
      step={step}
      guidedCompare={guidedCompare}
      onDemo={handleDemo}
      onPrev={() => onStepChange(prevOnboardingStep(state).stepIndex)}
      onNext={handleNext}
      onSkip={handleSkip}
    />
  );
}
