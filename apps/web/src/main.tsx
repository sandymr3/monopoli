import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/outfit/wght.css';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { registerApp } from './net/update.ts';
import { usePrefs } from './store/prefs.ts';

document.documentElement.classList.toggle('calm', usePrefs.getState().calm);
registerApp();
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
