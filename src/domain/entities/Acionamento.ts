/**
 * Registro de quem da equipe foi chamado para atender um caso (RF0022).
 *
 * É um log: não se edita nem se apaga. O responsável atual de um caso é o
 * acionamento mais recente dele.
 */
export interface Acionamento {
  id: string;
  animalId: string;
  /** Quem foi acionado. */
  adminId: string;
  note: string | null;
  /** Quem acionou; carimbado pelo banco. */
  createdBy: string | null;
  createdAt: string;
  /** Dados de exibição, vindos da view acionamentos_detalhe. */
  adminName?: string | null;
  adminAvatar?: string | null;
}

/** Quantos casos cada pessoa recebeu num período. */
export interface AcionamentoCount {
  adminId: string;
  adminName: string | null;
  total: number;
}
