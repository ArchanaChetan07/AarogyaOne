import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { getStoredLang, setStoredLang } from './i18n';
import './styles.css';

setStoredLang(getStoredLang());

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
