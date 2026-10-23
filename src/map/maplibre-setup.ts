// maplibre-gl 6 resolves its worker as `new URL('./maplibre-gl-worker.mjs',
// import.meta.url)`, which breaks after Vite bundling; point it at the bundled
// worker asset and register the pmtiles protocol once per page.
import { addProtocol, setWorkerUrl } from 'maplibre-gl';
import type { Map as MapLibreMap, StyleSpecification } from 'maplibre-gl';
import { PMTiles, Protocol } from 'pmtiles';
import { BUILD_KIND } from '@/config';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

setWorkerUrl(workerUrl);

const PMTILES_PROTOCOL_KEY = Symbol.for('china-history-map.pmtilesProtocol');
const PMTILES_PREFIX = 'pmtiles://';

function pmtilesScope(): { [key: symbol]: Protocol | undefined } {
  return globalThis as { [key: symbol]: Protocol | undefined };
}

/**
 * 每个页面只创建一个 pmtiles Protocol，并只在首次创建时注册协议，
 * 即使模块被重复加载也不会重复注册。
 */
export function getPmtilesProtocol(): Protocol {
  const scope = pmtilesScope();
  let protocol = scope[PMTILES_PROTOCOL_KEY];
  if (!protocol) {
    protocol = new Protocol();
    scope[PMTILES_PROTOCOL_KEY] = protocol;
    addProtocol('pmtiles', protocol.tile);
  }
  return protocol;
}

/**
 * 让 style 中所有 pmtiles:// 来源共用同一个 PMTiles 对象，
 * 从而共享 header / directory 缓存。可重复调用。
 */
export function sharePmtilesArchives(style: StyleSpecification): void {
  const protocol = getPmtilesProtocol();
  for (const source of Object.values(style.sources ?? {})) {
    const url = (source as { url?: unknown }).url;
    if (typeof url !== 'string' || !url.startsWith(PMTILES_PREFIX)) continue;
    const inner = url.slice(PMTILES_PREFIX.length);
    if (protocol.get(inner) === undefined) {
      protocol.add(new PMTiles(inner));
    }
  }
}

/**
 * Playwright WebKit（桌面 Safari 与 iPhone 13）在默认
 * preserveDrawingBuffer: false 下会一直显示最后一个 WebGL 帧之前的画面，
 * 只有再绘制一帧才会合成最后一帧。MapLibre 按需渲染，最后一帧瓦片到达后
 * 就停止渲染，因此该瓦片永远不显示（最小 WebGL 页面：3 帧 rAF 红/蓝/绿后
 * 停止，WebKit 显示蓝色、Chromium 显示绿色；MapLibre render 事件中
 * gl.readPixels 已是陆地色而截图仍是海色）。地图 idle 后额外重绘一帧即可。
 */
export function presentFinalFrame(map: MapLibreMap): () => void {
  let extraFramePending = false;
  const handler = () => {
    if (!extraFramePending) {
      extraFramePending = true;
      map.triggerRepaint();
    } else {
      extraFramePending = false;
    }
  };
  map.on('idle', handler);
  return () => {
    map.off('idle', handler);
  };
}

declare global {
  interface Window {
    __chmMaps?: {
      main?: import('maplibre-gl').Map;
      inset?: import('maplibre-gl').Map;
    };
  }
}

/** 仅在非 release 构建中暴露地图实例供测试使用。 */
export function exposeMapForTests(name: 'main' | 'inset', map: MapLibreMap | null): void {
  if (BUILD_KIND === 'release') return;
  window.__chmMaps = { ...(window.__chmMaps ?? {}), [name]: map ?? undefined };
}

getPmtilesProtocol();
