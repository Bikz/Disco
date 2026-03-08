import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { DiscoCloudProvider } from './components/providers/DiscoCloudProvider';
import './styles/global.css';

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <DiscoCloudProvider>
      <App />
    </DiscoCloudProvider>
  </React.StrictMode>,
);
