export function BrandMark({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M14 3L25 23H3L14 3Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="14" cy="16.5" r="3.2" stroke="#1F6B56" strokeWidth="1.4" />
      <circle cx="14" cy="16.5" r="1" fill="#E35B3F" />
    </svg>
  );
}
