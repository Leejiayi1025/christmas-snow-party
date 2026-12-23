import { createRoot } from 'react-dom/client';
import '@fontsource/zcool-kuaile/400.css';
import '@fontsource/fredoka/latin-500.css';
import '@fontsource/fredoka/latin-600.css';
import '@fontsource/fredoka/latin-700.css';
import App from './App';
import './styles/global.css';
import './styles/home.css';
import './styles/game.css';
import './styles/quiz.css';
import './styles/truth.css';
import './styles/race.css';
import './styles/draw.css';
import './styles/whack.css';
import './styles/connect.css';
import './styles/memory.css';
import './styles/auth.css';
import './styles/music.css';
import { initQuality } from './three/quality';

initQuality();

// 新版 Service Worker 接管后自动刷新一次（仅当页面原本就由旧 SW 控制，避免首次安装时多余刷新）
if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloaded) return;
    reloaded = true;
    window.location.reload();
  });
}

createRoot(document.getElementById('root')!).render(<App />);
