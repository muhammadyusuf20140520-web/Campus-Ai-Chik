import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { initDynamicTheme } from './lib/themeEngine.ts';
import './index.css';

// Synchronously initialize the visit's dynamic visual theme before first paint (zero flash)
const initialTheme = initDynamicTheme();

createRoot(document.getElementById('root')!).render(<App initialTheme={initialTheme} />);
