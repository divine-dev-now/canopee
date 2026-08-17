// Point d'entrée de l'application React : monte l'app dans le DOM.
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { ApiError } from './api/config';
import './index.css';

// Filet de sécurité : une erreur d'API non interceptée (ex. 403 sur un endpoint
// réservé à un autre rôle) ne doit jamais remonter comme rejet non géré à
// l'utilisateur. Les erreurs réellement utiles sont déjà affichées via les
// toasts. On ne masque QUE les ApiError (pas les vrais bugs).
window.addEventListener('unhandledrejection', (e) => {
  if (e.reason instanceof ApiError) e.preventDefault();
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
