// maplibre-gl 6 resolves its worker as `new URL('./maplibre-gl-worker.mjs',
// import.meta.url)`, which breaks after Vite bundling; point it at the bundled
// worker asset and register the pmtiles protocol once per page.
import { addProtocol, setWorkerUrl } from 'maplibre-gl';
import { Protocol } from 'pmtiles';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

setWorkerUrl(workerUrl);

let pmtilesProtocolRegistered = false;

function registerPmtilesProtocol() {
  if (pmtilesProtocolRegistered) return;
  pmtilesProtocolRegistered = true;
  addProtocol('pmtiles', new Protocol().tile);
}

registerPmtilesProtocol();
