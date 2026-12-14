import { useId, useState } from 'react';
import './login.css';
const slides = [
  [
    'Gestão fiscal',
    'Todas as obrigações do seu escritório em um só lugar.',
    'Gestão fiscal em um só lugar.',
  ],
  [
    'Controle de prazos',
    'Acompanhe cada vencimento com mais clareza.',
    'Seus prazos sob controle.',
  ],
  [
    'Gestão de clientes',
    'Organize seus clientes e suas rotinas fiscais.',
    'Seus clientes organizados.',
  ],
];

export function Icon({ path, size = 14 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}

function FloatingIndicators() {
  const area = useId();
  const line =
    'M0 48C10 46 11 33 22 35S38 45 49 34S62 14 76 20S92 35 106 23S121 5 135 13S151 27 163 15L180 4';
  return (
    <div aria-hidden="true" className="tempus-login-scene">
      <div className="relative w-full max-w-[430px] aspect-[1.3]">
        <div className="tempus-login-glass tempus-login-chart">
          <div className="flex items-center justify-between text-[#6c6e68]">
            Obrigações entregues
            <span className="text-status-concluida">
              <Icon size={15} path="M4 17l6-6 4 4 6-9M14 6h6v6" />
            </span>
          </div>
          <div className="flex items-baseline gap-1 text-[#656760]">
            <span className="font-serif leading-none tracking-tight text-[#2e332f]">
              128
            </span>
            este mês
          </div>
          <svg
            viewBox="0 0 180 60"
            preserveAspectRatio="none"
            className="w-full h-[49%] min-h-0 overflow-visible text-status-concluida"
          >
            <defs>
              <linearGradient id={area} x1="0" y1="0" x2="0" y2="1">
                <stop stopColor="currentColor" stopOpacity=".4" />
                <stop offset="1" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d="M0 12H180M0 31H180M0 50H180"
              stroke="currentColor"
              opacity=".25"
              strokeDasharray="2 4"
            />
            <path d={line + 'V60H0Z'} fill={'url(#' + area + ')'} />
            <path d={line} fill="none" stroke="currentColor" strokeWidth="2" />
            <circle
              cx="180"
              cy="4"
              r="3.5"
              fill="currentColor"
              stroke="#faf8f5"
              strokeWidth="1.5"
            />
          </svg>
        </div>
        <div className="tempus-login-glass tempus-login-donut">
          <svg viewBox="0 0 100 100" className="w-[62%] h-[62%]">
            <g fill="none" strokeWidth="12" transform="rotate(-90 50 50)">
              <circle
                cx="50"
                cy="50"
                r="38"
                className="stroke-status-concluida"
                strokeDasharray="193 239"
              />
              <circle
                cx="50"
                cy="50"
                r="38"
                className="stroke-status-andamento"
                strokeDasharray="20 239"
                strokeDashoffset="-196"
              />
              <circle
                cx="50"
                cy="50"
                r="38"
                className="stroke-status-pendente"
                strokeDasharray="12 239"
                strokeDashoffset="-219"
              />
              <circle
                cx="50"
                cy="50"
                r="38"
                className="stroke-status-atrasada"
                strokeDasharray="4 239"
                strokeDashoffset="-234"
              />
            </g>
            <text
              x="50"
              y="57"
              textAnchor="middle"
              fontSize="23"
              fill="#374151"
              className="font-serif"
            >
              82%
            </text>
          </svg>
          Concluídas
        </div>
        <div className="tempus-login-glass tempus-login-pill top-[7%] right-[17%] rotate-[7deg]">
          <span className="bg-status-concluida/20 text-[#507761]">
            <Icon path="M5 12l4 4L19 6" />
          </span>
          DCTFWeb entregue
        </div>
        <div className="tempus-login-glass tempus-login-pill bottom-[4%] left-[20%] rotate-6">
          <span className="bg-status-andamento/10 text-[#56728c]">
            <Icon path="M6 5h12q3 0 3 3v10q0 3-3 3H6q-3 0-3-3V8q0-3 3-3M7 3v4M17 3v4M3 10h18M8 15h3M14 15h2" />
          </span>
          Próximos vencimentos
        </div>
      </div>
    </div>
  );
}

function RecoveryIllustration() {
  const paper = useId();
  return (
    <div className="tempus-login-scene" aria-hidden="true">
      <div className="relative w-full aspect-[1.3]">
        <svg
          viewBox="0 0 440 338"
          className="w-full drop-shadow-xl"
          fill="none"
        >
          <defs>
            <linearGradient id={paper} x2="0.4" y2="1">
              <stop stopColor="#fff" />
              <stop offset="1" stopColor="#eeeae1" />
            </linearGradient>
          </defs>
          <path
            d="M32 213C-4 106 149 76 242 85S422 76 397 36M362 218Q413 216 407 159"
            stroke="#757f74"
            strokeDasharray="4 6"
            strokeLinecap="round"
          />
          <g transform="rotate(-8 212 172)" strokeLinejoin="round">
            <path
              d="M86 149L197 58Q211 46 225 58L336 149V275H86Z"
              fill="#96ae9f"
              stroke="#eff3ee"
              strokeWidth="2"
            />
            <rect
              x="111"
              y="96"
              width="200"
              height="160"
              rx="10"
              fill={'url(#' + paper + ')'}
              stroke="white"
            />
            <text
              x="211"
              y="139"
              textAnchor="middle"
              fill="#343a34"
              fontFamily="Georgia,serif"
              fontSize="22"
              letterSpacing="-1"
            >
              Tempus
            </text>
            <path
              d="M151 159H271M169 172H253"
              stroke="#d7d6cd"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <path
              d="M86 149L211 233L336 149V270Q336 282 324 282H98Q86 282 86 270Z"
              fill="#c4d4c9"
              stroke="#edf4ec"
              strokeWidth="2"
            />
            <path
              d="M88 277L198 201Q211 192 224 201L334 277Q331 283 323 283H98Q91 283 88 277Z"
              fill="#dae4db"
              stroke="#f4f6f2"
              strokeWidth="2"
            />
          </g>
          <g transform="translate(329 105) rotate(15)">
            <rect
              x="-47"
              y="-47"
              width="94"
              height="94"
              rx="23"
              fill="#faf8f5"
              fillOpacity=".94"
              stroke="white"
              strokeWidth="2"
            />
            <g
              stroke="#527461"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="10" cy="-10" r="14" />
              <path d="M0 0L-22 22M-20 20l7 7M-12 12l5 5" />
            </g>
          </g>
          <g transform="translate(93 244) rotate(-14)">
            <rect
              x="-49"
              y="-21"
              width="98"
              height="42"
              rx="13"
              fill="#faf8f5"
              stroke="white"
            />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <circle key={i} cx={i * 12 - 30} cy="0" r="3" fill="#6b87a8" />
            ))}
          </g>
        </svg>
      </div>
    </div>
  );
}
function LoginVisualPanel({ recovery }) {
  const [slideAtivo, setSlideAtivo] = useState(0);
  const noise = useId();
  const [categoria, titulo, mobile] = recovery
    ? [
        'Recuperação de senha',
        'Recupere o acesso à sua conta.',
        'Recupere seu acesso.',
      ]
    : slides[slideAtivo];
  return (
    <aside className="tempus-login-visual" aria-label="Apresentação do Tempus">
      <svg
        aria-hidden="true"
        className="absolute inset-0 w-full h-full mix-blend-multiply opacity-[.19] pointer-events-none -z-10"
      >
        <defs>
          <filter id={noise}>
            <feTurbulence
              type="fractalNoise"
              baseFrequency=".87"
              numOctaves="3"
              stitchTiles="stitch"
            />
            <feColorMatrix type="saturate" values="0" />
          </filter>
        </defs>
        <rect
          width="100%"
          height="100%"
          filter={'url(#' + noise + ')'}
          opacity=".65"
        />
      </svg>
      <div className="font-serif text-4xl tracking-tighter leading-none max-[769px]:text-3xl">
        Tempus
      </div>
      {recovery ? <RecoveryIllustration /> : <FloatingIndicators />}
      <div className="tempus-login-pitch">
        <div aria-live="polite" aria-atomic="true">
          <p className="text-[11px] mb-3 text-[#606058]">{categoria}</p>
          <h2 className="font-serif">
            <span>{titulo}</span>
            <span>{mobile}</span>
          </h2>
        </div>
        {!recovery && (
          <div
            role="group"
            aria-label="Conteúdo institucional"
            className="flex mt-4 -ml-1"
          >
            {slides.map(([nome], i) => (
              <button
                key={nome}
                type="button"
                aria-label={nome}
                aria-pressed={i === slideAtivo}
                onClick={() => setSlideAtivo(i)}
                className="grid place-items-center min-w-6 h-6 px-1"
              >
                <span
                  className={
                    'h-[5px] rounded-full transition-all ' +
                    (i === slideAtivo
                      ? 'w-6 bg-[#33362e]'
                      : 'w-[5px] bg-brand-ink/30')
                  }
                />
              </button>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
export default function AuthLayout({
  title,
  description,
  recovery = false,
  children,
}) {
  return (
    <main className="tempus-login-page bg-brand-bg text-brand-ink">
      <div className="tempus-login-screen">
        <LoginVisualPanel recovery={recovery} />
        <section className="tempus-login-right" aria-labelledby="login-title">
          <div className="w-full max-w-[360px]">
            <h1
              aria-live="polite"
              id="login-title"
              className="font-serif tracking-[-.043em]"
            >
              {title}
            </h1>
            <p className="mt-3 mb-8 text-sm leading-relaxed text-[#6f6f6b]">
              {description}
            </p>
            {children}
            <footer className="text-center text-[11px] text-[#74716c] mt-[34px]">
              <div className="flex items-center gap-3 mb-5">
                <hr className="flex-1" />
                Acesso restrito
                <hr className="flex-1" />
              </div>
              © {new Date().getFullYear()} Tempus Tecnologia
            </footer>
          </div>
        </section>
      </div>
    </main>
  );
}
