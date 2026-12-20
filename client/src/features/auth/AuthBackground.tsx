const DROPLET_OUTLINE = 'M32 12c0 0-14 16.2-14 26.2A14 14 0 0 0 46 38.2C46 28.2 32 12 32 12z';

interface DropletProps {
  x: number;
  y: number;
  scale: number;
  inner?: boolean;
}

/** Droplet outline based on the Sweety logo geometry, positioned by its top-left corner. */
function Droplet({ x, y, scale, inner = false }: DropletProps) {
  const transform = `translate(${x} ${y}) scale(${scale}) translate(-18 -12)`;
  const innerTransform = `translate(${x + 8.4 * scale} ${y + 12.1 * scale}) scale(${scale * 0.62}) translate(-18 -12)`;
  return (
    <g fill="none" stroke="#5d8d84" opacity="0.62">
      <path d={DROPLET_OUTLINE} transform={transform} className="auth-art-line" />
      {inner ? (
        <path
          d={DROPLET_OUTLINE}
          transform={innerTransform}
          className="auth-art-line"
          opacity="0.7"
        />
      ) : null}
    </g>
  );
}

interface FlowProps {
  d: string;
  points: ReadonlyArray<readonly [number, number]>;
}

/** Flowing curve with data-point markers placed on the curve itself. */
function Flow({ d, points }: FlowProps) {
  return (
    <g className="auth-flow">
      <path
        d={d}
        fill="none"
        stroke="#5f8996"
        strokeLinecap="round"
        className="auth-art-line"
        opacity="0.72"
      />
      {points.map(([cx, cy]) => (
        <circle
          key={`${cx}-${cy}`}
          cx={cx}
          cy={cy}
          r="4.5"
          fill="#5f8996"
          opacity="0.72"
          className="auth-art-marker"
        />
      ))}
    </g>
  );
}

function Gradients() {
  return (
    <svg
      className="auth-background-gradients"
      viewBox="0 0 1440 900"
      preserveAspectRatio="none"
      focusable="false"
    >
      <defs>
        <linearGradient id="auth-gradient" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#98c3b6" />
          <stop offset="0.38" stopColor="#b9d5cc" />
          <stop offset="0.68" stopColor="#c3d4da" />
          <stop offset="1" stopColor="#9fbcd2" />
        </linearGradient>
        <radialGradient id="auth-warm" cx="0.86" cy="0.02" r="0.42">
          <stop offset="0" stopColor="#e3dccb" stopOpacity="0.38" />
          <stop offset="1" stopColor="#e3dccb" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="auth-blue" cx="1" cy="1" r="0.66">
          <stop offset="0" stopColor="#96b7cf" stopOpacity="0.9" />
          <stop offset="1" stopColor="#96b7cf" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="auth-eucalyptus" cx="0" cy="0" r="0.62">
          <stop offset="0" stopColor="#8fbfb1" stopOpacity="0.75" />
          <stop offset="1" stopColor="#8fbfb1" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="auth-center" cx="0.5" cy="0.5" r="0.34">
          <stop offset="0" stopColor="#e6eceb" stopOpacity="0.62" />
          <stop offset="0.62" stopColor="#e6eceb" stopOpacity="0.32" />
          <stop offset="1" stopColor="#e6eceb" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1440" height="900" fill="url(#auth-gradient)" />
      <rect width="1440" height="900" fill="url(#auth-eucalyptus)" />
      <rect width="1440" height="900" fill="url(#auth-warm)" />
      <rect width="1440" height="900" fill="url(#auth-blue)" />
      <rect width="1440" height="900" fill="url(#auth-center)" />
    </svg>
  );
}

export function AuthBackground() {
  return (
    <div className="auth-background" aria-hidden="true">
      <Gradients />

      <svg
        className="auth-artwork auth-artwork-desktop"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMinYMin slice"
        focusable="false"
      >
        <Droplet x={-58} y={-28} scale={10.5} inner />
        <Flow
          d="M990 620C1070 590 1150 500 1240 390C1310 305 1380 240 1460 170"
          points={[
            [1111.25, 535],
            [1240, 390],
            [1346.25, 274.38],
          ]}
        />
        <Flow
          d="M1030 750C1110 710 1190 620 1270 520C1340 435 1400 370 1470 300"
          points={[
            [1150, 657.5],
            [1370, 404.38],
          ]}
        />
      </svg>

      <svg
        className="auth-artwork auth-artwork-tablet"
        viewBox="0 0 768 1024"
        preserveAspectRatio="xMidYMin slice"
        focusable="false"
      >
        <Droplet x={-22} y={-12} scale={5.2} />
        <Flow
          d="M330 950C470 920 570 860 650 780C710 720 750 660 790 600"
          points={[
            [512.5, 883.8],
            [727.5, 690],
          ]}
        />
      </svg>

      <svg
        className="auth-artwork auth-artwork-mobile"
        viewBox="0 0 390 844"
        preserveAspectRatio="xMinYMin slice"
        focusable="false"
      >
        <Droplet x={-12} y={4} scale={2.8} />
        <Flow
          d="M150 850C230 835 290 805 340 765C370 740 390 715 410 690"
          points={[[308.7, 787.8]]}
        />
      </svg>
    </div>
  );
}
