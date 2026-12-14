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

function LoginVisualPanel() {
  const [slideAtivo, setSlideAtivo] = useState(0);
  const noise = useId();
  const [categoria, titulo, mobile] = slides[slideAtivo];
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
      <FloatingIndicators />
      <div className="tempus-login-pitch">
        <div aria-live="polite" aria-atomic="true">
          <p className="text-[11px] mb-3 text-[#606058]">{categoria}</p>
          <h2 className="font-serif">
            <span>{titulo}</span>
            <span>{mobile}</span>
          </h2>
        </div>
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
      </div>
    </aside>
  );
}
export default function AuthLayout({ title, description, children }) {
  return (
    <main className="tempus-login-page bg-brand-bg text-brand-ink">
      <div className="tempus-login-screen">
        <LoginVisualPanel />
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
