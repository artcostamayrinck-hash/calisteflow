import React, { useMemo } from 'react';
import { generateQrMatrix, qrMatrixToSvgPath } from '../../utils/qrCodeGenerator';

interface QrCodeSvgProps {
  value: string;
  sizePx?: number;
  label?: string;
}

/**
 * Renderiza QR Code SVG real 100% offline com zona de silêncio e contraste AAA.
 */
export const QrCodeSvg: React.FC<QrCodeSvgProps> = ({
  value,
  sizePx = 192,
  label = 'QR Code escaneável offline',
}) => {
  const rendered = useMemo(() => {
    const matrix = generateQrMatrix(value);
    if (!matrix) return null;
    const margin = 4;
    const total = matrix.size + margin * 2;
    const path = qrMatrixToSvgPath(matrix);
    return {
      total,
      margin,
      version: matrix.version,
      path,
    };
  }, [value]);

  if (!rendered) {
    return (
      <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 text-center max-w-xs">
        Esta ficha tem muitos detalhes para caber em um QR Code compacto. Use{' '}
        <strong>Copiar Link</strong> ou <strong>Baixar Ficha (.json)</strong>.
      </div>
    );
  }

  return (
    <div className="inline-flex flex-col items-center gap-1.5">
      <div className="p-3 rounded-2xl bg-white shadow-inner border border-slate-200">
        <svg
          width={sizePx}
          height={sizePx}
          viewBox={`-${rendered.margin} -${rendered.margin} ${rendered.total} ${rendered.total}`}
          role="img"
          aria-label={label}
          shapeRendering="crispEdges"
          className="block"
        >
          <rect
            x={-rendered.margin}
            y={-rendered.margin}
            width={rendered.total}
            height={rendered.total}
            fill="#ffffff"
          />
          <path d={rendered.path} fill="#0f172a" />
        </svg>
      </div>
      <span className="text-[11px] font-medium text-slate-600">
        QR Code v{rendered.version} • Offline
      </span>
    </div>
  );
};

