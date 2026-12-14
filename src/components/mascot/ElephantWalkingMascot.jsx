import { useEffect, useRef } from 'react';
import './elephant.css';

const ART_WIDTH = 343;
const ART_HEIGHT = 248;
const FRAME_HEIGHT = 254;
const CRUISE_SPEED = 0.28;
const STRIDE = 154;
const STANCE = 0.53;
const EASE_MS = 850;
const REST_MS = 4000;

// Draw the far legs first so the nearer ones and the saddle mask their joints.
const LEGS = [
  { hipY: 159, kneeY: 197, bend: 7, foot: [163, 241], center: 149, phase: 0.5, outline: [[116, 152], [177, 152], [192, 247], [134, 247], [133, 197]] },
  { hipY: 160, kneeY: 196, bend: -8, foot: [219, 240], center: 225, phase: 0.75, outline: [[202, 152], [261, 152], [256, 190], [252, 248], [191, 248], [204, 195]] },
  { hipY: 154, kneeY: 199, bend: 7, foot: [88, 245], center: 104, phase: 0, outline: [[92, 139], [150, 141], [130, 178], [127, 190], [113, 248], [60, 248], [61, 183], [90, 177]] },
  { hipY: 158, kneeY: 194, bend: -8, foot: [302, 240], center: 279, phase: 0.25, outline: [[252, 142], [301, 145], [315, 179], [331, 215], [332, 248], [277, 248], [267, 192], [253, 181]] },
];

const BODY = [
  [-8, -8], [351, -8], [351, 189], [322, 189], [318, 174], [307, 158], [296, 156],
  [281, 169], [266, 179], [250, 189], [211, 192], [205, 178], [190, 185], [177, 176],
  [168, 185], [151, 175], [138, 162], [119, 161], [102, 155], [91, 159], [66, 189], [-8, 189],
];

function easingDistance(time, duration, speed) {
  const progress = time / duration;
  // Integrate the smoothstep speed so the distance and speed both join the cruise cleanly.
  return speed * duration * progress ** 3 * (1 - progress / 2);
}

export default function ElephantWalkingMascot() {
  const trackRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    const track = trackRef.current;
    const context = canvasRef.current.getContext('2d');
    if (!context) return;

    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const image = new Image();
    let frame = 0;
    let rest = 0;
    let startTime;
    let spriteWidth = track.offsetWidth;
    let viewportWidth = document.documentElement.clientWidth;

    const makePath = ([[x, y], ...points]) => {
      const path = new Path2D();
      path.moveTo(x, y);
      points.forEach(([pointX, pointY]) => path.lineTo(pointX, pointY));
      path.closePath();
      return path;
    };
    function makeLayer(outline, feather) {
      const layer = document.createElement('canvas');
      layer.width = ART_WIDTH;
      layer.height = FRAME_HEIGHT;
      const mask = layer.getContext('2d');
      mask.filter = `blur(${feather}px)`;
      mask.fill(makePath(outline));
      mask.filter = 'none';
      mask.globalCompositeOperation = 'source-in';
      mask.drawImage(image, 0, 0);
      return layer;
    }

    let torso;
    let legs;

    function drawSegment(layer, from, to, startY, endY) {
      const length = to.y - from.y;
      const shear = (to.shift - from.shift) / length;
      const scaleY = 1 + (from.lift - to.lift) / length;
      const height = endY - startY;
      context.save();
      context.transform(1, 0, shear, scaleY, from.shift - shear * from.y, (1 - scaleY) * from.y - from.lift);
      context.drawImage(layer, 0, startY, ART_WIDTH, height, 0, startY, ART_WIDTH, height);
      context.restore();
    }

    function drawStep(progress) {
      context.clearRect(0, 0, ART_WIDTH, FRAME_HEIGHT);
      for (const leg of legs) {
        const { hipY, kneeY, bend, foot: [originalX, originalY] } = leg;
        const phase = (progress + leg.phase) % 1;
        const travel = STRIDE * STANCE;
        const swing = Math.max(0, (phase - STANCE) / (1 - STANCE));
        const swingEase = swing * swing * (3 - 2 * swing);
        // Match the planted foot's speed at both ends of the swing.
        const carry = STRIDE * (1 - STANCE) * swing * (1 - swing) * (1 - 2 * swing);
        const offset = phase < STANCE ? STRIDE * phase : travel * (1 - swingEase) + carry;
        const footX = leg.center - travel / 2 + offset;
        const swingArc = Math.sin(Math.PI * swing) ** 2;
        const lift = 8 * swingArc;
        const shift = footX - originalX;
        const ankleY = originalY - 18;
        const hip = { y: hipY, shift: 0, lift: 0 };
        const knee = {
          y: kneeY,
          shift: shift * (kneeY - hipY) / (ankleY - hipY) + bend * swingArc,
          lift: lift * 0.3,
        };
        const ankle = { y: ankleY, shift, lift };

        // The thigh and shin share the same knee joint. The sole moves as one piece.
        drawSegment(leg.layer, hip, knee, 0, kneeY + 1);
        drawSegment(leg.layer, knee, ankle, kneeY, ankleY + 1);
        drawSegment(leg.layer, ankle, { ...ankle, y: FRAME_HEIGHT }, ankleY, FRAME_HEIGHT);
      }
      context.drawImage(torso, 0, 0);
    }

    function tick(now) {
      startTime ??= now;
      const speed = CRUISE_SPEED * spriteWidth / ART_WIDTH;
      const distance = viewportWidth + spriteWidth;
      const easeTime = Math.min(EASE_MS, distance / speed);
      const crossing = distance / speed + easeTime;
      const elapsed = now - startTime;

      if (elapsed < crossing) {
        let travelled = speed * (elapsed - easeTime / 2);
        if (elapsed < easeTime) {
          travelled = easingDistance(elapsed, easeTime, speed);
        } else if (crossing - elapsed < easeTime) {
          travelled = distance - easingDistance(crossing - elapsed, easeTime, speed);
        }
        track.style.transform = `translateX(${travelled - spriteWidth}px)`;
        drawStep(travelled / spriteWidth * ART_WIDTH / STRIDE);
        frame = requestAnimationFrame(tick);
      } else {
        track.style.transform = `translateX(${viewportWidth}px)`;
        // No off-screen drawing between crossings.
        startTime = undefined;
        frame = 0;
        rest = window.setTimeout(resume, REST_MS);
      }
    }

    function resume() {
      cancelAnimationFrame(frame);
      window.clearTimeout(rest);
      if (preference.matches || document.hidden || !legs) return;
      frame = requestAnimationFrame(tick);
    }

    function resize() {
      spriteWidth = track.offsetWidth;
      viewportWidth = document.documentElement.clientWidth;
    }

    function motionChanged() {
      startTime = undefined;
      resume();
    }

    image.onload = () => {
      torso = makeLayer(BODY, 3);
      legs = LEGS.map((leg) => ({ ...leg, layer: makeLayer(leg.outline, 1.3) }));
      resume();
    };
    image.src = '/media/walking-elephant.png';
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', motionChanged);
    preference.addEventListener('change', motionChanged);

    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(rest);
      image.onload = null;
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', motionChanged);
      preference.removeEventListener('change', motionChanged);
    };
  }, []);

  return (
    <div ref={trackRef} className="elephant-walking-track" aria-hidden="true">
      <canvas ref={canvasRef} width={ART_WIDTH} height={FRAME_HEIGHT} className="elephant-walking-canvas" />
      <img src="/media/walking-elephant.png" alt="" width={ART_WIDTH} height={ART_HEIGHT} className="elephant-walking-still" draggable="false" />
    </div>
  );
}
