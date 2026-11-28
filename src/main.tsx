/**
 * Punto de entrada principal de la aplicación React.
 * Monta el componente raíz <App /> envuelto en <ErrorBoundary> sobre #root.
 */
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

// Renderiza la aplicación completa en el contenedor raíz del DOM
createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
