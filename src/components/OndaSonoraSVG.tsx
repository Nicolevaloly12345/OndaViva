import React from 'react';

/** Propiedades para elegir el tamaño y estilo de la onda sonora animada */
interface OndaSonoraSVGProps {
  variante?: 'hero' | 'banner' | 'marca';
  className?: string;
}

/** Alturas de barras usadas en la onda decorativa principal (pantalla de acceso) */
const BARRAS_HERO = [
  16, 26, 20, 38, 14, 30, 44, 24, 52, 68, 46, 32, 62, 78, 54, 28, 42, 20, 34, 58,
  74, 48, 26, 40, 64, 84, 60, 36, 22, 46, 70, 50, 30, 18, 38, 56, 42, 24, 32, 18,
];

/** Alturas de barras usadas en la variante compacta de banners */
const BARRAS_BANNER = [
  14, 24, 18, 34, 46, 28, 18, 38, 52, 32, 22, 42, 58, 44, 26, 16, 36, 48, 30, 20,
  40, 56, 34, 22, 38, 26, 16, 30, 44, 24, 18, 28,
];

/**
 * Motivo visual de onda sonora viva que identifica a la emisora Onda Viva.
 * Anima suavemente en eje Y respetando prefers-reduced-motion.
 */
export const OndaSonoraSVG: React.FC<OndaSonoraSVGProps> = ({
  variante = 'hero',
  className = '',
}) => {
  // Variante compacta de 6 barras para el isotipo del encabezado
  if (variante === 'marca') {
    const miniBarras = [8, 16, 22, 13, 19, 10];
    return (
      <svg
        width="26"
        height="24"
        viewBox="0 0 26 24"
        fill="none"
        aria-hidden="true"
        className={`shrink-0 ${className}`}
      >
        {miniBarras.map((h, i) => {
          const y = (24 - h) / 2;
          return (
            <rect
              key={i}
              x={i * 4.2}
              y={y}
              width="2.6"
              height={h}
              rx="1.3"
              fill={i === 2 || i === 4 ? '#f04e2a' : '#fb923c'}
              className="onda-barra"
              style={{ animationDelay: `${i * 110}ms` }}
            />
          );
        })}
      </svg>
    );
  }

  // Variantes extendidas (hero o banner) con alternancia de tonos naranjas
  const barras = variante === 'hero' ? BARRAS_HERO : BARRAS_BANNER;
  const maxH = variante === 'hero' ? 88 : 62;
  const step = variante === 'hero' ? 12 : 14;
  const barW = variante === 'hero' ? 6 : 6;
  const viewW = barras.length * step;

  return (
    <svg
      viewBox={`0 0 ${viewW} ${maxH}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className={`w-full select-none ${className}`}
    >
      {barras.map((h, idx) => {
        const clamped = Math.min(maxH - 4, h);
        const y = (maxH - clamped) / 2;
        const esAcento = idx % 3 === 0 || idx % 5 === 0;
        return (
          <rect
            key={idx}
            x={idx * step}
            y={y}
            width={barW}
            height={clamped}
            rx={barW / 2}
            fill={esAcento ? '#f04e2a' : '#c2410c'}
            fillOpacity={esAcento ? 0.95 : 0.48}
            className="onda-barra"
            style={{
              animationDelay: `${(idx % 8) * 140}ms`,
              animationDuration: `${1.8 + (idx % 4) * 0.35}s`,
            }}
          />
        );
      })}
    </svg>
  );
};
