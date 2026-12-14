import { studioCopy } from '../../i18n/studio';
import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowRight } from 'lucide-react';
import { useLenis } from 'lenis/react';
import './editorial-intro.css';

const MOBILE_FILM = '(max-width: 760px), (pointer: coarse)';
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const clamp = (value) => Math.max(0, Math.min(1, value));

export default function EditorialIntroSplash({ landingRef, onUnavailable, language }) {
  const t = studioCopy(language);
  const [reducedMotion, setReducedMotion] = useState(
    () => window.matchMedia(REDUCED_MOTION).matches,
  );
  // Keep the selected source when the phone rotates to avoid fetching a second clip.
  const [mobileFilm] = useState(() => window.matchMedia(MOBILE_FILM).matches || navigator.connection?.saveData === true);
  const filmFps = mobileFilm ? 15 : 30;
  const trackRef = useRef(null);
  const stageRef = useRef(null);
  const videoRef = useRef(null);
  const progressRef = useRef(null);
  const lenis = useLenis();

  useEffect(() => {
    const preference = window.matchMedia(REDUCED_MOTION);
    const update = () => setReducedMotion(preference.matches);
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (reducedMotion) return;

    const track = trackRef.current;
    const stage = stageRef.current;
    const video = videoRef.current;
    const progressBar = progressRef.current;
    let start = 0;
    let travel = 0;
    let revealDistance = 1;
    let playbackDistance = 1;
    let lastFrame = 0;
    let requestedFrame = 0;
    let lastOpacity;
    let lastProgress;
    let hasStartedReveal = false;

    // Keep a single seek in flight and render the latest requested frame when it settles.
    function seekToRequestedFrame() {
      if (!Number.isFinite(video.duration) || video.seeking) return;
      const time = Math.min((requestedFrame + 0.5) / filmFps, video.duration - 0.001);
      if (Math.abs(video.currentTime - time) > 0.01) video.currentTime = time;
    }

    function update(scroll) {
      const distance = Math.max(0, scroll - start);
      const progress = clamp(distance / playbackDistance);
      const reveal = clamp((distance - travel + revealDistance) / revealDistance);
      const opacity = Math.round((1 - reveal * reveal * (3 - 2 * reveal)) * 1000) / 1000;
      const progressValue = Math.round(progress * 1000) / 1000;
      const isRevealing = reveal > 0.06;

      if (opacity !== lastOpacity) {
        stage.style.opacity = opacity;
        if (opacity === 0 || lastOpacity === 0) stage.inert = opacity === 0;
        lastOpacity = opacity;
      }
      if (isRevealing !== hasStartedReveal) {
        stage.classList.toggle('scroll-intro__stage--revealing', isRevealing);
        hasStartedReveal = isRevealing;
      }
      if (progressValue !== lastProgress) {
        progressBar.style.transform = `scaleX(${progressValue})`;
        lastProgress = progressValue;
      }
      const frame = Math.round(progress * lastFrame);
      if (frame !== requestedFrame) {
        requestedFrame = frame;
        seekToRequestedFrame();
      }
    }

    function measure() {
      const rect = track.getBoundingClientRect();
      const stageHeight = stage.offsetHeight;
      start = rect.top + window.scrollY;
      travel = Math.max(1, rect.height - stageHeight);
      revealDistance = Math.max(1, Math.min(travel, stageHeight * 0.9));
      playbackDistance = Math.max(1, travel - revealDistance * 0.62);
      if (Number.isFinite(video.duration)) {
        lastFrame = Math.max(0, Math.ceil(video.duration * filmFps - 0.01) - 1);
      }
      update(window.scrollY);
    }

    const syncNativeScroll = () => update(window.scrollY);
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    observer.observe(stage);
    video.addEventListener('loadedmetadata', measure);
    video.addEventListener('seeked', seekToRequestedFrame);
    const unsubscribe = lenis?.on('scroll', ({ scroll }) => update(scroll));
    if (!lenis) window.addEventListener('scroll', syncNativeScroll, { passive: true });
    measure();

    return () => {
      observer.disconnect();
      unsubscribe?.();
      if (!lenis) window.removeEventListener('scroll', syncNativeScroll);
      video.removeEventListener('loadedmetadata', measure);
      video.removeEventListener('seeked', seekToRequestedFrame);
    };
  }, [lenis, reducedMotion, filmFps]);

  function skipIntro() {
    const landing = landingRef.current;
    if (!landing) return;
    landing.focus({ preventScroll: true });
    if (lenis) lenis.scrollTo(landing, { immediate: true });
    else landing.scrollIntoView();
  }

  if (reducedMotion) return null;

  return (
    <section ref={trackRef} className="scroll-intro" aria-label={t.intro}>
      <div ref={stageRef} className="scroll-intro__stage">
        <video
          ref={videoRef}
          src={`${import.meta.env.BASE_URL}media/karigarbazaar-scroll${mobileFilm ? '-mobile' : ''}.mp4`}
          poster={`${import.meta.env.BASE_URL}media/karigarbazaar-scroll-poster.webp`}
          muted
          playsInline
          preload="auto"
          onError={onUnavailable}
          className="scroll-intro__video"
          aria-hidden="true"
        />
        <div className="scroll-intro__shade" aria-hidden="true" />
        <div className="scroll-intro__header">
          <span className="scroll-intro__brand font-display">KarigarBazaar</span>
          <button type="button" onClick={skipIntro} className="scroll-intro__skip">
            {t.skipIntro} <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>
        <div className="scroll-intro__footer" aria-hidden="true">
          <span><ArrowDown size={15} /> {t.scrollExplore}</span>
          <div className="scroll-intro__progress">
            <div ref={progressRef} />
          </div>
        </div>
      </div>
    </section>
  );
}
