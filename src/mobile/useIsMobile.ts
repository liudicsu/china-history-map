import { useEffect, useState } from 'react';
import { MOBILE_BREAKPOINT_PX, isMobileViewport } from './layout-model';

const QUERY = `(max-width: ${MOBILE_BREAKPOINT_PX - 1}px)`;

function readIsMobile(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia(QUERY).matches;
  }
  return isMobileViewport(window.innerWidth);
}

/** 响应式视口检测（< 768px 为 true，>= 768px 为 false）。 */
export function useIsMobile(): boolean {
  const [mobile, setMobile] = useState<boolean>(() => readIsMobile());

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (typeof window.matchMedia === 'function') {
      const mql = window.matchMedia(QUERY);
      const update = () => setMobile(mql.matches);
      update();
      mql.addEventListener('change', update);
      return () => mql.removeEventListener('change', update);
    }
    const onResize = () => setMobile(isMobileViewport(window.innerWidth));
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return mobile;
}
