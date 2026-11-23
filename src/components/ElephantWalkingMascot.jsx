import React from 'react';

/**
 * Continuous Animated Walking Elephant Brand Mascot for KarigarBazaar
 * 
 * - Features the authentic royal folk-decorated Indian elephant uploaded by user
 * - Walks across all pages continuously from right to left (facing forward)
 * - Has a gentle natural gait bob and ground shadow
 * - Persists globally across all routes without restarting
 */
export default function ElephantWalkingMascot() {
  return (
    <div
      className="elephant-walking-track select-none pointer-events-none"
      aria-hidden="true"
    >
      <div className="elephant-walking-bob relative flex flex-col items-center">
        {/* Authentic Royal Folk Decorated Indian Elephant */}
        <img
          src="/walking-elephant.png"
          alt="Walking Royal Indian Elephant"
          className="w-[78px] h-auto sm:w-[98px] md:w-[125px] select-none filter drop-shadow-[0_4px_8px_rgba(0,0,0,0.18)]"
          draggable="false"
        />
        {/* Soft ground contact shadow */}
        <div className="w-[75%] h-1.5 bg-black/20 rounded-full blur-[1.5px] -mt-1 opacity-70" />
      </div>
    </div>
  );
}
