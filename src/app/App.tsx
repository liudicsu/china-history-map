import { AiNotice } from '@/app/AiNotice';
import { MapView } from '@/map/MapView';

export default function App() {
  return (
    <div className="app-shell">
      <header className="app-header">
        <h1>舆图千年</h1>
      </header>
      <main className="app-main">
        <MapView />
      </main>
      <AiNotice />
    </div>
  );
}
