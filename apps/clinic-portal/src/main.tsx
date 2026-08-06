import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import '@aarogyaone/ui/styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
