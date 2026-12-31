import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from '@/app/App';
import '@/styles/global.css';
import { scheduleServiceWorkerRegistration } from '@/offline/schedule-sw';

void scheduleServiceWorkerRegistration();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
