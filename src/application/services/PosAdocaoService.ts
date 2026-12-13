import { CONTATO_OUTCOMES, type ContatoOutcome, type ContatoPosAdocao } from '@/domain/entities/ContatoPosAdocao';
import type { User } from '@/domain/entities/User';
import { DomainError, ForbiddenError, NotFoundError } from '@/domain/errors';
import type { AnimalRepository } from '@/domain/repositories/AnimalRepository';
import type { ContatoPosAdocaoRepository } from '@/domain/repositories/ContatoPosAdocaoRepository';
import { canTransition } from '@/domain/rules/animalStatus';
import { hasPermission } from '@/domain/rules/permissions';

import { reviewNoteSchema } from '../validation/schemas';
import { validate } from '../validation/validate';

/**
 * Acompanhamento pós-adoção (RF0020). Os lembretes nascem no banco quando o
 * pedido é aprovado; aqui se lista o que falta e se registra cada contato.
 */
export class PosAdocaoService {
  constructor(
    private readonly contatos: ContatoPosAdocaoRepository,
    private readonly animals: AnimalRepository,
  ) {}

  /**
   * Lembretes sem resultado, do mais antigo ao mais novo. Depois de uma
   * devolução, os lembretes restantes daquela adoção deixam de fazer sentido
   * e saem da lista.
   */
  async pending(actor: User): Promise<ContatoPosAdocao[]> {
    this.require(actor);
    const all = await this.contatos.list();
    const devolvidas = new Set(all.filter((c) => c.outcome === 'devolvido').map((c) => c.adocaoId));
    return all.filter((c) => c.outcome === null && !devolvidas.has(c.adocaoId));
  }

  async forAdocao(actor: User, adocaoId: string): Promise<ContatoPosAdocao[]> {
    this.require(actor);
    return this.contatos.list({ adocaoId });
  }

  /**
   * Registra como foi o contato. Na devolução, o animal volta para
   * "disponível" pelo fluxo de status, que grava o histórico e avisa quem
   * denunciou.
   */
  async register(actor: User, id: string, outcome: unknown, note?: unknown): Promise<void> {
    this.require(actor);
    if (!CONTATO_OUTCOMES.includes(outcome as ContatoOutcome)) throw new DomainError('Informe como foi o contato.');
    const contato = await this.contatos.findById(id);
    if (!contato) throw new NotFoundError('Contato', id);
    if (contato.outcome !== null) throw new DomainError('Este contato já foi registrado.');

    await this.contatos.register(id, outcome as ContatoOutcome, validate(reviewNoteSchema, note ?? null));

    if (outcome === 'devolvido' && contato.animalId) {
      const animal = await this.animals.findById(contato.animalId);
      if (animal && canTransition(animal.status, 'disponivel')) {
        await this.animals.changeStatus(animal.id, 'disponivel', 'Devolvido após a adoção.');
      }
    }
  }

  private require(actor: User) {
    // Quem avalia os pedidos é quem acompanha depois.
    if (!hasPermission(actor, 'adocao:review')) throw new ForbiddenError();
  }
}
