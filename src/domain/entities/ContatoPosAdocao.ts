/**
 * Lembrete de contato com quem adotou (RF0020). Nasce no banco quando o pedido
 * é aprovado: 2, 7 e 14 dias depois. O admin registra o resultado uma vez.
 */
export const CONTATO_OUTCOMES = ['tudo_bem', 'dificuldade', 'devolvido'] as const;
export type ContatoOutcome = (typeof CONTATO_OUTCOMES)[number];

export const CONTATO_OUTCOME_LABELS: Record<ContatoOutcome, string> = {
  tudo_bem: 'Tudo bem',
  dificuldade: 'Com dificuldade',
  devolvido: 'Devolvido',
};

export interface ContatoPosAdocao {
  id: string;
  adocaoId: string;
  /** Dia combinado para o contato, AAAA-MM-DD. */
  dueOn: string;
  doneAt: string | null;
  outcome: ContatoOutcome | null;
  note: string | null;
  doneBy: string | null;
  /** Dados de exibição, vindos da view contatos_pos_adocao_detalhe. */
  animalId?: string | null;
  animalName?: string | null;
  animalPhoto?: string | null;
  requesterName?: string | null;
  requesterPhone?: string | null;
}

/** Lembrete sem resultado cujo dia já chegou. `today` em AAAA-MM-DD. */
export function isContatoDue(contato: Pick<ContatoPosAdocao, 'dueOn' | 'outcome'>, today: string): boolean {
  return contato.outcome === null && contato.dueOn <= today;
}
