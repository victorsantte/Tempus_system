const STATUS_COLORS = {
  pendente:     '#c9b86a',
  em_andamento: '#6b87a8',
  concluida:    '#7c9e8a',
  atrasada:     '#b87272',
};

const INK = '#111110';

// Quadrantes: TR = pendente, BR = em_andamento, BL = concluida, TL = atrasada
const QUADRANTS = [
  { d: 'M16 16 L16 0 A16 16 0 0 1 32 16 Z', key: 'pendente' },
  { d: 'M16 16 L32 16 A16 16 0 0 1 16 32 Z', key: 'em_andamento' },
  { d: 'M16 16 L16 32 A16 16 0 0 1 0 16 Z', key: 'concluida' },
  { d: 'M16 16 L0 16 A16 16 0 0 1 16 0 Z', key: 'atrasada' },
];

function Mark({ mono = false }) {
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      {mono ? (
        <circle cx="16" cy="16" r="16" fill={INK} />
      ) : (
        QUADRANTS.map(({ d, key }) => <path key={key} d={d} fill={STATUS_COLORS[key]} />)
      )}
    </svg>
  );
}

export default function Logo({ size = 32, variant = 'mark' }) {
  if (variant === 'mono') {
    return (
      <span style={{ display: 'inline-flex', width: size, height: size }}>
        <Mark mono />
      </span>
    );
  }

  if (variant === 'full') {
    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: size * 0.3,
          height: size,
        }}
      >
        <span style={{ display: 'inline-flex', width: size, height: size }}>
          <Mark />
        </span>
        <span
          style={{
            fontFamily: 'Georgia, Cambria, Times New Roman, serif',
            fontSize: size,
            lineHeight: 1,
            color: INK,
          }}
        >
          Tempus
        </span>
      </span>
    );
  }

  return (
    <span style={{ display: 'inline-flex', width: size, height: size }}>
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 32 32"
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
        focusable="false"
      >
        {QUADRANTS.map(({ d, key }) => (
          <path key={key} d={d} fill={STATUS_COLORS[key]} />
        ))}
      </svg>
    </span>
  );
}
