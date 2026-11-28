// The Cinevibe brand mark: a 35mm film frame with an inner aperture triangle.
// Uses currentColor for the frame so it adapts cleanly across light baryta and dark slate surfaces.
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
      focusable="false"
      fill="none"
    >
      <rect
        x="1.5"
        y="3"
        width="21"
        height="18"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <line x1="6" y1="3" x2="6" y2="21" stroke="currentColor" strokeWidth="1.25" />
      <line x1="18" y1="3" x2="18" y2="21" stroke="currentColor" strokeWidth="1.25" />
      <path d="M10.25 8.75L15.25 12L10.25 15.25V8.75Z" fill="currentColor" />
    </svg>
  );
}
