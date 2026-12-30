import { MOBILE_MODE_OPTIONS, type MobileAppMode } from './layout-model';
import { useMobileUi } from '@/store/mobile-ui';
import { useChartDock } from '@/store/chart-dock';
import { usePriceCard } from '@/store/price-card';
import { useShortcuts } from '@/store/shortcuts';
import { useTableViews } from '@/store/table-views';

type Props = {
  currentMode: MobileAppMode;
  onModeChange: (mode: MobileAppMode) => void;
};

/**
 * DESIGN §14 移动端顶栏：
 * - 模式选择器改为下拉菜单（探索 / 专题 / 对比 / 路线 / 课程）；
 * - 菜单按钮 ≡ 收起次要工具（物价卡、3D 地形、图表坞、经济图层、高程剖面、地名树），避免顶栏溢出。
 */
export function MobileHeaderTools({ currentMode, onModeChange }: Props) {
  const menuOpen = useMobileUi((s) => s.menuOpen);
  const toggleMenu = useMobileUi((s) => s.toggleMenu);
  const setMenuOpen = useMobileUi((s) => s.setMenuOpen);
  const placeTreeOpen = useMobileUi((s) => s.placeTreeOpen);
  const setPlaceTreeOpen = useMobileUi((s) => s.setPlaceTreeOpen);
  const terrainEnabled = useMobileUi((s) => s.terrainEnabled);
  const terrainDisabled = useMobileUi((s) => s.terrainDisabled);
  const terrainDisableReason = useMobileUi((s) => s.terrainDisableReason);
  const hukouEnabled = useMobileUi((s) => s.hukouEnabled);
  const caoyunEnabled = useMobileUi((s) => s.caoyunEnabled);
  const profileActive = useMobileUi((s) => s.profileActive);
  const mapActions = useMobileUi((s) => s.mapActions);

  const priceCardOpen = usePriceCard((s) => s.open);
  const togglePriceCard = usePriceCard((s) => s.toggleCard);
  const chartDockOpen = useChartDock((s) => s.open);
  const toggleChartDock = useChartDock((s) => s.toggleOpen);
  const helpOpen = useShortcuts((s) => s.helpOpen);
  const toggleHelp = useShortcuts((s) => s.toggleHelp);
  const tableViewsOpen = useTableViews((s) => s.open);
  const toggleTableViews = useTableViews((s) => s.toggleOpen);

  return (
    <div className="mobile-header-tools" data-testid="mobile-header-tools">
      <label className="mobile-mode-select-wrap">
        <span className="sr-only">模式选择</span>
        <select
          className="mobile-mode-select"
          data-testid="mobile-mode-select"
          aria-label="切换模式"
          value={currentMode}
          onChange={(event) => {
            setMenuOpen(false);
            onModeChange(event.target.value as MobileAppMode);
          }}
        >
          {MOBILE_MODE_OPTIONS.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label}
            </option>
          ))}
        </select>
      </label>

      <button
        type="button"
        className="mobile-menu-btn"
        data-testid="mobile-menu-toggle"
        aria-label="更多工具菜单"
        aria-expanded={menuOpen}
        onClick={toggleMenu}
      >
        ≡
      </button>

      {menuOpen ? (
        <div
          className="mobile-menu-drawer"
          data-testid="mobile-menu-drawer"
          role="menu"
          aria-label="次要工具菜单"
        >
          <button
            type="button"
            role="menuitem"
            data-testid="mobile-menu-price"
            aria-pressed={priceCardOpen}
            onClick={() => {
              togglePriceCard();
              setMenuOpen(false);
            }}
          >
            ¥ 物价卡与换算器 {priceCardOpen ? '（已开）' : ''}
          </button>

          <button
            type="button"
            role="menuitem"
            data-testid="mobile-menu-terrain"
            aria-pressed={terrainEnabled}
            disabled={terrainDisabled && !terrainEnabled}
            title={
              terrainDisabled
                ? (terrainDisableReason ?? '仅 2D 晕渲')
                : '移动端默认关闭，可手动开启'
            }
            onClick={() => {
              mapActions.toggleTerrain?.();
              setMenuOpen(false);
            }}
          >
            3D 地形：
            {terrainEnabled ? '已开启' : terrainDisabled ? '已降级 2D' : '默认关闭（点击开启）'}
          </button>

          <button
            type="button"
            role="menuitem"
            data-testid="mobile-menu-chart-dock"
            aria-pressed={chartDockOpen}
            onClick={() => {
              toggleChartDock();
              setMenuOpen(false);
            }}
          >
            图表坞 {chartDockOpen ? '（已开）' : ''}
          </button>

          <button
            type="button"
            role="menuitem"
            data-testid="mobile-menu-hukou"
            aria-pressed={hukouEnabled}
            onClick={() => {
              mapActions.toggleHukou?.();
              setMenuOpen(false);
            }}
          >
            户口密度图层 {hukouEnabled ? '（已开）' : ''}
          </button>

          <button
            type="button"
            role="menuitem"
            data-testid="mobile-menu-caoyun"
            aria-pressed={caoyunEnabled}
            onClick={() => {
              mapActions.toggleCaoyun?.();
              setMenuOpen(false);
            }}
          >
            汴河漕运图层 {caoyunEnabled ? '（已开）' : ''}
          </button>

          <button
            type="button"
            role="menuitem"
            data-testid="mobile-menu-profile"
            aria-pressed={profileActive}
            onClick={() => {
              mapActions.toggleProfile?.();
              setMenuOpen(false);
            }}
          >
            高程剖面 {profileActive ? '（绘制中）' : ''}
          </button>

          <button
            type="button"
            role="menuitem"
            data-testid="mobile-menu-place-tree"
            aria-pressed={placeTreeOpen}
            onClick={() => {
              setPlaceTreeOpen(!placeTreeOpen);
              setMenuOpen(false);
            }}
          >
            今地名树 {placeTreeOpen ? '（已开）' : ''}
          </button>

          <button
            type="button"
            role="menuitem"
            data-testid="mobile-menu-table-views"
            aria-pressed={tableViewsOpen}
            onClick={() => {
              toggleTableViews();
              setMenuOpen(false);
            }}
          >
            表格替代视图 {tableViewsOpen ? '（已开）' : ''}
          </button>

          <button
            type="button"
            role="menuitem"
            data-testid="mobile-menu-shortcuts"
            aria-pressed={helpOpen}
            onClick={() => {
              toggleHelp();
              setMenuOpen(false);
            }}
          >
            快捷键帮助（?） {helpOpen ? '（已开）' : ''}
          </button>
        </div>
      ) : null}
    </div>
  );
}
