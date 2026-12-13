import type { Acionamento, AcionamentoCount } from '@/domain/entities/Acionamento';
import type { Animal } from '@/domain/entities/Animal';
import type { User } from '@/domain/entities/User';
import { ForbiddenError, NotFoundError } from '@/domain/errors';
import type { AcionamentoRepository } from '@/domain/repositories/AcionamentoRepository';
import type { AnimalRepository } from '@/domain/repositories/AnimalRepository';
import { hasPermission } from '@/domain/rules/permissions';

import type { Clock, IdGenerator } from '../ports';
import { statusNoteSchema } from '../validation/schemas';
import { validate } from '../validation/validate';

export interface CasoAberto {
  animal: Animal;
  /** Último acionamento do caso; null se ninguém foi chamado ainda. */
  responsavel: Acionamento | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Fila de casos abertos (RF0021) e acionamento da equipe (RF0022).
 *
 * Caso aberto é a denúncia que ainda não virou resgate. A fila é atendida por
 * tempo de espera: a mais antiga primeiro.
 */
export class CasoService {
  constructor(
    private readonly animals: AnimalRepository,
    private readonly acionamentos: AcionamentoRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async openQueue(actor: User): Promise<CasoAberto[]> {
    this.require(actor);
    const open = (await this.animals.list({ status: 'denunciado' })).sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt),
    );
    if (open.length === 0) return [];

    const log = await this.acionamentos.list({ animalIds: open.map((animal) => animal.id) });
    const latest = new Map<string, Acionamento>();
    // A lista vem do mais recente para o mais antigo: o primeiro visto é o atual.
    for (const entry of log) if (!latest.has(entry.animalId)) latest.set(entry.animalId, entry);

    return open.map((animal) => ({ animal, responsavel: latest.get(animal.id) ?? null }));
  }

  async assign(actor: User, animalId: string, adminId: string, note?: unknown): Promise<Acionamento> {
    this.require(actor);
    if (!(await this.animals.findById(animalId))) throw new NotFoundError('Animal', animalId);

    const acionamento: Acionamento = {
      id: this.ids.next(),
      animalId,
      adminId,
      note: validate(statusNoteSchema, note ?? null),
      createdBy: actor.id,
      createdAt: this.clock.nowIso(),
    };
    await this.acionamentos.create(acionamento);
    return acionamento;
  }

  /** Acionamentos de um caso, mais recentes primeiro. */
  async history(actor: User, animalId: string): Promise<Acionamento[]> {
    this.require(actor);
    return this.acionamentos.list({ animalIds: [animalId] });
  }

  /**
   * Quantos casos cada pessoa recebeu nos últimos `days` dias, de quem mais
   * recebeu para quem menos. Só mostra a concentração; não sugere ninguém.
   */
  async distribution(actor: User, days = 30): Promise<AcionamentoCount[]> {
    this.require(actor);
    const since = new Date(Date.parse(this.clock.nowIso()) - days * DAY_MS).toISOString();
    const counts = new Map<string, AcionamentoCount>();
    for (const entry of await this.acionamentos.list({ since })) {
      const current = counts.get(entry.adminId) ?? { adminId: entry.adminId, adminName: entry.adminName ?? null, total: 0 };
      current.total++;
      counts.set(entry.adminId, current);
    }
    return [...counts.values()].sort((a, b) => b.total - a.total);
  }

  private require(actor: User) {
    if (!hasPermission(actor, 'caso:manage')) throw new ForbiddenError();
  }
}
