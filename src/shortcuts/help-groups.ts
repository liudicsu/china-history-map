export interface ShortcutHelpItem {
  keys: readonly string[];
  description: string;
}

export interface ShortcutHelpGroup {
  id: string;
  title: string;
  items: readonly ShortcutHelpItem[];
}

export const SHORTCUT_HELP_GROUPS: readonly ShortcutHelpGroup[] = [
  {
    id: 'modes',
    title: '模式切换',
    items: [
      { keys: ['1'], description: '切换到探索模式' },
      { keys: ['2'], description: '切换到专题模式' },
      { keys: ['3'], description: '切换到对比模式' },
      { keys: ['4'], description: '切换到路线模式' },
      { keys: ['5'], description: '切换到课程模式' },
    ],
  },
  {
    id: 'timeline',
    title: '时间轴与关键帧',
    items: [
      { keys: ['Space'], description: '播放 / 暂停时间轴' },
      { keys: ['←', '→'], description: '上一 / 下一关键帧（政区变动年或专题章节）' },
      { keys: ['Shift', '←/→'], description: '时间轴 ±10 年' },
      { keys: ['Alt', '←/→'], description: '时间轴 ±1 年' },
      { keys: ['T'], description: '跳转并聚焦年份输入框' },
    ],
  },
  {
    id: 'tools',
    title: '搜索与地图工具',
    items: [
      { keys: ['/', 'Ctrl/Cmd+K'], description: '打开并聚焦搜索框' },
      { keys: ['L'], description: '锁定 / 解锁当前地区视野' },
      { keys: ['G'], description: '切换 3D 地形' },
      { keys: ['P'], description: '开启 / 关闭高程剖面工具' },
    ],
  },
  {
    id: 'help',
    title: '帮助与关闭',
    items: [
      { keys: ['?'], description: '打开 / 关闭快捷键帮助浮层' },
      { keys: ['Esc'], description: '逐级关闭浮层 → 卡片 → 面板 → 模式工具' },
    ],
  },
];
