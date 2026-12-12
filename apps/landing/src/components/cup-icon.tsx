type CupIconProps = { size: number };

export function CupIcon({ size }: CupIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path
        fill="var(--surface)"
        d="M6 14.5c8-.6 16-.6 23 0 .3 4 .2 7-.2 10-.6 5-4 8.5-9 8.5h-4.5c-5 0-8.5-3.5-9-8.5-.4-3-.5-6-.3-10z"
      />
      <path d="M29.5 17.5c6-.8 6.5 8.3-.8 8.3" />
      <path
        stroke="var(--accent)"
        d="M13.5 5.5c-2 2 2 3 0 5M21 5.5c-2 2 2 3 0 5"
      />
    </svg>
  );
}
