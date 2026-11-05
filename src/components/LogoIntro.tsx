// ─────────────────────────────────────────────────────────────
// RUCHI — animated opening mark (boot intro)
// ─────────────────────────────────────────────────────────────
// The first thing a returning visitor sees. Rather than fading a finished
// picture in, the mark DRAWS itself, in the order a cook would build it:
//
//   cream wash → bowl → foot → stem → leaf-1 → leaf-2 → steam → RUCHI
//
// Each outline is stroked with SVG path-length normalisation (pathLength="1"
// turns dasharray 1 into "exactly this whole outline"), and each shape's fill
// settles a beat after its own line finishes, so nothing appears as a flat
// cut-out. The wordmark letters then step up one at a time and a hairline
// rule opens beneath them.
//
// Note: the rim + opening are fill-only (they resolve as the bowl closes),
// so they are not in the stroked draw sequence — only the bowl, foot, stem,
// both leaves and both steam wisps are drawn.
//
// Purely CSS + inline SVG: no image request, no JS animation loop, no layout
// shift, no 3D engine. It plays once per app open — <SafeArea /> renders it
// only while the boot splash is up, so navigation can never replay it.
// Reduced motion collapses the whole sequence to its final frame (the global
// reduce block zeroes animation-delay as well as duration).
//
// The artwork is the SAME geometry as public/ruchi-logo.svg (the canonical
// icon asset used everywhere else). src/lib/branding.test.ts compares the
// path data in both files, so the intro can never drift from the mark.

const WORD = ["R", "U", "C", "H", "I"] as const;

export function LogoIntro() {
  return (
    <div id="boot-splash" className="boot-splash" aria-hidden>
      <div className="intro-inner">
        <div className="intro-mark">
          <svg viewBox="0 0 512 512" focusable="false" aria-hidden="true">
            <g transform="translate(-6 -10)">
              {/* ── Steam — the last thing drawn, the first thing you notice ── */}
              <g opacity={0.18}>
                <path
                  className="intro-draw intro-d-steam-1"
                  d="M214 262 C200 238 220 220 208 196 C203 185 208 174 216 167"
                  pathLength={1}
                  stroke="#422719"
                  strokeWidth={9}
                />
                <path
                  className="intro-draw intro-d-steam-2"
                  d="M258 258 C248 240 262 226 254 208"
                  pathLength={1}
                  stroke="#422719"
                  strokeWidth={7}
                  opacity={0.7}
                />
              </g>

              {/* ── Leaf sprig: stem first, then each leaf's outline, then fill ── */}
              <path
                className="intro-draw intro-d-stem"
                d="M370 300 C392 258 416 226 448 198"
                pathLength={1}
                stroke="#35452D"
                strokeWidth={12}
              />
              <path
                className="intro-draw intro-d-leaf-1"
                d="M388 250 C394 222 414 202 442 192 C438 220 420 242 396 254 C391 256 388 254 388 250 Z"
                pathLength={1}
                stroke="#858744"
                strokeWidth={5}
              />
              <path
                className="intro-fill intro-f-leaf-1"
                d="M388 250 C394 222 414 202 442 192 C438 220 420 242 396 254 C391 256 388 254 388 250 Z"
                fill="#858744"
              />
              <path
                className="intro-draw intro-d-leaf-2"
                d="M424 212 C430 184 452 162 476 152 C474 182 458 204 434 216 C428 219 425 217 424 212 Z"
                pathLength={1}
                stroke="#35452D"
                strokeWidth={5}
              />
              <path
                className="intro-fill intro-f-leaf-2"
                d="M424 212 C430 184 452 162 476 152 C474 182 458 204 434 216 C428 219 425 217 424 212 Z"
                fill="#35452D"
              />

              {/* ── Bowl: the arc is drawn, then the terracotta pours in ── */}
              <path
                className="intro-draw intro-d-bowl"
                d="M96 288 C102 378 168 428 252 428 C336 428 402 378 408 288 Z"
                pathLength={1}
                stroke="#C9562B"
                strokeWidth={7}
              />
              <path
                className="intro-fill intro-f-bowl"
                d="M96 288 C102 378 168 428 252 428 C336 428 402 378 408 288 Z"
                fill="#C9562B"
              />

              {/* Rim and opening resolve as the arc closes — solid forms, not lines. */}
              <ellipse
                className="intro-fill intro-f-rim"
                cx="252"
                cy="288"
                rx="156"
                ry="30"
                fill="#422719"
              />
              <ellipse
                className="intro-fill intro-f-opening"
                cx="252"
                cy="284"
                rx="126"
                ry="16"
                fill="#FBF4E9"
              />

              {/* ── Foot: outline, then the deeper terracotta ── */}
              <path
                className="intro-draw intro-d-foot"
                d="M228 428 h48 a10 10 0 0 1 0 20 h-48 a10 10 0 0 1 0 -20 z"
                pathLength={1}
                stroke="#A8431F"
                strokeWidth={6}
              />
              <path
                className="intro-fill intro-f-foot"
                d="M228 428 h48 a10 10 0 0 1 0 20 h-48 a10 10 0 0 1 0 -20 z"
                fill="#A8431F"
              />
            </g>
          </svg>
        </div>

        {/* Wordmark — letters step up in sequence, never bounce. */}
        <span className="intro-word">
          {WORD.map((letter, i) => (
            <span
              key={letter + i}
              className="intro-letter"
              style={{ animationDelay: `${1000 + i * 40}ms` }}
            >
              {letter}
            </span>
          ))}
        </span>

        <span className="intro-rule" />
        <span className="intro-tagline">Let&apos;s cook</span>
      </div>
    </div>
  );
}
