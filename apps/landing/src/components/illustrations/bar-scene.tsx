import { Bartender } from "./bartender";
import { lineArt } from "./line-art";
import styles from "./bar-scene.module.css";

function Wall() {
  return (
    <>
      <path
        fill="var(--art-wall)"
        d="M46 22c112-12 284-14 388-4 18 2 26 14 28 32 5 88 4 184-2 286H20C13 250 14 148 22 54c1-20 8-30 24-32z"
      />
      <path fill="var(--art-paper)" opacity="0.38" d="M247 88h52l62 246H182z" />
    </>
  );
}

function ShelfAndLamp() {
  return (
    <g {...lineArt}>
      <path d="M44 116c58-3 126 1 182-2" />
      <path
        fill="var(--art-paper)"
        d="M64 114c-2-14-2-25 0-36 9-2 18-2 27 0 2 12 2 23 0 36z"
      />
      <path
        fill="var(--art-hair)"
        stroke="none"
        d="M65 95c9-2 17 1 25-1 1 7 1 12 0 18H66c-1-6-1-11-1-17z"
      />
      <path
        fill="var(--art-blue)"
        d="M62 78c10-3 21-3 31 0l-1-10c-10-2-20-2-29 0z"
      />
      <path
        fill="var(--art-paper)"
        d="M111 94h33l-3 16c-1 3-3 4-6 4h-15c-3 0-5-1-6-4zM143 97c9-1 9 11-3 11M114 76h29l-3 14c-1 3-2 4-5 4h-13c-3 0-5-1-5-4z"
      />
      <path
        fill="var(--art-blue)"
        d="M173 114c-2-15-2-29 0-40 1-7 6-9 6-16v-9h9v9c0 7 5 9 6 16 2 11 2 25 0 40z"
      />
      <path fill="var(--art-paper)" d="M173 86h21v15h-21z" strokeWidth="3" />

      <path d="M273 18c1 14 0 27 0 40" />
      <path
        fill="var(--art-blue)"
        d="M246 88c2-19 12-31 27-31s25 12 27 31c-18 3-36 3-54 0z"
      />
      <path fill="var(--art-paper)" d="M264 90c1 9 17 9 18 0z" />
    </g>
  );
}

function SpeechBubble() {
  return (
    <g {...lineArt}>
      <path
        fill="var(--art-paper)"
        d="M392 38c36-3 62 10 62 35s-25 37-60 36c-6 0-12-1-18-2-5 8-12 14-22 18 4-8 5-16 4-25-13-6-19-15-19-27 0-22 21-33 53-35z"
      />
      <path
        stroke="var(--art-blue)"
        d="M362 64c20-1 44 1 68 0M364 83c14-1 30 1 44 0"
      />
    </g>
  );
}

function CustomerBody() {
  return (
    <g {...lineArt}>
      <path
        fill="var(--art-hair)"
        d="M323 240c-18-48 3-83 44-83s63 35 46 83c-8 11-21 15-46 15s-36-4-44-15z"
      />
      <path
        fill="var(--art-blue)"
        d="M300 336c-7-38 4-62 36-70 8-2 14-4 19-6 7 7 17 7 24 0 5 2 11 4 19 6 38 10 50 46 40 70z"
      />
      <path
        fill="var(--art-skin)"
        d="M354 246c1 5 1 9 0 13 8 7 18 7 26 0-1-4-1-8 0-13z"
      />
      <path
        fill="var(--art-skin)"
        d="M367 176c24 0 38 16 38 39 0 24-15 39-38 39s-38-15-38-39c0-23 14-39 38-39z"
      />
      <path
        fill="var(--art-hair)"
        stroke="none"
        d="M325 220c-4-32 11-52 42-52s47 20 43 52c-18-3-30-11-36-24-9 14-26 22-49 24z"
      />
      <path d="M329 219c21-2 36-9 45-23 6 13 16 20 31 23" strokeWidth="3.5" />
      <path
        d="M346 222c3 5 10 5 13 0M377 222c3 5 10 5 13 0"
        strokeWidth="3.5"
      />
      <g fill="var(--art-blush)" stroke="none">
        <ellipse cx="341" cy="233" rx="6.5" ry="4.5" />
        <ellipse cx="394" cy="233" rx="6.5" ry="4.5" />
      </g>
      <path
        fill="var(--art-paper)"
        d="M357 234c7 2 15 2 22 0-1 9-5 12-11 12s-10-3-11-12z"
        strokeWidth="3.5"
      />
    </g>
  );
}

function Counter() {
  return (
    <g {...lineArt}>
      <path fill="var(--art-paper)" d="M40 264h42l-13 21H54z" />
      <path
        fill="var(--art-pale)"
        d="M52 286h19c1 13 13 21 13 36 0 6-3 10-8 10H47c-5 0-8-4-8-10 0-15 12-23 13-36z"
      />
      <path
        fill="var(--art-hair)"
        stroke="none"
        d="M44 313c11-3 22 2 34-1 2 4 4 7 4 11 0 5-2 7-6 7H47c-4 0-6-2-6-7 0-4 1-7 3-10z"
      />

      <path
        fill="var(--art-pale)"
        d="M20 332c146-5 293-4 440 0 6 0 9 4 9 9v9H12v-9c0-5 3-9 8-9z"
      />
      <path
        fill="var(--art-blue)"
        d="M14 349c150-4 301-3 453 0-1 15-1 26-3 38-1 8-5 11-13 11-140 4-280 4-422 0-8 0-12-4-13-11-1-12-2-23-2-38z"
      />
      <path
        stroke="var(--art-paper)"
        strokeDasharray="0 17"
        strokeWidth="5"
        d="M40 375c134-4 266-3 402 0"
      />
    </g>
  );
}

function MugAndHand() {
  return (
    <g {...lineArt}>
      <path
        className={styles.steam}
        stroke="var(--art-blue)"
        d="M262 282c-7-9 5-12 0-22M279 282c-7-9 5-12 0-22"
      />
      <path
        fill="var(--art-paper)"
        d="M290 303c14-3 15 20-2 20M250 294h41c1 13 0 24-1 34-1 6-4 9-10 9h-19c-6 0-9-3-10-9-1-10-2-21-1-34z"
      />
      <path
        fill="var(--art-blue)"
        stroke="none"
        d="M320 304c32 6 62 5 90 1 18 2 32 14 28 26-40 7-82 5-120-3z"
      />
      <path d="M418 284c4 10 1 18-8 21-30 4-60 5-90-1M439 330c-40 8-84 6-121-3" />
      <path
        fill="var(--art-skin)"
        d="M322 304c-10-5-25-4-27 6-2 11 11 18 26 18z"
      />
      <path d="M299 312c5-1 9 0 12 1M302 320c4-1 7-1 10 0" strokeWidth="2.5" />
    </g>
  );
}

export function BarScene() {
  return (
    <svg
      className={styles.scene}
      viewBox="0 0 480 404"
      role="img"
      aria-label="Ilustrasi bartender ramah dan pelanggan yang sedang bercerita di meja bar"
    >
      <Wall />
      <ShelfAndLamp />
      <SpeechBubble />
      <Bartender />
      <CustomerBody />
      <Counter />
      <MugAndHand />
    </svg>
  );
}
