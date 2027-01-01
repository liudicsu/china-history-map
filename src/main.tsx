import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from '@/app/App';
import '@/styles/global.css';

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void import('@/offline/schedule-sw')
    .then((m) => m.scheduleServiceWorkerRegistration())
    .catch(() => null);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
