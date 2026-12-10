import type { AttributeId } from '../../utils/physiqueAttributes';

export interface AttributeMeta {
  nome: string;
  curto: string;
  mede: string;
  naoAfirma: string;
  como: string;
  avalia: string;
  dependeDeTeste: boolean;
}

export const ATTRIBUTE_META: Record<AttributeId, AttributeMeta> = {
  forca: {
    nome: 'Força',
    curto: 'Força',
    mede: 'Capacidade de produzir força nos cinco testes do app.',
    naoAfirma: 'Força máxima, 1RM ou assimetria entre lados.',
    como: 'Avaliação mais recente dos 5 testes (até 120 dias). Cada teste satura numa referência; a nota é a média ponderada.',
    avalia: 'Faça a avaliação de força com os 5 testes.',
    dependeDeTeste: true,
  },
  resistencia: {
    nome: 'Resistência',
    curto: 'Resistência',
    mede: 'Aguentar volume e tempo de trabalho nas sessões.',
    naoAfirma: 'VO2max, limiar anaeróbio ou recuperação cardíaca.',
    como: '60 dias: hold isométrico (45%), densidade de repetições (35%) e volume semanal (20%). Componente sem medida sai da média.',
    avalia: 'Treine pelo menos 3 sessões de 10 min ou mais, com hold isométrico ou repetições.',
    dependeDeTeste: false,
  },
  mobilidade: {
    nome: 'Mobilidade',
    curto: 'Mobilidade',
    mede: 'Prática de mobilidade e amplitude alcançada nos testes.',
    naoAfirma: 'Flexibilidade real sem teste, simetria ou articulação específica.',
    como: 'Sem teste: índice de prática em 28 dias (70%) e cobertura muscular (30%). Com a bateria: sentar-alcançar e pior lado do ombro, por sexo e faixa etária.',
    avalia: 'Faça a bateria de 2 testes ou some 4 sessões de mobilidade em 28 dias.',
    dependeDeTeste: true,
  },
  controle: {
    nome: 'Controle corporal',
    curto: 'Controle',
    mede: 'Domínio de padrões difíceis e manutenção de posições sem dor.',
    naoAfirma: 'Controle técnico fino, equilíbrio fora dos exercícios ou diagnóstico.',
    como: '90 dias: skills concluídas/em prática (50%), hold de skill (30%), sessões sem dor (15%) e esforço controlado (5%).',
    avalia: 'Marque uma skill em prática ou faça o teste formal de 3 holds.',
    dependeDeTeste: true,
  },
  consistencia: {
    nome: 'Consistência',
    curto: 'Consistência',
    mede: 'Manter o hábito, não treinar forte.',
    naoAfirma: 'Motivação, intensidade ou qualidade do treino.',
    como: '28 dias: frequência (40%), semanas ativas (25%), sequência (20%) e adesão ao plano (15%). Sem plano, a adesão vira frequência.',
    avalia: 'Registre treinos por 14 dias. O número aparece sozinho.',
    dependeDeTeste: false,
  },
};