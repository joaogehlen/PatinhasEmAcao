import { CasoService } from '@/application/services/CasoService';
import { GastoService } from '@/application/services/GastoService';
import { ForbiddenError, NotFoundError, ValidationError } from '@/domain/errors';

import {
  InMemoryAcionamentoRepository,
  InMemoryAnimalRepository,
  InMemoryGastoRepository,
  fixedClock,
  makeAnimal,
  makeGuest,
  makeUser,
  sequentialIds,
} from './fakes';

describe('fila de casos abertos e acionamento (PB28, RF0022)', () => {
  function setup() {
    const animals = new InMemoryAnimalRepository();
    const log = new InMemoryAcionamentoRepository();
    const service = new CasoService(animals, log, sequentialIds(), fixedClock);
    const admin = makeUser('admin');
    const outra = makeUser('admin', { id: 'admin-2', name: 'Bia' });
    return { animals, log, service, admin, outra };
  }

  it('lista só denúncias, da que espera há mais tempo para a mais nova', async () => {
    const { animals, service, admin } = setup();
    animals.rows.set('novo', makeAnimal({ id: 'novo', status: 'denunciado', createdAt: '2026-09-10T00:00:00.000Z' }));
    animals.rows.set('velho', makeAnimal({ id: 'velho', status: 'denunciado', createdAt: '2026-09-01T00:00:00.000Z' }));
    animals.rows.set('resgatado', makeAnimal({ id: 'resgatado', status: 'resgatado' }));

    const queue = await service.openQueue(admin);
    expect(queue.map((c) => c.animal.id)).toEqual(['velho', 'novo']);
    expect(queue.every((c) => c.responsavel === null)).toBe(true);
  });

  it('o responsável é o último acionado', async () => {
    const { animals, log, service, admin, outra } = setup();
    animals.rows.set('a', makeAnimal({ id: 'a', status: 'denunciado' }));
    log.rows.push({ id: '1', animalId: 'a', adminId: admin.id, note: null, createdBy: admin.id, createdAt: '2026-09-12T00:00:00.000Z' });
    log.rows.push({ id: '2', animalId: 'a', adminId: outra.id, note: null, createdBy: admin.id, createdAt: '2026-09-13T00:00:00.000Z' });

    const [caso] = await service.openQueue(admin);
    expect(caso.responsavel?.adminId).toBe(outra.id);
  });

  it('aciona com observação e recusa animal inexistente', async () => {
    const { animals, log, service, admin, outra } = setup();
    animals.rows.set('a', makeAnimal({ id: 'a', status: 'denunciado' }));

    await service.assign(admin, 'a', outra.id, '  vai de carro  ');
    expect(log.rows[0]).toMatchObject({ animalId: 'a', adminId: outra.id, note: 'vai de carro' });
    await expect(service.assign(admin, 'x', outra.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('conta acionamentos por pessoa no período, de quem mais recebeu para quem menos', async () => {
    const { log, service, admin, outra } = setup();
    const push = (id: string, adminId: string, createdAt: string) =>
      log.rows.push({ id, animalId: 'a', adminId, note: null, createdBy: null, createdAt, adminName: adminId });
    push('1', admin.id, '2026-09-10T00:00:00.000Z');
    push('2', outra.id, '2026-09-11T00:00:00.000Z');
    push('3', outra.id, '2026-09-12T00:00:00.000Z');
    push('4', admin.id, '2026-07-01T00:00:00.000Z'); // fora dos 30 dias

    expect(await service.distribution(admin, 30)).toEqual([
      { adminId: outra.id, adminName: outra.id, total: 2 },
      { adminId: admin.id, adminName: admin.id, total: 1 },
    ]);
  });

  it('morador e convidado não veem a fila', async () => {
    const { service } = setup();
    await expect(service.openQueue(makeUser('morador'))).rejects.toBeInstanceOf(ForbiddenError);
    await expect(service.openQueue(makeGuest())).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('prestação de contas (PB19, PB29)', () => {
  const valid = { amountCents: 12000, description: 'Consulta da Paçoca', category: 'veterinario', vaquinhaId: null, spentOn: '2026-09-10' };

  function setup() {
    const repo = new InMemoryGastoRepository();
    return { repo, service: new GastoService(repo, sequentialIds(), fixedClock) };
  }

  it('admin lança e remove; morador só vê', async () => {
    const { repo, service } = setup();
    const admin = makeUser('admin');
    const morador = makeUser('morador');

    const gasto = await service.add(admin, valid);
    expect(gasto).toMatchObject({ amountCents: 12000, createdBy: admin.id });
    expect(await service.list(morador)).toHaveLength(1);

    await expect(service.add(morador, valid)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(service.remove(morador, gasto.id)).rejects.toBeInstanceOf(ForbiddenError);
    await service.remove(admin, gasto.id);
    expect(repo.rows).toHaveLength(0);
  });

  it('convidado não vê contas', async () => {
    const { service } = setup();
    await expect(service.list(makeGuest())).rejects.toBeInstanceOf(ForbiddenError);
    await expect(service.monthly(makeGuest())).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('recusa valor zero, categoria desconhecida e data futura', async () => {
    const { service } = setup();
    const admin = makeUser('admin');
    for (const bad of [{ amountCents: 0 }, { category: 'festa' }, { spentOn: '2999-01-01' }, { spentOn: '10/09/2026' }]) {
      await expect(service.add(admin, { ...valid, ...bad })).rejects.toBeInstanceOf(ValidationError);
    }
  });

  it('filtra os gastos de uma vaquinha', async () => {
    const { service } = setup();
    const admin = makeUser('admin');
    const vaquinhaId = '6f1c2a9e-3b7d-4c55-9a1e-2d8f4b6c0a11';
    await service.add(admin, { ...valid, vaquinhaId });
    await service.add(admin, valid);
    expect(await service.list(admin, { vaquinhaId })).toHaveLength(1);
  });
});
