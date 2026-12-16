import { useEffect, useRef, useState } from 'react';
import { listenForAnswer, speakText, stopSpeaking } from '../../utils/speechEngine';

export function useVoiceTurn(language, t, cloudSpeech) {
  const session = useRef(null);
  const [interim, setInterim] = useState('');
  const [state, setState] = useState('');
  const [error, setError] = useState('');

  useEffect(() => () => {
    session.current?.abort();
    stopSpeaking();
  }, [language]);

  function stop() {
    session.current?.abort();
    session.current = null;
    stopSpeaking();
    setState('');
    setInterim('');
    setError('');
  }

  async function turn({ prompt, format, choices, onAnswer, localSpeech }) {
    stop();
    const controller = new AbortController();
    session.current = controller;
    try {
      if (prompt) {
        setState('speaking');
        await speakText(prompt, language, null, { localOnly: localSpeech });
      }
      if (controller.signal.aborted) return;
      setState('connecting');
      const transcript = await listenForAnswer({
        language, question: prompt, format, choices, cloudSpeech, signal: controller.signal,
        onListening: () => setState('listening'),
        onProcessing: () => setState('processing'),
        onInterim: format?.startsWith('listing-') ? (text) => {
          if (!controller.signal.aborted) setInterim(text);
        } : undefined,
      });
      if (controller.signal.aborted) return;
      session.current = null;
      setInterim('');
      setState('');
      if (transcript) onAnswer(transcript);
      else setError(t.sayAgain);
    } catch {
      if (!controller.signal.aborted) {
        session.current = null;
        setInterim('');
        setState('');
        setError(t.voiceError);
      }
    }
  }

  return { turn, stop, state, error, interim };
}
