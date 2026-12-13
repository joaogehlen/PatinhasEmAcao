import type { Gasto, MesContas } from '../entities/Gasto';

export interface GastoFilters {
  vaquinhaId?: string;
}

export interface GastoRepository {
  /** Mais recentes primeiro (pelo dia do gasto). */
  list(filters?: GastoFilters): Promise<Gasto[]>;
  create(gasto: Gasto): Promise<void>;
  delete(id: string): Promise<void>;
  /** Últimos 12 meses, do mais antigo ao atual. */
  monthly(): Promise<MesContas[]>;
}
