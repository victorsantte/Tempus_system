import './PainelIlustrado.css';

/*
 * Fineline "doodle" figures for the left panel.
 * Stroke-only SVGs in currentColor, so the palette stays on brand-ink.
 * None of these carry data — the panel is decorative and aria-hidden.
 */

const svgProps = {
  viewBox: '0 0 120 120',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2.2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': 'true',
  focusable: 'false',
};

function Calculadora() {
  return (
    <svg {...svgProps}>
      {/* body, drawn with a slight bow so it reads as hand-drawn */}
      <path d="M23 15c.4-2.2 2-3.4 4.4-3.4 20.9-.7 42-.7 62.8 0 2.3 0 3.9 1.3 4.2 3.5.7 27.8.7 58.2-.1 86.3-.1 2.2-1.7 3.5-4 3.5-21 .6-42.1.6-63.1 0-2.3 0-3.9-1.4-4.1-3.6-.9-28.4-.9-58.2-.1-86.3Z" />
      <path d="M34 26.5c16.9-.8 34-.8 51.2 0 .7 5.2.7 10.9.1 16.2-17.1.9-34.5.9-51.5 0-.7-5.3-.6-11 .2-16.2Z" />
      <path d="M36.5 59.2c.3-1.2.9-1.9 2-2 3.4-.3 6.8-.3 10.2 0 1.1.1 1.7.8 1.9 2 .3 3.2.3 6.4 0 9.6-.2 1.2-.8 1.9-1.9 2-3.4.3-6.8.3-10.2 0-1.1-.1-1.7-.8-2-2-.3-3.2-.3-6.4 0-9.6Z" />
      <path d="M60.5 59.2c.3-1.2.9-1.9 2-2 3.4-.3 6.8-.3 10.2 0 1.1.1 1.7.8 1.9 2 .3 3.2.3 6.4 0 9.6-.2 1.2-.8 1.9-1.9 2-3.4.3-6.8.3-10.2 0-1.1-.1-1.7-.8-2-2-.3-3.2-.3-6.4 0-9.6Z" />
      <path d="M84.5 59.2c.3-1.2.9-1.9 2-2 1.7-.2 3.4-.2 5.1 0 1.1.1 1.7.8 1.9 2 .3 3.2.3 6.4 0 9.6-.2 1.2-.8 1.9-1.9 2-1.7.2-3.4.2-5.1 0-1.1-.1-1.7-.8-2-2-.3-3.2-.3-6.4 0-9.6Z" />
      <path d="M36.5 80.5c.3-1.2.9-1.9 2-2 3.4-.3 6.8-.3 10.2 0 1.1.1 1.7.8 1.9 2 .3 3.2.3 6.4 0 9.6-.2 1.2-.8 1.9-1.9 2-3.4.3-6.8.3-10.2 0-1.1-.1-1.7-.8-2-2-.3-3.2-.3-6.4 0-9.6Z" />
      <path d="M60.5 80.5c.3-1.2.9-1.9 2-2 3.4-.3 6.8-.3 10.2 0 1.1.1 1.7.8 1.9 2 .3 3.2.3 6.4 0 9.6-.2 1.2-.8 1.9-1.9 2-3.4.3-6.8.3-10.2 0-1.1-.1-1.7-.8-2-2-.3-3.2-.3-6.4 0-9.6Z" />
      <path d="M85 80.6c.1 3.2.1 6.4 0 9.6" />
      <path d="M37.4 97.4c13.3-.8 26.7-.9 40.1-.2" />
    </svg>
  );
}

function Relogio() {
  return (
    <svg {...svgProps}>
      <path d="M60.5 12.2c26.5-.5 48.4 20.7 48.1 47.4-.3 26.8-21.9 48-48.2 47.9C33.9 107.4 12 86.1 12.2 59.4c.2-26.7 21.6-46.8 48.3-47.2Z" />
      <path d="M59.7 31.5c.1 9.9.1 19.6-.2 29.3" />
      <path d="M60.4 60.8c5.9 2.4 12.1 4.9 17.5 8.4" />
      <path d="M60.2 60.1c-.5-1.4-.6-2.8-.6-4.3" strokeWidth="3.2" />
      <path d="M92.6 30.1c9.6 8.9 16.6 19.2 18.6 31" opacity="0.55" />
      <path d="M27.4 30.4c-9.2 8.8-15.9 18.6-18 29.8" opacity="0.55" />
    </svg>
  );
}

function Documentos() {
  return (
    <svg {...svgProps}>
      {/* back sheet */}
      <path d="M34 14.6c12.6-.9 25.4-1.3 38.4-1.1 1 10.7 6.9 18.4 15.6 23.2.8 19.9.7 39.7-.2 59.5-17.9 1-35.9 1.2-54 .6-.9-27.3-.8-54.7.2-82.2Z" opacity="0.45" />
      {/* front sheet with fold */}
      <path d="M21 29.4c13.1-.9 26.1-1.2 39.2-.9.9 11.2 7.1 19.2 16.2 24.1.8 18.4.7 36.7-.2 55-18.3 1-36.6 1.2-55.1.6-.9-26.2-.9-52.5-.1-78.8Z" />
      <path d="M60.2 28.5c1.1 10.9 6.9 18.8 15.9 23.6" />
      <path d="M32 48.6c8.4-.6 16.8-.7 25.2-.4" opacity="0.7" />
      <path d="M31.8 61.4c8.4-.6 16.8-.7 25.2-.4" opacity="0.7" />
      <path d="M31.6 74.2c8.4-.6 16.8-.7 25.2-.4" opacity="0.7" />
      <path d="M31.4 87c6.1-.5 12.2-.6 18.3-.4" opacity="0.7" />
    </svg>
  );
}

function Grafico() {
  return (
    <svg {...svgProps}>
      <path d="M20.5 14.2c.6 27.9.5 55.7-.1 83.5" />
      <path d="M19.4 98.3c28.6.7 56.9.6 85.4-.2" />
      <path d="M30.4 84.2c.4-10.4.4-20.7 0-31.1" opacity="0.6" />
      <path d="M48.1 84c.4-16.9.4-33.7 0-50.6" opacity="0.6" />
      <path d="M65.8 84.1c.4-8.3.4-16.6 0-24.9" opacity="0.6" />
      <path d="M83.5 84.3c.3-21.2.3-42.3 0-63.5" opacity="0.6" />
      <path d="M29.8 56.2c9-11.8 17.4-8.4 25.8-17.3 8.1-8.6 15.6-6.2 24.3-15.7" />
      <path d="M74.6 22.3c2.3.4 4.2.8 5.6 1.1-1.1 1.5-2 3.1-2.6 4.9" />
      <path d="M34.3 89.4c.2 1.2.3 2.4.3 3.7" />
      <path d="M51.9 89.6c.2 1.2.3 2.4.3 3.7" />
      <path d="M69.6 89.7c.2 1.2.3 2.4.3 3.7" />
      <path d="M87.2 89.9c.2 1.2.3 2.4.3 3.7" />
    </svg>
  );
}

export default function PainelIlustrado() {
  return (
    <div className="painel-ilustrado hidden md:flex w-1/2 items-center justify-center p-8 xl:p-12">
      <div className="painel-figuras" role="presentation">
        {/* Decorative wordmark: the page's real heading is the <h1> in the form */}
        <p className="painel-marca" aria-hidden="true">Tempus</p>
        <Calculadora />
        <Relogio />
        <Documentos />
        <Grafico />
      </div>
    </div>
  );
}
