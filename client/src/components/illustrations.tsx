type IllustrationKind = 'first' | 'filtered' | 'report' | 'failure';

export function Illustration({ kind }: { kind: IllustrationKind }) {
  return (
    <svg
      className={`illustration illustration-${kind}`}
      viewBox="0 0 160 120"
      aria-hidden="true"
      focusable="false"
    >
      <ellipse className="illustration-ground" cx="80" cy="105" rx="48" ry="5" />
      {kind === 'first' ? (
        <>
          <rect
            className="illustration-surface"
            x="38"
            y="18"
            width="84"
            height="80"
            rx="12"
            strokeWidth="2"
          />
          <path
            className="illustration-line"
            d="M54 42h38M54 56h52M54 70h30"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            className="illustration-accent-fill illustration-drop"
            d="M112 54c0 0-9 10.4-9 16.8a9 9 0 0 0 18 0C121 64.4 112 54 112 54z"
            strokeWidth="2"
          />
          <path
            className="illustration-accent"
            d="M122 24v14M115 31h14"
            strokeWidth="2.5"
            strokeLinecap="round"
            fill="none"
          />
        </>
      ) : null}
      {kind === 'filtered' ? (
        <>
          <rect
            className="illustration-surface"
            x="34"
            y="22"
            width="76"
            height="72"
            rx="10"
            strokeWidth="2"
          />
          <path
            className="illustration-line"
            d="M48 40h34M48 54h46M48 68h24"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <circle className="illustration-accent-fill" cx="108" cy="72" r="17" strokeWidth="2" />
          <path
            className="illustration-accent"
            d="m120 84 12 12"
            strokeWidth="2.5"
            strokeLinecap="round"
            fill="none"
          />
          <path
            className="illustration-accent"
            d="M101 72h14"
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
          />
        </>
      ) : null}
      {kind === 'report' ? (
        <>
          <rect
            className="illustration-surface"
            x="36"
            y="18"
            width="88"
            height="80"
            rx="12"
            strokeWidth="2"
          />
          <path className="illustration-bar illustration-bar-a" d="M52 82V64" />
          <path className="illustration-bar illustration-bar-b" d="M72 82V48" />
          <path className="illustration-bar illustration-bar-c" d="M92 82V70" />
          <path className="illustration-bar illustration-bar-d" d="M108 82V56" />
          <path className="illustration-line" d="M50 36h40" strokeWidth="2" strokeLinecap="round" />
          <path d="M48 90h64" stroke="#DEE5E7" strokeWidth="2" strokeLinecap="round" />
        </>
      ) : null}
      {kind === 'failure' ? (
        <>
          <path
            className="illustration-surface"
            d="M80 20c0 0-24 27.6-24 44.6A24 24 0 0 0 104 64.6C104 47.6 80 20 80 20z"
            strokeWidth="2"
          />
          <path
            className="illustration-accent"
            d="M80 48v16"
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          />
          <circle className="illustration-dot" cx="80" cy="73" r="1.8" />
          <path
            className="illustration-secondary"
            d="M118 34h14M125 27v14"
            strokeWidth="2"
            strokeLinecap="round"
            transform="rotate(45 125 34)"
            fill="none"
          />
        </>
      ) : null}
    </svg>
  );
}
