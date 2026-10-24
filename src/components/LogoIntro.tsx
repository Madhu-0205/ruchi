// ─────────────────────────────────────────────────────────────
// RUCHI — animated opening mark (boot intro)
// ─────────────────────────────────────────────────────────────
// The first thing a returning visitor sees: cream wash → the terracotta
// bowl and botanical leaf sprig assemble → steam settles → the RUCHI
// wordmark arrives. CSS-only and inline, so it starts on the server HTML
// with no extra request, no JS animation loop and no layout shift.
//
// The artwork is the SAME geometry as public/ruchi-logo.svg (the canonical
// icon asset used everywhere else). src/lib/branding.test.ts compares the
// path data in both files, so the intro can never drift from the mark.
//
// It is rendered by <SafeArea /> only while the boot splash is up, i.e.
// once per app open — never on navigation, tab switches or returns home.

export function LogoIntro() {
  return (
    <div id="boot-splash" className="boot-splash" aria-hidden>
      <div className="intro-inner">
        <div className="intro-mark">
          <svg viewBox="0 0 512 512" focusable="false" aria-hidden="true">
            <g transform="translate(-6 -10)">
              {/* steam — settles after the bowl and leaves are in place */}
              <g
                className="intro-steam"
                fill="none"
                stroke="#422719"
                strokeLinecap="round"
                opacity={0.18}
              >
                <path
                  d="M214 262 C200 238 220 220 208 196 C203 185 208 174 216 167"
                  strokeWidth={9}
                />
                <path d="M258 258 C248 240 262 226 254 208" strokeWidth={7} opacity={0.7} />
              </g>

              {/* leaf sprig — forest stem with olive + forest leaves */}
              <path
                className="intro-stem"
                d="M370 300 C392 258 416 226 448 198"
                fill="none"
                stroke="#35452D"
                strokeWidth={12}
                strokeLinecap="round"
              />
              <path
                className="intro-leaf intro-leaf-olive"
                d="M388 250 C394 222 414 202 442 192 C438 220 420 242 396 254 C391 256 388 254 388 250 Z"
                fill="#858744"
              />
              <path
                className="intro-leaf intro-leaf-forest"
                d="M424 212 C430 184 452 162 476 152 C474 182 458 204 434 216 C428 219 425 217 424 212 Z"
                fill="#35452D"
              />

              {/* bowl — terracotta body, cocoa rim, cream interior, warm foot */}
              <path
                className="intro-bowl"
                d="M96 288 C102 378 168 428 252 428 C336 428 402 378 408 288 Z"
                fill="#C9562B"
              />
              <ellipse className="intro-rim" cx="252" cy="288" rx="156" ry="30" fill="#422719" />
              <ellipse
                className="intro-opening"
                cx="252"
                cy="284"
                rx="126"
                ry="16"
                fill="#FBF4E9"
              />
              <path
                className="intro-foot"
                d="M228 428 h48 a10 10 0 0 1 0 20 h-48 a10 10 0 0 1 0 -20 z"
                fill="#A8431F"
              />
            </g>
          </svg>
        </div>
        <span className="intro-word">RUCHI</span>
        <span className="intro-tagline">Let&apos;s cook</span>
      </div>
    </div>
  );
}
