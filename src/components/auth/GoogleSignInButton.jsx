import { useEffect, useRef, useState } from 'react';
import { request } from '../../utils/api';
import { studioCopy } from '../../i18n/studio';

let loading;
function loadGoogleIdentity() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  loading ||= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => resolve(window.google.accounts.id);
    script.onerror = () => {
      script.remove();
      loading = undefined;
      reject(new Error('Google sign-in unavailable'));
    };
    document.head.append(script);
  });
  return loading;
}

export default function GoogleSignInButton({ language, role, onLoginSuccess }) {
  const t = studioCopy(language);
  const element = useRef(null);
  const settings = useRef({ role, onLoginSuccess });
  useEffect(() => { settings.current = { role, onLoginSuccess }; }, [role, onLoginSuccess]);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState(false);

  useEffect(() => {
    const target = element.current;
    const controller = new AbortController();
    const { signal } = controller;
    async function show() {
      const google = await loadGoogleIdentity();
      if (signal.aborted) return;
      const { clientId, nonce } = await request('/api/auth/google/challenge', { signal });
      if (signal.aborted) return;
      google.initialize({
        client_id: clientId,
        nonce,
        use_fedcm_for_button: true,
        callback: async ({ credential }) => {
          if (signal.aborted) return;
          try {
            const result = await request('/api/auth/google/credential', {
              method: 'POST', body: { credential, role: settings.current.role }, signal,
            });
            if (!signal.aborted) settings.current.onLoginSuccess(result.user);
          } catch {
            if (!signal.aborted) setError(true);
          }
        },
      });
      google.renderButton(target, {
        theme: 'outline', size: 'large', text: 'continue_with', locale: language,
        width: Math.min(400, Math.floor(target.clientWidth)),
      });
    }
    show().catch(() => { if (!signal.aborted) setError(true); });
    return () => {
      controller.abort();
      target.replaceChildren();
    };
  }, [language, retry]);

  return <div className="atelier-google-entry">
    <div ref={element} hidden={error} />
    {error && <div role="alert">
      <p className="atelier-feedback">{t.authFailed}</p>
      <button type="button" className="atelier-button" onClick={() => {
        setError(false);
        setRetry((count) => count + 1);
      }}>{t.retry}</button>
    </div>}
  </div>;
}
