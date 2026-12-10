import React from 'react';

interface WeeklyBarsProps {
  values: Array<number | null>;
  label: string;
  unidade?: string;
}

/** 8 barras finas, sem eixo Y. Lacuna vira barra hachurada, nunca zero. */
export const WeeklyBars: React.FC<WeeklyBarsProps> = ({ values, label, unidade = 'de 100' }) => {
  const validos = values.filter((v): v is number => v !== null);
  const ultimo = validos.length > 0 ? validos[validos.length - 1] : null;
  const primeiro = validos.length > 0 ? validos[0] : null;
  const delta = ultimo !== null && primeiro !== null ? Math.round((ultimo - primeiro) * 10) / 10 : null;
  const resumo = `${label}: ${ultimo === null ? 'sem dado' : `${Math.round(ultimo)} ${unidade}`}${
    delta === null ? '' : `, ${delta >= 0 ? 'subiu' : 'caiu'} ${Math.abs(delta)} no período`
  }`;

  return (
    <figure className="m-0">
      <div className="flex items-end gap-1.5 h-24" role="img" aria-label={resumo}>
        {values.map((valor, i) => {
          const altura = valor === null ? 100 : Math.max(4, Math.min(100, valor));
          return (
            <span key={i} className="flex-1 flex flex-col items-center justify-end gap-1">
              <span
                className="w-full rounded-t-[4px]"
                style={{
                  height: `${altura}%`,
                  background:
                    valor === null
                      ? 'repeating-linear-gradient(45deg, var(--cf-surface-2), var(--cf-surface-2) 3px, var(--cf-track) 3px, var(--cf-track) 6px)'
                      : 'var(--cf-accent)',
                }}
              />
            </span>
          );
        })}
      </div>
      <table className="sr-only">
        <caption>{label}</caption>
        <thead>
          <tr><th>Semana</th><th>Valor</th></tr>
        </thead>
        <tbody>
          {values.map((valor, i) => (
            <tr key={i}>
              <td>{i === values.length - 1 ? 'esta semana' : `há ${values.length - 1 - i} semanas`}</td>
              <td>{valor === null ? 'sem dado' : Math.round(valor)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
};