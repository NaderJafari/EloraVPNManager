import React from 'react';
import * as ReactDOMClient from 'react-dom/client';
import { Toaster } from 'react-hot-toast';
import { BrowserRouter } from 'react-router-dom';
import './ui/fonts.css';
import './ui/app.css';
import ConfigProvider from 'configProvider';

ReactDOMClient.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <Toaster position="bottom-center" toastOptions={{ className: 'toast ui', duration: 4200 }} />
      <ConfigProvider />
    </BrowserRouter>
  </React.StrictMode>
);
