export function AuthBackground() {
  return (
    <div className="auth-background" aria-hidden="true">
      <svg
        className="auth-background-gradients"
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        focusable="false"
      >
        <defs>
          <linearGradient id="auth-gradient" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#9fc7ba" />
            <stop offset="0.34" stopColor="#c3dbd2" />
            <stop offset="0.64" stopColor="#e2ddce" />
            <stop offset="1" stopColor="#a8c1d5" />
          </linearGradient>
          <radialGradient id="auth-warm" cx="0.84" cy="0.04" r="0.5">
            <stop offset="0" stopColor="#e8dcc3" stopOpacity="0.95" />
            <stop offset="1" stopColor="#e8dcc3" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="auth-blue" cx="1" cy="1" r="0.62">
            <stop offset="0" stopColor="#9fbcd2" stopOpacity="0.9" />
            <stop offset="1" stopColor="#9fbcd2" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="auth-center" cx="0.5" cy="0.5" r="0.36">
            <stop offset="0" stopColor="#eef3f1" stopOpacity="0.55" />
            <stop offset="1" stopColor="#eef3f1" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="1440" height="900" fill="url(#auth-gradient)" />
        <rect width="1440" height="900" fill="url(#auth-warm)" />
        <rect width="1440" height="900" fill="url(#auth-blue)" />
        <rect width="1440" height="900" fill="url(#auth-center)" />
      </svg>

      <svg
        className="auth-droplets"
        viewBox="0 0 420 720"
        preserveAspectRatio="xMinYMin meet"
        focusable="false"
      >
        <g fill="none" stroke="#5e8e85" strokeWidth="2" opacity="0.5">
          <path d="M190 -150C190 -150 18 58 18 190A172 172 0 0 0 362 190C362 58 190 -150 190 -150z" />
          <path d="M190 -45C190 -45 78 90 78 178A112 112 0 0 0 302 178C302 90 190 -45 190 -45z" />
          <path
            className="auth-droplet-small"
            d="M112 342C112 342 24 448 24 518A88 88 0 0 0 200 518C200 448 112 342 112 342z"
          />
          <path
            className="auth-curve-upper"
            d="M205 -20C232 120 190 300 92 410C50 458 8 486 -30 500"
            stroke="#668f9d"
            strokeLinecap="round"
            opacity="0.84"
          />
        </g>
      </svg>

      <svg
        className="auth-curves"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        focusable="false"
      >
        <g fill="none" stroke="#668f9d" strokeLinecap="round">
          <path
            d="M-30 760C150 720 300 650 470 650C650 650 760 560 930 520C1110 478 1250 360 1470 120"
            strokeWidth="2"
            opacity="0.42"
          />
          <path
            d="M-30 820C170 780 320 710 500 710C690 710 800 620 970 580C1150 538 1280 430 1470 205"
            strokeWidth="1.6"
            opacity="0.3"
          />
        </g>
        <g fill="#5c8794">
          <circle cx="330" cy="638" r="7" opacity="0.55" />
          <circle cx="1205" cy="355" r="6" opacity="0.5" />
          <circle cx="1342" cy="650" r="5" opacity="0.5" />
          <circle
            cx="1342"
            cy="650"
            r="14"
            fill="none"
            stroke="#5c8794"
            strokeWidth="1.6"
            opacity="0.42"
          />
          <circle className="auth-point-extra" cx="1280" cy="68" r="5" opacity="0.45" />
        </g>
      </svg>
    </div>
  );
}
