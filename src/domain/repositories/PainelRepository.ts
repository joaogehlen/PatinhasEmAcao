import type { PainelResumo } from '../entities/Painel';

export interface PainelRepository {
  /** `since` em ISO; null para todo o histórico. */
  resumo(since: string | null): Promise<PainelResumo>;
}
