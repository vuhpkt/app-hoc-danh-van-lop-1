import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/mali/vietnamese-400.css';
import '@fontsource/mali/vietnamese-500.css';
import '@fontsource/mali/vietnamese-600.css';
import '@fontsource/mali/vietnamese-700.css';
import '@fontsource/mali/latin-400.css';
import '@fontsource/mali/latin-500.css';
import '@fontsource/mali/latin-600.css';
import '@fontsource/mali/latin-700.css';
import App from './App';
import './index.css';

if ('serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || refreshing) return;
    refreshing = true;
    window.location.reload();
  });
  navigator.serviceWorker
    .getRegistration()
    .then((reg) => {
      reg?.waiting?.postMessage({ type: 'SKIP_WAITING' });
      void reg?.update();
    })
    .catch(() => {});
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
