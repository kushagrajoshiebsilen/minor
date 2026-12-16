import { useEffect, useRef, useState } from 'react';
import { Camera, Check, ChevronLeft, Image, Mic, MicOff, Upload, Volume2, X } from 'lucide-react';
import { prepareListingDraft } from '../../ai/aiService';
import { message } from '../../i18n/studio';
import { useLenis } from 'lenis/react';
import { getArtisanTranslations, getTranslations } from '../../i18n/languages';
import { asDataUrl, preparePhoto, request } from '../../utils/api';
import { speakText } from '../../utils/speechEngine';
import { useVoiceTurn } from './useVoiceTurn';

const steps = ['name', 'materials', 'duration', 'price', 'photo'];
const categories = ['Pottery', 'Textiles', 'Woodcraft', 'Ceramics', 'Painting', 'Leather', 'Metalwork', 'Handcrafted'];
const decimalZeros = '०૦௦౦০๐೦൦੦୦٠۰';
function numericPrice(value) {
  const digits = Array.from(value, (char) => {
    const zero = Array.from(decimalZeros).find((candidate) => char >= candidate && char.charCodeAt(0) <= candidate.charCodeAt(0) + 9);
    return zero ? String(char.charCodeAt(0) - zero.charCodeAt(0)) : char;
  }).join('').replace(/[\s,₹]/g, '');
  const matches = digits.match(/\d+(?:\.\d+)?/g);
  if (matches?.length !== 1 || /^-/.test(digits)) return 0;
  const price = Number(matches[0]);
  return Number.isInteger(price) && price <= 50_000_000 ? price : 0;
}

export default function ListingInterview({ language, t, onCancel, onPublish, beginWithVoice, money, cloudSpeech }) {
  const l = getTranslations(language);
  const a = getArtisanTranslations(language);
  const lenis = useLenis();
  const dialog = useRef(null);
  const heading = useRef(null);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState({});
  const [mode, setMode] = useState(beginWithVoice);
  const [phase, setPhase] = useState('questions');
  const [photo, setPhoto] = useState(null);
  const [enhanced, setEnhanced] = useState(null);
  const [useEnhanced, setUseEnhanced] = useState(true);
  const [photoState, setPhotoState] = useState('');
  const [draft, setDraft] = useState(null);
  const [issue, setIssue] = useState('');
  const [saving, setSaving] = useState(false);
  const [cameraStream, setCameraStream] = useState(null);
  const [voicePhoto, setVoicePhoto] = useState(false);
  const video = useRef(null);
  const liveCamera = useRef(null);
  const cameraRequest = useRef(0);
  const photoTask = useRef(null);
  const photoRevision = useRef(0);
  const publishing = useRef(false);
  const publicationKey = useRef(null);
  const draftTask = useRef(null);
  const input = useRef(null);
  const { turn, stop, state, error, interim } = useVoiceTurn(language, t, cloudSpeech);
  const key = steps[step];
  const prompts = [t.productQuestion || l.q1Prompt, t.materialQuestion || l.q2Prompt, t.durationQuestion || l.q3Prompt, t.priceQuestion || l.q4Prompt, t.photoQuestion];
  const prompt = prompts[step];
  const actualPhoto = useEnhanced && enhanced ? enhanced : photo;

  useEffect(() => {
    const panel = dialog.current;
    panel.showModal();
    heading.current?.focus({ preventScroll: true });
    lenis?.stop();
    return () => {
      panel.close();
      lenis?.start();
    };
  }, [lenis]);

  useEffect(() => () => {
    photoTask.current?.abort();
    photoRevision.current++;
    draftTask.current?.abort();
    cameraRequest.current++;
    liveCamera.current?.getTracks().forEach((track) => track.stop());
  }, []);

  useEffect(() => {
    if (cameraStream && video.current) video.current.srcObject = cameraStream;
  }, [cameraStream]);

  function responseIs(value, ...labels) {
    const normalized = (text) => text.toLocaleLowerCase().replace(/[\p{P}]/gu, '').trim();
    return labels.some((label) => label && normalized(value) === normalized(label));
  }

  function closeCamera() {
    cameraRequest.current++;
    liveCamera.current?.getTracks().forEach((track) => track.stop());
    liveCamera.current = null;
    setCameraStream(null);
  }

  async function openCamera() {
    stop();
    setIssue('');
    if (!navigator.mediaDevices?.getUserMedia) { setIssue(t.noCamera); return; }
    const version = ++cameraRequest.current;
    liveCamera.current?.getTracks().forEach((track) => track.stop());
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      if (version !== cameraRequest.current) { stream.getTracks().forEach((track) => track.stop()); return; }
      liveCamera.current = stream;
      setCameraStream(stream);
      if (mode) turn({
        prompt: t.readyPhoto, format: 'choice', choices: [{ id: 'ready', label: t.ready }],
        onAnswer: (value) => {
          if (responseIs(value, 'ready', t.ready)) capturePhoto();
          else setIssue(t.listingGuide);
        },
      });
    } catch {
      if (version === cameraRequest.current) setIssue(t.noCamera);
    }
  }

  function capturePhoto() {
    const source = video.current;
    if (!source?.videoWidth) { setIssue(t.noCamera); return; }
    stop();
    const canvas = document.createElement('canvas');
    const ratio = Math.min(1, 1400 / Math.max(source.videoWidth, source.videoHeight));
    canvas.width = Math.round(source.videoWidth * ratio);
    canvas.height = Math.round(source.videoHeight * ratio);
    canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
    const original = canvas.toDataURL('image/webp', 0.89);
    closeCamera();
    setIssue('');
    photoRevision.current++;
    setPhoto(original);
    enhance(original);
  }

  function saveAnswer(value) {
    const clean = value.trim();
    if (!clean) { setIssue(t.emptyAnswer); return; }
    if (/[?\u061F]+$/.test(clean) || /^(?:can|could|would) you |^(?:show|open) (?:me|my|orders|profile)\b/i.test(clean)) { setIssue(t.listingGuide); return; }
    const final = key === 'price' ? numericPrice(clean) : clean;
    if (key === 'price' && !final) { setIssue(t.invalidPrice); return; }
    if (answers[key] !== final) setDraft(null);
    setAnswers((current) => ({ ...current, [key]: final }));
    setIssue('');
    setStep(step + 1);
  }

  function editAnswer(field, value) {
    stop();
    setIssue('');
    setDraft(null);
    setAnswers((current) => ({ ...current, [field]: value }));
  }

  function listen() {
    setIssue('');
    if (state) { stop(); return; }
    setMode(true);
    turn({ prompt, format: 'listing-' + key, onAnswer: saveAnswer });
  }

  // Each committed question starts exactly one voice turn. A failed or silent turn stays on the same question.
  useEffect(() => {
    if (phase !== 'questions' || !mode) return;
    if (key === 'photo') {
      if (!photo) {
        turn({
          prompt: t.cameraQuestion || prompt, format: 'choice',
          choices: [{ id: 'camera', label: t.openCameraVoice || t.camera }],
          onAnswer: (value) => {
            if (responseIs(value, 'camera', t.openCameraVoice, t.camera)) openCamera();
            else setIssue(t.photoOnly);
          },
        });
      }
      return;
    }
    turn({ prompt, format: 'listing-' + key, onAnswer: saveAnswer });
    // The voice turn intentionally uses this question's captured answer state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, language, phase]);

  function moveBack() {
    stop();
    setIssue('');
    closeCamera();
    if (phase === 'review') { setVoicePhoto(false); setPhase('questions'); return; }
    if (step === 0) return;
    const previous = step - 1;
    setStep(previous);
  }

  async function enhance(original) {
    photoTask.current?.abort();
    const controller = new AbortController();
    photoTask.current = controller;
    setEnhanced(null);
    setUseEnhanced(true);
    setPhotoState('cleaning');
    try {
      const result = await request('/api/image/enhance', { method: 'POST', body: { image: original }, signal: controller.signal });
      const updated = await asDataUrl(result);
      if (controller.signal.aborted) return;
      setEnhanced(updated);
      setPhotoState('');
      if (mode) setVoicePhoto(true);
    } catch {
      if (!controller.signal.aborted) setPhotoState('error');
    }
  }

  async function handlePhoto(event) {
    const selected = event.target.files?.[0];
    event.target.value = '';
    if (!selected) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(selected.type) || selected.size > 10 * 1024 * 1024) {
      setIssue(t.photoUnreadable);
      return;
    }
    stop();
    closeCamera();
    setVoicePhoto(false);
    setIssue('');
    photoTask.current?.abort();
    setPhoto(null);
    setEnhanced(null);
    setPhotoState('cleaning');
    const revision = ++photoRevision.current;
    try {
      const original = await preparePhoto(selected, 1400);
      if (revision !== photoRevision.current) return;
      setPhoto(original);
      await enhance(original);
    } catch {
      if (revision !== photoRevision.current) return;
      setPhotoState('');
      setIssue(t.photoUnreadable);
    }
  }

  async function review(image = actualPhoto) {
    if (typeof image !== 'string') { setIssue(t.noPhoto); return; }
    if (photoState === 'cleaning' && useEnhanced) return;
    stop();
    setIssue('');
    setVoicePhoto(false);
    setPhase('processing');
    const controller = new AbortController();
    draftTask.current = controller;
    let result = null;
    try {
      const photoPreview = await preparePhoto(await (await fetch(image)).blob(), 480, 0.78);
      result = await prepareListingDraft({ ...answers, image: photoPreview, language }, controller.signal);
    } catch {}
    if (controller.signal.aborted) return;
    setDraft(draft || {
      title: answers.name,
      description: result?.description || [answers.materials, answers.duration].filter(Boolean).join('. '),
      category: categories.includes(result?.category) ? result.category : 'Handcrafted',
      price: answers.price,
    });
    setPhase('review');
  }

  async function publish(value = draft) {
    if (publishing.current) return;
    const price = numericPrice(String(value.price));
    if (!value.title?.trim() || !price) { setIssue(t.invalidPrice); return; }
    stop();
    setIssue('');
    setSaving(true);
    publishing.current = true;
    publicationKey.current ||= crypto.randomUUID();
    try {
      await onPublish({ ...value, price, image: actualPhoto, materials: [answers.materials], requestKey: publicationKey.current });
    } catch {
      setIssue(t.requestError);
      publishing.current = false;
      setSaving(false);
    }
  }

  function choosePhotoBySpeech() {
    turn({
      prompt: t.chooseVoicePhoto,
      format: 'choice',
      choices: [{ id: 'enhanced', label: t.acceptEnhanced }, { id: 'original', label: t.acceptOriginal }],
      onAnswer: (value) => {
        if (responseIs(value, 'enhanced', t.acceptEnhanced)) { setUseEnhanced(true); review(enhanced); }
        else if (responseIs(value, 'original', t.acceptOriginal)) { setUseEnhanced(false); review(photo); }
        else setIssue(t.listingGuide);
      },
    });
  }

  function confirmBySpeech() {
    turn({
      prompt: `${draft.title}. ${money(draft.price)}. ${t.confirmPublish}`,
      format: 'choice',
      choices: [{ id: 'publish', label: t.publish }],
      onAnswer: (value) => {
        if (responseIs(value, 'publish', 'yes', t.publish)) publish();
        else setIssue(t.unconfirmed);
      },
    });
  }

  useEffect(() => {
    if (phase === 'questions' && key === 'photo' && voicePhoto && enhanced) choosePhotoBySpeech();
    // One photo-choice turn per successful enhancement.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, key, enhanced, voicePhoto]);

  useEffect(() => {
    if (phase === 'review' && mode && draft) confirmBySpeech();
    // Keep editing from restarting the review prompt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const status = { speaking: t.speaking, connecting: t.voice, listening: t.listen, processing: t.processing }[state];
  const labels = { name: t.title, materials: a.q2Title, duration: t.listingDuration, price: t.price };
  const close = (event) => {
    event?.preventDefault();
    if (!publishing.current) { stop(); onCancel(); }
  };
  return <dialog ref={dialog} className="atelier-listing-dialog" aria-labelledby="atelier-listing-title"
    onCancel={close} data-lenis-prevent>
    <section className="atelier-interview" aria-busy={phase === 'processing'}>
      <header className="atelier-dialog-header">
        <h2 id="atelier-listing-title" ref={heading} tabIndex={-1}>{phase === 'review' ? t.review : t.add}</h2>
        <button className="atelier-button atelier-button--ghost" type="button" onClick={close} disabled={saving} aria-label={t.close}><X /></button>
      </header>
      {phase === 'questions' && <>
        <section className="atelier-interview-prompt" aria-labelledby="atelier-listing-question">
          <div>
            <p className="atelier-step-label">{message(t.question, { current: step + 1, total: steps.length })}</p>
            <h3 id="atelier-listing-question">{prompt}</h3>
          </div>
          <div className="atelier-actions">
            {key !== 'photo' && <button className="atelier-button" type="button" onClick={listen}>
              {state ? <MicOff aria-hidden="true" /> : <Mic aria-hidden="true" />}{state ? t.stop : t.answerVoice}
            </button>}
            <button className="atelier-button atelier-button--ghost" type="button" disabled={Boolean(state)} onClick={() => speakText(prompt, language)} aria-label={t.replay}>
              <Volume2 aria-hidden="true" />
            </button>
          </div>
        </section>
        <form className="atelier-product-form" onSubmit={(event) => {
          event.preventDefault();
          const spoken = interim;
          stop();
          if (key === 'photo') review();
          else saveAnswer(String(spoken || answers[key] || ''));
        }}>
          <div className="atelier-form-fields">
            {steps.slice(0, -1).map((field) => {
              const highlighted = key === field;
              const value = highlighted && interim ? interim : String(answers[field] ?? '');
              const common = {
                id: 'product-' + field, name: field, value, dir: 'auto',
                onChange: (event) => editAnswer(field, event.target.value),
              };
              return <div className="atelier-product-field" key={field} data-current={highlighted ? 'true' : undefined}>
                <label htmlFor={common.id}>{labels[field]}</label>
                {step > steps.indexOf(field) && value && <Check className="atelier-field-check" size={15} aria-hidden="true" />}
                {field === 'materials' ? <textarea {...common} rows={2} maxLength={750} />
                  : <input {...common} maxLength={150} inputMode={field === 'price' ? 'numeric' : undefined} />}
              </div>;
            })}
          </div>
          <section className="atelier-form-photo" aria-label={t.photo} data-current={key === 'photo' ? 'true' : undefined}>
            <h3>{t.photo}</h3>
            {!photo && !cameraStream && <div className="atelier-photo-placeholder" aria-hidden="true"><Image /></div>}
            <input ref={input} hidden type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={handlePhoto} />
            <div className="atelier-actions">
              <button className="atelier-button" type="button" onClick={() => input.current.click()}><Upload aria-hidden="true" />{t.upload}</button>
              <button className="atelier-button" type="button" onClick={openCamera}>
                <Camera aria-hidden="true" />{t.camera}
              </button>
            </div>
            {cameraStream && <div className="atelier-camera">
              <video ref={video} autoPlay muted playsInline aria-label={t.photo} />
              <div className="atelier-actions">
                <button className="atelier-button atelier-button--primary" type="button" onClick={capturePhoto}>{t.capture}</button>
                <button className="atelier-button" type="button" onClick={() => { stop(); closeCamera(); }}>{t.cancel}</button>
              </div>
            </div>}
            {photoState && <p className="atelier-photo-status" role="status">{photoState === 'cleaning' ? t.cleaning : t.photoError}</p>}
            {photo && <div className="atelier-photo-grid">
              <button type="button" aria-pressed={!useEnhanced || !enhanced} onClick={() => setUseEnhanced(false)}>
                <img src={photo} alt="" /><span>{t.original}</span>
              </button>
              {enhanced && <button type="button" aria-pressed={useEnhanced} onClick={() => setUseEnhanced(true)}>
                <img src={enhanced} alt="" /><span>{t.enhanced}</span>
              </button>}
            </div>}
            <div className="atelier-actions">
              {key === 'photo' && enhanced && <button type="button" className="atelier-button" onClick={() => state ? stop() : choosePhotoBySpeech()}>
                {state ? t.stop : t.answerVoice}
              </button>}
              {photo && photoState === 'error' && <button className="atelier-button" type="button" onClick={() => enhance(photo)}>{t.retry}</button>}
            </div>
          </section>
          <footer className="atelier-form-footer">
            <p role="status">{issue || error || status}</p>
            <div className="atelier-actions">
              {step > 0 && <button className="atelier-button atelier-button--ghost" type="button" onClick={moveBack}><ChevronLeft aria-hidden="true" />{t.back}</button>}
              <button className="atelier-button atelier-button--primary" type="submit"
                disabled={key === 'photo' && (!actualPhoto || (photoState === 'cleaning' && useEnhanced))}>
                {key === 'photo' ? t.review : t.next}
              </button>
            </div>
          </footer>
        </form>
      </>}
      {phase === 'processing' && <p className="atelier-processing" role="status">{t.processing}</p>}
      {phase === 'review' && draft && <form className="atelier-review" onSubmit={(event) => { event.preventDefault(); publish(); }}>
        <img src={actualPhoto} alt={t.photo} />
        <div>
          <label className="atelier-field">{t.title}<input required maxLength={150} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label>
          <label className="atelier-field">{t.description}<textarea maxLength={2000} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label>
          <label className="atelier-field">{t.category}<select value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value })}>
            {categories.map((category) => <option key={category} value={category}>{t['cat' + category] || category}</option>)}
          </select></label>
          <label className="atelier-field">{t.price}<input required type="number" min="1" max="50000000" value={draft.price} onChange={(event) => setDraft({ ...draft, price: event.target.value })} /></label>
          <div className="atelier-actions">
            <button type="button" className="atelier-button atelier-button--ghost" onClick={moveBack} disabled={saving}><ChevronLeft aria-hidden="true" />{t.back}</button>
            <button type="submit" className="atelier-button atelier-button--primary" disabled={saving}><Check aria-hidden="true" />{saving ? t.saving : t.publish}</button>
            <button type="button" className="atelier-button" disabled={saving} onClick={() => state ? stop() : confirmBySpeech()}><Mic aria-hidden="true" />{state ? t.stop : t.publishByVoice}</button>
          </div>
          {(issue || error || status) && <p className="atelier-feedback" role="status">{issue || error || status}</p>}
        </div>
      </form>}
    </section>
  </dialog>;
}
