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
import './styles/knowme.css';
import './styles/draw.css';
import './styles/whack.css';
import './styles/connect.css';
import './styles/memory.css';
import './styles/auth.css';
import './styles/music.css';
import { initQuality } from './three/quality';

initQuality();

createRoot(document.getElementById('root')!).render(<App />);
