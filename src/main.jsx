import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ReactLenis } from 'lenis/react';
import 'lenis/dist/lenis.css';
import './index.css';
import App from './App.jsx';

const scrollOptions = {
  autoRaf: true,
  anchors: true,
  allowNestedScroll: true,
  stopInertiaOnNavigate: true,
};

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ReactLenis root options={scrollOptions}>
      <App />
    </ReactLenis>
  </StrictMode>
);
