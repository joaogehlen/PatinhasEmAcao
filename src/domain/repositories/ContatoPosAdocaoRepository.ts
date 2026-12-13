import type { ContatoOutcome, ContatoPosAdocao } from '../entities/ContatoPosAdocao';

export interface ContatoPosAdocaoRepository {
  /** Pelo dia do contato, do mais antigo ao mais novo. */
  list(filters?: { adocaoId?: string }): Promise<ContatoPosAdocao[]>;
  findById(id: string): Promise<ContatoPosAdocao | null>;
  /** Grava o resultado; quem e quando são carimbados pelo banco. */
  register(id: string, outcome: ContatoOutcome, note: string | null): Promise<void>;
}
