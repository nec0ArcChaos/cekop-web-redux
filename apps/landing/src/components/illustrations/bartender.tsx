import { lineArt } from "./line-art";

/** The bartender from the counter up. Used in the hero and in the portrait. */
export function Bartender() {
  return (
    <g {...lineArt}>
      <path
        fill="var(--art-paper)"
        d="M88 334c-9-24 2-62 43-77 9-3 17-4 23-7 9 9 23 9 32 0 6 3 14 4 23 7 41 15 52 53 43 77z"
      />
      <path
        d="M140 291c-2-13 0-24 7-35M200 291c2-13 0-24-7-35"
        strokeWidth="15"
      />
      <path
        d="M140 291c-2-13 0-24 7-35M200 291c2-13 0-24-7-35"
        stroke="var(--art-blue)"
        strokeWidth="7"
      />
      <path fill="var(--art-blue)" d="M133 289c25 4 50 4 74 0l6 45h-86z" />
      <path
        fill="var(--art-skin)"
        d="M155 236c1 6 0 11-1 16 9 10 23 10 32 0-1-5-2-10-1-16z"
      />
      <path
        fill="var(--art-blue)"
        d="M170 264c-7-6-13-9-19-9-2 6-2 13 0 19 6 0 12-4 19-10 7 6 13 10 19 10 2-6 2-13 0-19-6 0-12 3-19 9z"
      />

      <g transform="rotate(4 170 204)">
        <path
          fill="var(--art-skin)"
          d="M127 198c-12-4-16 18-1 20M213 198c12-4 16 18 1 20"
        />
        <path
          fill="var(--art-skin)"
          d="M170 157c27-1 45 18 45 45 0 28-18 46-45 46s-45-18-45-46c0-27 18-46 45-45z"
        />
        <path
          fill="var(--art-line)"
          d="M124 204c-8-36 14-60 47-60 32 0 53 22 45 59-5-5-9-11-11-20-9 5-21 6-33 2 3-3 5-6 6-9-11 8-21 10-32 12-10 2-17 7-22 16z"
        />
        <path d="M146 197c4-4 9-4 14-1M180 196c4-3 9-3 14 1" strokeWidth="3" />
        <g fill="var(--art-line)" stroke="none">
          <circle cx="154" cy="208" r="4.5" />
          <circle cx="188" cy="208" r="4.5" />
        </g>
        <g fill="var(--art-blush)" stroke="none">
          <ellipse cx="142" cy="220" rx="7" ry="5" />
          <ellipse cx="199" cy="220" rx="7" ry="5" />
        </g>
        <path d="M158 223c7 8 18 8 26 0" />
      </g>

      <path
        fill="var(--art-paper)"
        stroke="none"
        d="M106 305c22 2 43 5 64 5s42-3 64-5c12 4 18 18 15 27H91c-3-9 3-23 15-27z"
      />
      <path d="M117 284c3 10 0 17-9 21 20 3 36 5 50 5M223 284c-3 10 0 17 9 21-20 4-36 6-54 6" />
      <path
        fill="var(--art-skin)"
        d="M180 310c-12-3-30-1-31 9-1 11 16 15 32 13z"
      />
      <path d="M153 317c5-1 9-1 13 0M154 325c4-1 8-1 12 0" strokeWidth="2.5" />
    </g>
  );
}
