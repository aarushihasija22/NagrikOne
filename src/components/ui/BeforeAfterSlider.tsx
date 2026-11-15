'use client';

import React, { useState, useRef, useCallback } from 'react';

interface BeforeAfterSliderProps {
  beforeUrl: string;
  afterUrl: string;
  aspectRatio?: string;
  className?: string;
}

export default function BeforeAfterSlider({
  beforeUrl,
  afterUrl,
  aspectRatio = '16/9',
  className = '',
}: BeforeAfterSliderProps) {
  const [sliderPosition, setSliderPosition] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleMove = useCallback((clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = clientX - rect.left;
    const position = Math.max(0, Math.min(100, (x / rect.width) * 100));
    setSliderPosition(position);
  }, []);

  const handleTouchMove = useCallback(
    (e: React.TouchEvent) => {
      handleMove(e.touches[0].clientX);
    },
    [handleMove]
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!isDragging) return;
      handleMove(e.clientX);
    },
    [isDragging, handleMove]
  );

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden rounded-xl select-none cursor-ew-resize border border-slate-300 shadow-sm ${className}`}
      style={{ aspectRatio }}
      onMouseDown={() => setIsDragging(true)}
      onMouseUp={() => setIsDragging(false)}
      onMouseLeave={() => setIsDragging(false)}
      onMouseMove={handleMouseMove}
      onTouchMove={handleTouchMove}
    >
      {/* After Image (Full width underneath) */}
      <img
        src={afterUrl}
        alt="After repair resolution proof"
        className="absolute inset-0 w-full h-full object-cover"
        draggable={false}
      />
      <div className="absolute top-2 right-2 bg-green-600/90 text-white text-[10px] font-extrabold uppercase px-2 py-0.5 rounded shadow-sm">
        After (Resolved)
      </div>

      {/* Before Image (Clipped on top) */}
      <div
        className="absolute inset-0 overflow-hidden"
        style={{ width: `${sliderPosition}%` }}
      >
        <img
          src={beforeUrl}
          alt="Before report issue"
          className="absolute inset-0 w-full h-full object-cover"
          style={{ width: containerRef.current?.clientWidth || '100%', maxWidth: 'none' }}
          draggable={false}
        />
        <div className="absolute top-2 left-2 bg-[#1E3A8A]/90 text-white text-[10px] font-extrabold uppercase px-2 py-0.5 rounded shadow-sm">
          Before (Reported)
        </div>
      </div>

      {/* Slider Divider Line */}
      <div
        className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.5)] z-20 pointer-events-none"
        style={{ left: `${sliderPosition}%` }}
      >
        {/* Handle Knob */}
        <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-white text-slate-800 shadow-lg flex items-center justify-center border-2 border-[#1E3A8A] text-xs font-black">
          &#8644;
        </div>
      </div>
    </div>
  );
}
