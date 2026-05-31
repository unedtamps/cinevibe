"use client";

interface AudioWaveformProps {
  isActive: boolean;
}

export function AudioWaveform({ isActive }: AudioWaveformProps) {
  // Each bar has its own animation timing for wave effect
  const bars = [
    { height: 30, minScale: 0.3, maxScale: 0.8, duration: 0.7, delay: 0 },
    { height: 50, minScale: 0.4, maxScale: 1, duration: 0.8, delay: 0.1 },
    { height: 40, minScale: 0.3, maxScale: 0.9, duration: 0.75, delay: 0.2 },
    { height: 70, minScale: 0.5, maxScale: 1, duration: 0.85, delay: 0.15 },
    { height: 45, minScale: 0.35, maxScale: 0.95, duration: 0.7, delay: 0.25 },
    { height: 60, minScale: 0.4, maxScale: 1, duration: 0.8, delay: 0.3 },
    { height: 35, minScale: 0.3, maxScale: 0.85, duration: 0.75, delay: 0.05 },
    { height: 55, minScale: 0.4, maxScale: 0.95, duration: 0.9, delay: 0.2 },
  ];

  if (!isActive) {
    return (
      <div className="flex items-end gap-[2px] h-5 opacity-30">
        {bars.map((bar, i) => (
          <div
            key={i}
            className="w-0.5 rounded-full bg-accent/50"
            style={{ height: `${bar.height}%` }}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="flex items-end gap-[2px] h-5">
      {bars.map((bar, i) => (
        <div
          key={i}
          className="w-0.5 rounded-full bg-gradient-to-t from-primary to-secondary"
          style={{
            height: `${bar.height}%`,
            transformOrigin: 'bottom',
            animation: `wave-${i} ${bar.duration}s ease-in-out ${bar.delay}s infinite`,
          }}
        />
      ))}
      <style jsx>{`
        @keyframes wave-0 {
          0%, 100% { transform: scaleY(0.3); }
          50% { transform: scaleY(0.8); }
        }
        @keyframes wave-1 {
          0%, 100% { transform: scaleY(0.4); }
          50% { transform: scaleY(1); }
        }
        @keyframes wave-2 {
          0%, 100% { transform: scaleY(0.3); }
          50% { transform: scaleY(0.9); }
        }
        @keyframes wave-3 {
          0%, 100% { transform: scaleY(0.5); }
          50% { transform: scaleY(1); }
        }
        @keyframes wave-4 {
          0%, 100% { transform: scaleY(0.35); }
          50% { transform: scaleY(0.95); }
        }
        @keyframes wave-5 {
          0%, 100% { transform: scaleY(0.4); }
          50% { transform: scaleY(1); }
        }
        @keyframes wave-6 {
          0%, 100% { transform: scaleY(0.3); }
          50% { transform: scaleY(0.85); }
        }
        @keyframes wave-7 {
          0%, 100% { transform: scaleY(0.4); }
          50% { transform: scaleY(0.95); }
        }
      `}</style>
    </div>
  );
}
