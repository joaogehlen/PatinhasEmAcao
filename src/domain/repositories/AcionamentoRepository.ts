import type { Acionamento } from '../entities/Acionamento';

export interface AcionamentoFilters {
  animalIds?: readonly string[];
  /** ISO: só os criados a partir daqui. */
  since?: string;
}

export interface AcionamentoRepository {
  /** Mais recentes primeiro. */
  list(filters?: AcionamentoFilters): Promise<Acionamento[]>;
  create(acionamento: Acionamento): Promise<void>;
}
