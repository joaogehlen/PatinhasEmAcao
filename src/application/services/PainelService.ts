import type { PainelResumo } from '@/domain/entities/Painel';
import type { User } from '@/domain/entities/User';
import { ForbiddenError } from '@/domain/errors';
import type { PainelRepository } from '@/domain/repositories/PainelRepository';
import { hasPermission } from '@/domain/rules/permissions';

import type { Clock } from '../ports';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Painel do admin: os números da operação nos últimos `days` dias, ou em todo o histórico. */
export class PainelService {
  constructor(
    private readonly painel: PainelRepository,
    private readonly clock: Clock,
  ) {}

  async resumo(actor: User, days: number | null): Promise<PainelResumo> {
    if (!hasPermission(actor, 'caso:manage')) throw new ForbiddenError();
    const since = days === null ? null : new Date(Date.parse(this.clock.nowIso()) - days * DAY_MS).toISOString();
    return this.painel.resumo(since);
  }
}
