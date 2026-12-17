import { useState } from 'react';
import { ArrowRight, Eye, EyeOff, Store, UserRound, Volume2 } from 'lucide-react';
import { request } from '../../utils/api';
import { speakText } from '../../utils/speechEngine';
import { studioCopy } from '../../i18n/studio';
import { AtelierHeader } from '../studio/AtelierLayout';
import GoogleSignInButton from './GoogleSignInButton';

export default function EditorialLoginPage({ onLoginSuccess, onNavigateHome, language, setLanguage, allowDemo, googleMode, onDemo, preferredRole = 'seller' }) {
  const t = studioCopy(language);
  const [register, setRegister] = useState(false);
  const [role, setRole] = useState(preferredRole);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(() => new URLSearchParams(window.location.search).get('auth') === 'google-error' ? 'google' : '');

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      const result = await request(register ? '/api/register' : '/api/login', {
        method: 'POST', body: { phone, password, role, name },
      });
      onLoginSuccess(result.user);
    } catch (failure) {
      setError(failure.status === 409 ? t.accountExists : failure.status === 400 ? t.invalidLogin : register ? t.registerFailed : t.authFailed);
    } finally {
      setBusy(false);
    }
  }

  return <div className="atelier atelier-signin">
    <AtelierHeader language={language} setLanguage={setLanguage} onHome={onNavigateHome} />
    <main className="atelier-content atelier-signin__content">
      <div className="atelier-panel atelier-auth">
        <header className="atelier-auth__heading">
          <h1>{register ? t.create : t.login}</h1>
          <p>{t.loginIntro}</p>
        </header>
        <div className="atelier-pane-top">
          <div className="atelier-filters">
            <button type="button" aria-pressed={!register} onClick={() => { setRegister(false); setError(''); }}>{t.login}</button>
            <button type="button" aria-pressed={register} onClick={() => { setRegister(true); setError(''); }}>{t.create}</button>
          </div>
          <button type="button" className="atelier-button atelier-button--ghost" onClick={() => speakText(t.loginHelp, language)} aria-label={t.replay}><Volume2 /></button>
        </div>
        {allowDemo && <div className="atelier-demo-entry">
          <button type="button" className="atelier-button" onClick={onDemo}>
            <Store aria-hidden="true" />{t.demoLogin}<ArrowRight aria-hidden="true" />
          </button>
        </div>}
        <form onSubmit={submit}>
          {register && <>
            <fieldset className="atelier-field">
              <legend>{t.chooseRole}</legend>
              <div className="atelier-actions">
                <label className="atelier-button"><input type="radio" name="role" value="seller" checked={role === 'seller'} onChange={() => setRole('seller')} /><Store />{t.seller}</label>
                <label className="atelier-button"><input type="radio" name="role" value="buyer" checked={role === 'buyer'} onChange={() => setRole('buyer')} /><UserRound />{t.buyer}</label>
              </div>
            </fieldset>
            <label className="atelier-field">{role === 'seller' ? t.shopName : t.customerName}<input required value={name} autoComplete="name" maxLength="120" onChange={(event) => setName(event.target.value)} /></label>
          </>}
          <label className="atelier-field">{t.phone}<input autoComplete="tel" type="tel" required value={phone} onChange={(event) => setPhone(event.target.value)} maxLength="20" /></label>
          <label className="atelier-field">{t.password}<input type={showPassword ? 'text' : 'password'} minLength="8" maxLength="128" value={password}
            autoComplete={register ? 'new-password' : 'current-password'} required onChange={(event) => setPassword(event.target.value)} /></label>
          <div className="atelier-actions">
            <button type="submit" className="atelier-button atelier-button--primary" disabled={busy}>{busy ? t.saving : register ? t.create : t.login}</button>
            <button type="button" className="atelier-button atelier-button--ghost" aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)}>
              {showPassword ? <EyeOff /> : <Eye />}{t.showPassword}
            </button>
          </div>
        </form>
        {googleMode === 'button' && <GoogleSignInButton language={language} role={register ? role : preferredRole} onLoginSuccess={onLoginSuccess} />}
        {googleMode === 'redirect' && <div className="atelier-demo-entry atelier-google-entry">
          <a className="atelier-button" href={`/api/auth/google?role=${register ? role : preferredRole}`}>
            {t.login} · Google <ArrowRight aria-hidden="true" />
          </a>
        </div>}
        {error && <p className="atelier-feedback" role="alert">{error === 'google' ? t.authFailed : error}</p>}
      </div>
    </main>
  </div>;
}
