import { useMemo, useState } from 'react';
import { buildPlaceTreeFromIndex, MODERN_ADMIN_BOUNDARY_NOTICE } from '@/lib/search/place-tree';
import type { PlaceTreeProvince } from '@/lib/search/types';
import type { UnitIndex } from '@/map/unit-index';
import { TryExamples } from '@/onboarding/TryExamples';
import type { TryExample } from '@/onboarding/examples';
import './search.css';

type Props = {
  index: UnitIndex | null;
  selectedPlaceId: string | null;
  onSelectPlace: (placeId: string) => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  showExploreExamples?: boolean;
  onSelectExample?: (example: TryExample) => void;
};

export function PlaceTreePanel({
  index,
  selectedPlaceId,
  onSelectPlace,
  mobileOpen,
  onCloseMobile,
  showExploreExamples = false,
  onSelectExample,
}: Props) {
  const tree = useMemo(() => (index ? buildPlaceTreeFromIndex(index) : null), [index]);
  const [openProv, setOpenProv] = useState<string | null>('place:cn-330000');
  const [openPref, setOpenPref] = useState<string | null>('place:cn-330600');

  if (!tree) {
    return (
      <aside
        className={mobileOpen ? 'place-tree is-mobile-open' : 'place-tree'}
        data-testid="place-tree"
      >
        {showExploreExamples && onSelectExample ? (
          <TryExamples
            mode="explore"
            onSelectExample={onSelectExample}
            heading="试试看 · 探索地方"
          />
        ) : null}
        <h2>今政区树</h2>
        <p className="search-empty">索引未加载</p>
      </aside>
    );
  }

  return (
    <aside
      className={mobileOpen ? 'place-tree is-mobile-open' : 'place-tree'}
      data-testid="place-tree"
      aria-label="今政区树"
    >
      {showExploreExamples && onSelectExample ? (
        <TryExamples mode="explore" onSelectExample={onSelectExample} heading="试试看 · 探索地方" />
      ) : null}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '6px',
        }}
      >
        <h2>今政区树</h2>
        {mobileOpen && onCloseMobile ? (
          <button
            type="button"
            data-testid="place-tree-mobile-close"
            aria-label="关闭今政区树"
            onClick={onCloseMobile}
          >
            ✕
          </button>
        ) : null}
      </div>
      <p className="place-tree-notice" data-testid="place-tree-notice">
        {tree.notice || MODERN_ADMIN_BOUNDARY_NOTICE}
      </p>
      <ul className="place-tree-list">
        {tree.provinces.map((prov) => (
          <ProvinceNode
            key={prov.id}
            prov={prov}
            open={openProv === prov.id}
            openPref={openPref}
            selectedPlaceId={selectedPlaceId}
            onToggle={() => setOpenProv((id) => (id === prov.id ? null : prov.id))}
            onTogglePref={(id) => setOpenPref((cur) => (cur === id ? null : id))}
            onSelectPlace={onSelectPlace}
          />
        ))}
      </ul>
    </aside>
  );
}

function ProvinceNode({
  prov,
  open,
  openPref,
  selectedPlaceId,
  onToggle,
  onTogglePref,
  onSelectPlace,
}: {
  prov: PlaceTreeProvince;
  open: boolean;
  openPref: string | null;
  selectedPlaceId: string | null;
  onToggle: () => void;
  onTogglePref: (id: string) => void;
  onSelectPlace: (id: string) => void;
}) {
  return (
    <li data-testid={`place-prov-${prov.gbCode}`}>
      <button type="button" className="place-tree-node" onClick={onToggle}>
        {open ? '▾' : '▸'} {prov.name}
      </button>
      {open ? (
        <ul>
          {prov.prefectures.map((pref) => (
            <li key={pref.id} data-testid={`place-pref-${pref.gbCode}`}>
              <button
                type="button"
                className="place-tree-node"
                onClick={() => onTogglePref(pref.id)}
              >
                {openPref === pref.id ? '▾' : '▸'} {pref.name}
              </button>
              {openPref === pref.id ? (
                <ul>
                  {pref.counties.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        className={
                          selectedPlaceId === c.id
                            ? 'place-tree-county is-selected'
                            : 'place-tree-county'
                        }
                        data-testid={`place-county-${c.gbCode}`}
                        data-place-id={c.id}
                        onClick={() => onSelectPlace(c.id)}
                      >
                        {c.name}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}
