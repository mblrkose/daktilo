import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import '@fontsource/roboto/latin-400.css';
import '@fontsource/roboto/latin-ext-400.css';
import '@fontsource/roboto/latin-500.css';
import '@fontsource/roboto/latin-ext-500.css';
import '@fontsource/roboto/latin-700.css';
import '@fontsource/roboto/latin-ext-700.css';
import '@fontsource/roboto-serif/latin-300.css';
import '@fontsource/roboto-serif/latin-ext-300.css';
import '@fontsource/courier-prime/latin-400.css';
import '@fontsource/courier-prime/latin-ext-400.css';
import '@fontsource/courier-prime/latin-700.css';
import '@fontsource/courier-prime/latin-ext-700.css';
import '@fontsource/special-elite/latin-400.css';
import '@fontsource/special-elite/latin-ext-400.css';
import '@fontsource/cutive-mono/latin-400.css';
import '@fontsource/cutive-mono/latin-ext-400.css';

import './styles/global.css';
import './styles/editor.css';
import './styles/chrome.css';
import { App } from './App';

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
