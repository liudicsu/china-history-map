import { create } from 'zustand';

/** TR-227 P1-2：交互后才需要的功能暂时打不开时，向读者展示的自然中文提示。 */
export const LAZY_LOAD_FAILURE_MESSAGE = '当前离线或网络波动，未能打开该功能，请稍后重试。';

type LazyLoadNoticeState = {
  visible: boolean;
  show: () => void;
  dismiss: () => void;
};

export const useLazyLoadNotice = create<LazyLoadNoticeState>((set) => ({
  visible: false,
  show: () => set({ visible: true }),
  dismiss: () => set({ visible: false }),
}));
