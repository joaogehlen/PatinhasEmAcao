/** Números da operação num período (painel do admin, migração 0015). */
export interface PainelResumo {
  denuncias: number;
  resgates: number;
  adocoes: number;
  devolucoes: number;
  /** Agora, independente do período. */
  casosAbertos: number;
  /** Média de horas entre a denúncia e o resgate; null sem resgate no período. */
  horasAteResgate: number | null;
}
