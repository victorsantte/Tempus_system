import './BentoFiscal.css';

// Same tile set and explicit grid placement as the login screen.
const TILES = [
  'PIS', 'COFINS', 'DCTF', 'ICMS',
  'INSS', 'FGTS', 'ISS', 'SPED', 'IRPJ',
];

export default function BentoFiscal({ tiles = TILES }) {
  return (
    <div className="bento-panel hidden md:flex w-1/2 items-center justify-center p-12">
      <div className="relative w-full max-w-[340px]">
        <div className="bento-grid">
          {tiles.map((name) => (
            <div key={name} className={`bento-tile tile-${name}`}>
              {name}
            </div>
          ))}
        </div>

        {/* Decorative floating card — static data, no API */}
        <div className="relative z-10 mt-3 -mr-6 ml-auto w-52 rounded-2xl border border-gray-200 bg-white px-4 py-3 shadow-lg">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[11px] font-semibold tracking-[0.14em] text-gray-500">
              DAS
            </span>
            <span className="text-xs text-gray-600">Vence em 5 dias</span>
          </div>
          <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-gray-100">
            <div className="h-full w-2/3 rounded-full bg-status-pendente" />
          </div>
        </div>
      </div>
    </div>
  );
}
