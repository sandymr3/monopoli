import '@fontsource-variable/atkinson-hyperlegible-next/wght.css';
import '@fontsource-variable/bricolage-grotesque/wght.css';
import '@fontsource-variable/sofia-sans-condensed/wght.css';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { registerApp } from './net/update.ts';
import { wearPrefs } from './store/prefs.ts';

wearPrefs();
registerApp();
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
