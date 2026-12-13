/**
 * Gasto da ONG, lançado pelo admin (RF0015). Como as entradas das vaquinhas,
 * é informativo: o app registra e mostra, não movimenta dinheiro.
 *
 * Valores em centavos, como inteiro.
 */
export const GASTO_CATEGORIES = ['veterinario', 'racao', 'medicamento', 'castracao', 'estrutura', 'outro'] as const;
export type GastoCategory = (typeof GASTO_CATEGORIES)[number];

export const GASTO_CATEGORY_LABELS: Record<GastoCategory, string> = {
  veterinario: 'Veterinário',
  racao: 'Ração',
  medicamento: 'Medicamento',
  castracao: 'Castração',
  estrutura: 'Estrutura',
  outro: 'Outro',
};

export interface Gasto {
  id: string;
  amountCents: number;
  description: string;
  category: GastoCategory;
  /** Vaquinha que pagou este gasto, ou null quando é da ONG em geral. */
  vaquinhaId: string | null;
  /** Dia do gasto, AAAA-MM-DD. */
  spentOn: string;
  createdBy: string | null;
  createdAt: string;
}

export type GastoInput = Pick<Gasto, 'amountCents' | 'description' | 'category' | 'vaquinhaId' | 'spentOn'>;

/** Um mês da prestação de contas: o que entrou nas vaquinhas e o que saiu. */
export interface MesContas {
  /** Primeiro dia do mês, AAAA-MM-DD. */
  mes: string;
  entradasCents: number;
  gastosCents: number;
}
