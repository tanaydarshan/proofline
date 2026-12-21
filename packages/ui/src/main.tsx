import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { view } from '@forge/bridge';
import { App } from './App';
import './styles.css';

// Atlassian design tokens (light and dark). The UI still renders if this fails.
view.theme.enable().catch((error: unknown) => {
  console.warn('ProofLine: theme tokens unavailable', error);
});

const root = document.getElementById('root');
if (!root) throw new Error('ProofLine: #root element missing from index.html');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>
);
