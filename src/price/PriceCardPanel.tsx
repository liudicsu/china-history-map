import { useEffect, useMemo, useRef, useState } from 'react';
import { useDialogFocus } from '@/a11y/useDialogFocus';
import { AiBadge } from '@/app/AiBadge';
import {
  ALL_CURRENCY_UNITS,
  CURRENCY_UNIT_LABELS,
  convertCurrency,
  DEFAULT_MODERN_ANCHORS,
  evaluatePrice,
  fetchModernAnchors,
  formatIntervalRmb,
  formatIntervalUsd,
  formatPriceNumber,
  getPresetById,
  HISTORICAL_PRICE_PRESETS,
  selectPresetForYear,
  type CurrencyUnit,
  type ModernAnchors,
  type PriceMethodId,
  type PricePurpose,
} from '@/lib/price';
import { usePriceCard } from '@/store/price-card';
import './price-card.css';

type Props = {
  year: number;
};

const METHOD_ORDER: readonly PriceMethodId[] = ['rice', 'wage', 'silver', 'gdp_share'];

const METHOD_ICONS: Readonly<Record<PriceMethodId, string>> = {
  rice: '🍚',
  wage: '🛠',
  silver: '🥈',
  gdp_share: '📈',
};

const METHOD_NAMES: Readonly<Record<PriceMethodId, string>> = {
  rice: '米价法',
  wage: '工资法',
  silver: '白银法（仅作参考）',
  gdp_share: 'GDP 份额法',
};

function confidenceBadge(c: 'high' | 'medium' | 'low' | 'none'): string {
  if (c === 'high') return '●●● 高';
  if (c === 'medium') return '●●○ 中';
  if (c === 'low') return '●○○ 低';
  return '○○○ 无';
}

function formatTargetRange(lo: number, hi: number, unitLabel: string): string {
  if (Math.abs(hi - lo) < 1e-9) {
    return formatPriceNumber(lo) + ' ' + unitLabel;
  }
  return formatPriceNumber(lo) + '–' + formatPriceNumber(hi) + ' ' + unitLabel;
}

export function PriceCardPanel({ year }: Props) {
  const open = usePriceCard((s) => s.open);
  const activeTab = usePriceCard((s) => s.activeTab);
  const selectedPresetId = usePriceCard((s) => s.selectedPresetId);
  const purpose = usePriceCard((s) => s.purpose);
  const closeCard = usePriceCard((s) => s.closeCard);
  const setActiveTab = usePriceCard((s) => s.setActiveTab);
  const setSelectedPresetId = usePriceCard((s) => s.setSelectedPresetId);
  const setPurpose = usePriceCard((s) => s.setPurpose);

  const panelRef = useRef<HTMLElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useDialogFocus({
    open,
    containerRef: panelRef,
    initialFocusRef: closeBtnRef,
    onEscape: closeCard,
  });

  const [anchors, setAnchors] = useState<ModernAnchors>(DEFAULT_MODERN_ANCHORS);
  const [qtyText, setQtyText] = useState('1');
  const [unitSelection, setUnitSelection] = useState<{
    presetId: string | null;
    from: CurrencyUnit;
    to: CurrencyUnit;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetchModernAnchors()
      .then((loaded) => {
        if (active) setAnchors(loaded);
      })
      .catch(() => {
        // Keep DEFAULT_MODERN_ANCHORS parsed from data-src/econ/modern-anchors.yaml
      });
    return () => {
      active = false;
    };
  }, []);

  const activePreset = useMemo(() => {
    if (selectedPresetId) return getPresetById(selectedPresetId);
    return selectPresetForYear(year);
  }, [selectedPresetId, year]);

  const activePresetId = activePreset?.id ?? null;
  const defaultFromUnit: CurrencyUnit = activePreset?.defaultUnit ?? 'liang_silver';
  const defaultToUnit: CurrencyUnit = defaultFromUnit === 'wen' ? 'shi_rice' : 'wen';
  const fromUnit: CurrencyUnit =
    unitSelection && unitSelection.presetId === activePresetId
      ? unitSelection.from
      : defaultFromUnit;
  const toUnit: CurrencyUnit =
    unitSelection && unitSelection.presetId === activePresetId ? unitSelection.to : defaultToUnit;

  const cardEval = useMemo(
    () =>
      evaluatePrice({
        preset: activePreset,
        year: selectedPresetId ? activePreset?.representativeYear : year,
        quantity: 1,
        unit: activePreset?.defaultUnit ?? 'wen',
        purpose,
        anchors,
      }),
    [activePreset, selectedPresetId, year, purpose, anchors],
  );

  const parsedQty = Number(qtyText);
  // 区分「输入数量无效」与「史料缺少比价」（TR-218 P2-3）。
  const qtyInvalid = qtyText.trim() === '' || !Number.isFinite(parsedQty) || parsedQty <= 0;
  const converterEval = useMemo(
    () =>
      evaluatePrice({
        preset: activePreset,
        year: selectedPresetId ? activePreset?.representativeYear : year,
        quantity: Number.isFinite(parsedQty) ? parsedQty : 0,
        unit: fromUnit,
        purpose,
        anchors,
      }),
    [activePreset, selectedPresetId, year, parsedQty, fromUnit, purpose, anchors],
  );

  const unitConversion = useMemo(() => {
    if (!activePreset) return null;
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) return null;
    return convertCurrency(activePreset, parsedQty, fromUnit, toUnit);
  }, [activePreset, parsedQty, fromUnit, toUnit]);

  if (!open) return null;

  return (
    <aside
      ref={panelRef}
      role="dialog"
      className="price-card-panel"
      data-testid="price-card-panel"
      aria-label="物价卡与换算器"
    >
      <header className="price-card-head">
        <h2>物价卡与换算器</h2>
        <div className="price-card-head-actions">
          <AiBadge />
          <button
            ref={closeBtnRef}
            type="button"
            className="price-card-close"
            data-testid="price-card-close"
            aria-label="关闭物价卡"
            onClick={closeCard}
          >
            ✕
          </button>
        </div>
      </header>

      <div className="price-card-tabs" role="tablist" aria-label="物价卡视图切换">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'card'}
          className={activeTab === 'card' ? 'is-active' : undefined}
          data-testid="price-tab-card"
          onClick={() => setActiveTab('card')}
        >
          物价卡
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'converter'}
          className={activeTab === 'converter' ? 'is-active' : undefined}
          data-testid="price-tab-converter"
          onClick={() => setActiveTab('converter')}
        >
          换算器
        </button>
      </div>

      <div className="price-card-body">
        <div className="price-controls-row">
          <div className="price-field">
            <label htmlFor="price-preset-select">年代与地区断面（严禁插值或外推）</label>
            <select
              id="price-preset-select"
              data-testid="price-preset-select"
              value={selectedPresetId ?? ''}
              onChange={(e) => setSelectedPresetId(e.target.value || null)}
            >
              <option value="">跟随当前年份（{year} 年）</option>
              {HISTORICAL_PRICE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.yearLabel} · {p.region}
                </option>
              ))}
            </select>
          </div>

          <div className="price-field">
            <label htmlFor="price-purpose-select">用途（决定默认推荐方法）</label>
            <select
              id="price-purpose-select"
              data-testid="price-purpose-select"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value as PricePurpose)}
            >
              <option value="goods">商品购买 → 默认米价法</option>
              <option value="wage_wealth">薪资与财富 → 默认工资法</option>
              <option value="fiscal_project">工程与财政 → 默认 GDP 份额法</option>
            </select>
          </div>
        </div>

        {activeTab === 'card' ? (
          <>
            {!cardEval.hasAnyReliableData ? (
              <div className="price-no-data" data-testid="price-no-data">
                <strong>无可靠数据</strong>：{year}{' '}
                年不在已考证的物价断面内（绝不插值或外推）。可在上方下拉框切换至唐开元、北宋熙宁/元祐、南宋、明万历或清
                1760/1900 断面。
              </div>
            ) : (
              <>
                <div className="price-quote-box" data-testid="price-quote">
                  <div>{cardEval.quote}</div>
                  {cardEval.quoteSource ? (
                    <div className="price-quote-source">
                      出处：{cardEval.quoteSource.locator ?? '原始文献'}
                    </div>
                  ) : null}
                </div>

                <div className="price-methods-list">
                  {METHOD_ORDER.map((methodId) => {
                    const res = cardEval.methods[methodId];
                    const isDefault = cardEval.defaultMethod === methodId;
                    if (!res) {
                      return (
                        <div
                          key={methodId}
                          className="price-method-card is-missing"
                          data-testid={'price-method-' + methodId}
                        >
                          <div className="price-method-head">
                            <span className="price-method-title">
                              {METHOD_ICONS[methodId]} {METHOD_NAMES[methodId]}
                            </span>
                            {isDefault ? (
                              <span className="price-badge is-primary">默认推荐</span>
                            ) : null}
                          </div>
                          <div>
                            <strong>无可靠数据</strong>：
                            {cardEval.methodUnavailableReasons[methodId] ?? '缺少必要换算步骤'}
                          </div>
                        </div>
                      );
                    }
                    return (
                      <div
                        key={methodId}
                        className={isDefault ? 'price-method-card is-default' : 'price-method-card'}
                        data-testid={'price-method-' + methodId}
                      >
                        <div className="price-method-head">
                          <span className="price-method-title">
                            {METHOD_ICONS[methodId]} {res.label}
                          </span>
                          <span className="price-badges">
                            {isDefault ? (
                              <span className="price-badge is-primary">默认推荐</span>
                            ) : null}
                            {res.referenceOnly ? (
                              <span className="price-badge is-ref">仅作参考</span>
                            ) : null}
                            <span className="price-badge">{confidenceBadge(res.confidence)}</span>
                          </span>
                        </div>
                        <div className="price-interval-main" data-testid={'price-rmb-' + methodId}>
                          1 {CURRENCY_UNIT_LABELS[cardEval.inputUnit]} ≈{' '}
                          {formatIntervalRmb(res.rmb)}
                        </div>
                        <div className="price-interval-usd" data-testid={'price-usd-' + methodId}>
                          约 {formatIntervalUsd(res.usdNominal)}（{res.usdNote}）
                        </div>
                        {res.subRanges && res.subRanges.length > 1 ? (
                          <ul className="price-subranges">
                            {res.subRanges.map((sr) => (
                              <li key={sr.label}>
                                {sr.label}：{formatIntervalRmb(sr.rmb)}（约{' '}
                                {formatIntervalUsd(sr.usdNominal)}）
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    );
                  })}
                </div>

                {cardEval.gapExplanation ? (
                  <div className="price-meta-note">{cardEval.gapExplanation}</div>
                ) : null}

                <div className="price-meta-note" data-testid="price-unit-chain">
                  <div>
                    <strong>单位链</strong>：{cardEval.unitChainSummary}
                  </div>
                  <div>
                    <strong>{cardEval.modernAnchorsNote}</strong>
                  </div>
                </div>

                <details className="price-details" data-testid="price-sources-details">
                  <summary>方法说明与出处（点击展开）</summary>
                  <ul>
                    {METHOD_ORDER.flatMap((id) => {
                      const m = cardEval.methods[id];
                      return m ? m.sources : [];
                    })
                      .filter(
                        (s, idx, arr) =>
                          arr.findIndex((x) => x.id === s.id && x.locator === s.locator) === idx,
                      )
                      .map((src) => (
                        <li key={src.id + '|' + (src.locator ?? '')}>
                          <strong>{src.locator ?? '原始文献'}</strong>（{src.license}）
                        </li>
                      ))}
                  </ul>
                </details>
              </>
            )}
          </>
        ) : (
          <>
            {!activePreset ? (
              <div className="price-no-data" data-testid="converter-no-data">
                <strong>无可靠数据</strong>：当前年份（{year}{' '}
                年）无已考证比价表，请先在上方选择一个历史断面。
              </div>
            ) : (
              <>
                <div className="price-field">
                  <label htmlFor="converter-qty">输入数量</label>
                  <input
                    id="converter-qty"
                    data-testid="converter-qty"
                    type="number"
                    min="0.01"
                    step="any"
                    value={qtyText}
                    onChange={(e) => setQtyText(e.target.value)}
                  />
                </div>

                <div className="price-converter-grid">
                  <div className="price-field">
                    <label htmlFor="converter-from-unit">源币种 / 实物单位</label>
                    <select
                      id="converter-from-unit"
                      data-testid="converter-from-unit"
                      value={fromUnit}
                      onChange={(e) =>
                        setUnitSelection({
                          presetId: activePresetId,
                          from: e.target.value as CurrencyUnit,
                          to: toUnit,
                        })
                      }
                    >
                      {ALL_CURRENCY_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {CURRENCY_UNIT_LABELS[u]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="price-field">
                    <label htmlFor="converter-to-unit">目标币种 / 实物单位</label>
                    <select
                      id="converter-to-unit"
                      data-testid="converter-to-unit"
                      value={toUnit}
                      onChange={(e) =>
                        setUnitSelection({
                          presetId: activePresetId,
                          from: fromUnit,
                          to: e.target.value as CurrencyUnit,
                        })
                      }
                    >
                      {ALL_CURRENCY_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {CURRENCY_UNIT_LABELS[u]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="price-converter-result" data-testid="converter-target-result">
                  {qtyInvalid ? (
                    <div
                      className="price-qty-invalid"
                      data-testid="converter-qty-invalid"
                      role="alert"
                    >
                      请输入大于 0 的数量
                    </div>
                  ) : unitConversion ? (
                    <>
                      <div>
                        <strong>
                          {qtyText} {CURRENCY_UNIT_LABELS[fromUnit]} →{' '}
                          {formatTargetRange(
                            unitConversion.targetRange.lo,
                            unitConversion.targetRange.hi,
                            CURRENCY_UNIT_LABELS[toUnit],
                          )}
                        </strong>
                      </div>
                      {unitConversion.steps.length > 0 ? (
                        <ol className="price-steps-list" data-testid="converter-steps">
                          {unitConversion.steps.map((step, i) => (
                            <li key={i}>
                              {CURRENCY_UNIT_LABELS[step.fromUnit as CurrencyUnit] ?? step.fromUnit}{' '}
                              → {CURRENCY_UNIT_LABELS[step.toUnit as CurrencyUnit] ?? step.toUnit}：{' '}
                              {step.label}
                              <span className="price-step-meta">
                                年份：{step.yearLabel} · 来源：
                                {step.source.locator ?? '原始文献'}
                              </span>
                            </li>
                          ))}
                        </ol>
                      ) : (
                        <div className="price-step-meta">同单位恒等换算</div>
                      )}
                    </>
                  ) : (
                    <div>
                      <strong>无可靠数据</strong>：所选断面（{activePreset.yearLabel}）缺少{' '}
                      {CURRENCY_UNIT_LABELS[fromUnit]} ↔ {CURRENCY_UNIT_LABELS[toUnit]}{' '}
                      的可考证比价（不编造、不外推）。
                    </div>
                  )}
                </div>

                <div className="price-methods-list" data-testid="converter-modern-results">
                  <strong>折合当代人民币 / 美元区间（全部严格为区间，无单值）：</strong>
                  {qtyInvalid ? (
                    <div className="price-qty-invalid" data-testid="converter-modern-qty-invalid">
                      请输入大于 0 的数量
                    </div>
                  ) : !converterEval.hasAnyReliableData ? (
                    <div className="price-no-data">
                      <strong>无可靠数据</strong>：无法由所选单位推算当代购买力区间。
                    </div>
                  ) : (
                    METHOD_ORDER.map((methodId) => {
                      const res = converterEval.methods[methodId];
                      if (!res) {
                        return (
                          <div
                            key={methodId}
                            className="price-method-card is-missing"
                            data-testid={'converter-method-' + methodId}
                          >
                            {METHOD_ICONS[methodId]} {METHOD_NAMES[methodId]}：
                            <strong>无可靠数据</strong>（
                            {converterEval.methodUnavailableReasons[methodId] ?? '缺数据'}）
                          </div>
                        );
                      }
                      return (
                        <div
                          key={methodId}
                          className="price-method-card"
                          data-testid={'converter-method-' + methodId}
                        >
                          <div className="price-method-head">
                            <span className="price-method-title">
                              {METHOD_ICONS[methodId]} {res.label}
                            </span>
                            <span className="price-badge">{confidenceBadge(res.confidence)}</span>
                          </div>
                          <div className="price-interval-main">{formatIntervalRmb(res.rmb)}</div>
                          <div className="price-interval-usd">
                            约 {formatIntervalUsd(res.usdNominal)}（{res.usdNote}）
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </aside>
  );
}

export default PriceCardPanel;
