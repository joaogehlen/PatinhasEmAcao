import type { Gasto, MesContas } from '@/domain/entities/Gasto';
import type { User } from '@/domain/entities/User';
import { ForbiddenError } from '@/domain/errors';
import type { GastoFilters, GastoRepository } from '@/domain/repositories/GastoRepository';
import { hasPermission, type Permission } from '@/domain/rules/permissions';

import type { Clock, IdGenerator } from '../ports';
import { gastoInputSchema } from '../validation/schemas';
import { validate } from '../validation/validate';

/**
 * Prestação de contas (RF0015, RF0023): os gastos da ONG e o resumo mensal de
 * entradas e gastos. Quem tem conta vê; só o admin lança e remove.
 */
export class GastoService {
  constructor(
    private readonly gastos: GastoRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async list(actor: User, filters?: GastoFilters): Promise<Gasto[]> {
    this.require(actor, 'contas:view');
    return this.gastos.list(filters);
  }

  async monthly(actor: User): Promise<MesContas[]> {
    this.require(actor, 'contas:view');
    return this.gastos.monthly();
  }

  async add(actor: User, input: unknown): Promise<Gasto> {
    this.require(actor, 'contas:manage');
    const gasto: Gasto = {
      ...validate(gastoInputSchema, input),
      id: this.ids.next(),
      createdBy: actor.id,
      createdAt: this.clock.nowIso(),
    };
    await this.gastos.create(gasto);
    return gasto;
  }

  async remove(actor: User, id: string): Promise<void> {
    this.require(actor, 'contas:manage');
    await this.gastos.delete(id);
  }

  private require(actor: User, permission: Permission) {
    if (!hasPermission(actor, permission)) throw new ForbiddenError();
  }
}
