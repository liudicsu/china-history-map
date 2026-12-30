/**
 * M6 6.2 4-step lightweight onboarding state machine (DESIGN §3.9).
 * Steps:
 *  1. 拖时间轴（演示 955）
 *  2. 点一个县看沿革（演示杭州）
 *  3. 切换模式
 *  4. 打开一个专题
 */
import {
  clearOnboardingStatus,
  readOnboardingStatus,
  writeOnboardingStatus,
  type OnboardingStorageStatus,
  type StorageLike,
} from './storage';

export type OnboardingStepId = 'timeline' | 'county' | 'mode' | 'story';

export type OnboardingTargetHint = 'timeline' | 'map' | 'mode' | 'story';

export interface OnboardingStep {
  readonly id: OnboardingStepId;
  readonly index: number;
  readonly title: string;
  readonly description: string;
  readonly demoLabel: string;
  readonly targetHint: OnboardingTargetHint;
}

/** 杭州钱塘县（907–1369）真实单元 ID 与治所坐标，经 unit-index.json 核验。 */
export const ONBOARDING_DEMO_YEAR = 955;
export const ONBOARDING_DEMO_HANGZHOU = {
  unitId: 'unit:hvd_40079',
  name: '钱塘县',
  year: 1111,
  center: [120.16862, 30.29412] as readonly [number, number],
  zoom: 8.2,
};
export const ONBOARDING_DEMO_STORY_ID = 'bian-river';

export const ONBOARDING_STEPS: readonly OnboardingStep[] = [
  {
    id: 'timeline',
    index: 0,
    title: '拖时间轴',
    description: '拖动底部时间轴切换历史年份，公元与传统年号同步变化。',
    demoLabel: '演示 955',
    targetHint: 'timeline',
  },
  {
    id: 'county',
    index: 1,
    title: '点一个县看沿革',
    description: '点击地图上的县或州府，查看名称谱系泳道、隶属阶梯与史料来源。',
    demoLabel: '演示杭州',
    targetHint: 'map',
  },
  {
    id: 'mode',
    index: 2,
    title: '切换模式',
    description: '按任务在探索、专题、对比、路线间切换，自动配好对应图层与工具。',
    demoLabel: '试试对比模式',
    targetHint: 'mode',
  },
  {
    id: 'story',
    index: 3,
    title: '打开一个专题',
    description: '进入导览叙事专题，跟随章节地图联动与史料引文阅读历史脉络。',
    demoLabel: '打开汴河专题',
    targetHint: 'story',
  },
] as const;

export interface OnboardingState {
  readonly active: boolean;
  readonly stepIndex: number;
  readonly status: OnboardingStorageStatus;
}

export function createInitialOnboardingState(storage?: StorageLike | null): OnboardingState {
  const status = readOnboardingStatus(storage);
  return {
    active: status === null,
    stepIndex: 0,
    status,
  };
}

export function getCurrentOnboardingStep(state: OnboardingState): OnboardingStep | null {
  if (!state.active) return null;
  return ONBOARDING_STEPS[state.stepIndex] ?? null;
}

export function nextOnboardingStep(
  state: OnboardingState,
  storage?: StorageLike | null,
): OnboardingState {
  if (!state.active) return state;
  if (state.stepIndex >= ONBOARDING_STEPS.length - 1) {
    return completeOnboarding(state, storage);
  }
  return {
    ...state,
    stepIndex: state.stepIndex + 1,
  };
}

export function prevOnboardingStep(state: OnboardingState): OnboardingState {
  if (!state.active || state.stepIndex <= 0) return state;
  return {
    ...state,
    stepIndex: state.stepIndex - 1,
  };
}

export function skipOnboarding(
  state: OnboardingState,
  storage?: StorageLike | null,
): OnboardingState {
  void state;
  writeOnboardingStatus('skipped', storage);
  return {
    active: false,
    stepIndex: 0,
    status: 'skipped',
  };
}

export function completeOnboarding(
  state: OnboardingState,
  storage?: StorageLike | null,
): OnboardingState {
  void state;
  writeOnboardingStatus('completed', storage);
  return {
    active: false,
    stepIndex: ONBOARDING_STEPS.length - 1,
    status: 'completed',
  };
}

export function restartOnboarding(storage?: StorageLike | null): OnboardingState {
  clearOnboardingStatus(storage);
  return {
    active: true,
    stepIndex: 0,
    status: null,
  };
}
