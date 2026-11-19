// The Cinevibe brand mark: a play glyph in a rounded tile. Uses currentColor
// for the tile so it can pick up the primary accent where needed.
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="24" height="24" rx="7" fill="currentColor" />
      <path
        d="M9.7 7.9c0-.72.78-1.17 1.4-.81l7.1 4.1a.94.94 0 0 1 0 1.62l-7.1 4.1c-.62.36-1.4-.09-1.4-.81V7.9Z"
        fill="#fff"
      />
    </svg>
  );
}
