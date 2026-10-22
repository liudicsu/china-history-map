import { AiNotice } from '@/app/AiNotice';
import { MVP_RANGE } from '@/config';

const MVP_START = MVP_RANGE[0];
const MVP_END = MVP_RANGE[1] - 1;

export default function App() {
  return (
    <div className="app-shell">
      <header className="app-header">
        <h1>舆图千年</h1>
      </header>
      <main className="app-main">
        <p>
          历史地图将在 M1 版本上线。MVP 覆盖范围：{MVP_START}–{MVP_END} 年。
        </p>
      </main>
      <AiNotice />
    </div>
  );
}
