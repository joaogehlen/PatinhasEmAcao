import { AuthService } from '@/application/services/AuthService';
import { CasoService } from '@/application/services/CasoService';
import { GastoService } from '@/application/services/GastoService';
import { PainelService } from '@/application/services/PainelService';
import { PosAdocaoService } from '@/application/services/PosAdocaoService';
import type { ContatoPosAdocao } from '@/domain/entities/ContatoPosAdocao';
import { isContatoDue } from '@/domain/entities/ContatoPosAdocao';
import { AuthenticationError, DomainError, ForbiddenError, NotFoundError, ValidationError } from '@/domain/errors';

import {
  InMemoryAcionamentoRepository,
  InMemoryAnimalRepository,
  InMemoryContatoPosAdocaoRepository,
  InMemoryGastoRepository,
  FakeAuthProvider,
  InMemoryUserRepository,
  fixedClock,
  insertUser,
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

describe('acompanhamento pós-adoção (PB27)', () => {
  function contato(overrides: Partial<ContatoPosAdocao>): ContatoPosAdocao {
    return { id: 'c1', adocaoId: 'ad1', dueOn: '2026-09-16', doneAt: null, outcome: null, note: null, doneBy: null, animalId: 'animal-1', ...overrides };
  }

  function setup() {
    const animals = new InMemoryAnimalRepository();
    const repo = new InMemoryContatoPosAdocaoRepository();
    animals.rows.set('animal-1', makeAnimal({ status: 'adotado' }));
    return { animals, repo, service: new PosAdocaoService(repo, animals), admin: makeUser('admin') };
  }

  it('lista os pendentes por data e tira os da adoção devolvida', async () => {
    const { repo, service, admin } = setup();
    repo.rows.push(
      contato({ id: 'c2', dueOn: '2026-09-21' }),
      contato({ id: 'c1', dueOn: '2026-09-16' }),
      contato({ id: 'feito', dueOn: '2026-09-15', outcome: 'tudo_bem' }),
      contato({ id: 'x1', adocaoId: 'ad2', dueOn: '2026-09-16', outcome: 'devolvido' }),
      contato({ id: 'x2', adocaoId: 'ad2', dueOn: '2026-09-21' }),
    );
    expect((await service.pending(admin)).map((c) => c.id)).toEqual(['c1', 'c2']);
  });

  it('devolução volta o animal para disponível, com histórico', async () => {
    const { animals, repo, service, admin } = setup();
    repo.rows.push(contato({}));

    await service.register(admin, 'c1', 'devolvido', 'Não se adaptou ao gato da casa.');
    expect(repo.rows[0]).toMatchObject({ outcome: 'devolvido', note: 'Não se adaptou ao gato da casa.' });
    expect(animals.rows.get('animal-1')?.status).toBe('disponivel');
    expect(animals.history.at(-1)).toMatchObject({ fromStatus: 'adotado', toStatus: 'disponivel' });
  });

  it('tudo bem não mexe no animal; registro é único e o resultado é obrigatório', async () => {
    const { animals, repo, service, admin } = setup();
    repo.rows.push(contato({}));

    await expect(service.register(admin, 'c1', 'talvez')).rejects.toBeInstanceOf(DomainError);
    await service.register(admin, 'c1', 'tudo_bem');
    expect(animals.rows.get('animal-1')?.status).toBe('adotado');
    await expect(service.register(admin, 'c1', 'tudo_bem')).rejects.toBeInstanceOf(DomainError);
  });

  it('morador não acompanha', async () => {
    const { service } = setup();
    await expect(service.pending(makeUser('morador'))).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('lembrete vence no dia combinado', () => {
    expect(isContatoDue({ dueOn: '2026-09-16', outcome: null }, '2026-09-16')).toBe(true);
    expect(isContatoDue({ dueOn: '2026-09-17', outcome: null }, '2026-09-16')).toBe(false);
    expect(isContatoDue({ dueOn: '2026-09-10', outcome: 'tudo_bem' }, '2026-09-16')).toBe(false);
  });
});

describe('painel do admin', () => {
  it('passa o início do período e recusa quem não é admin', async () => {
    const calls: (string | null)[] = [];
    const empty = { denuncias: 0, resgates: 0, adocoes: 0, devolucoes: 0, casosAbertos: 0, horasAteResgate: null };
    const service = new PainelService({ resumo: async (since) => (calls.push(since), empty) }, fixedClock);
    const admin = makeUser('admin');

    await service.resumo(admin, 30);
    await service.resumo(admin, null);
    expect(calls).toEqual(['2026-08-15T12:00:00.000Z', null]);
    await expect(service.resumo(makeUser('morador'), 30)).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('esqueci minha senha', () => {
  function setup() {
    const repo = new InMemoryUserRepository();
    const provider = new FakeAuthProvider(repo);
    const morador = makeUser('morador');
    insertUser(repo, provider, morador);
    return { provider, auth: new AuthService(provider), morador };
  }

  it('troca a senha com o código e entra', async () => {
    const { provider, auth, morador } = setup();
    await auth.requestPasswordReset({ email: morador.email });
    await auth.resetPassword({ email: morador.email, code: '123456', password: 'nova-senha' });
    expect(provider.current?.id).toBe(morador.id);
    await expect(auth.login({ email: morador.email, password: 'nova-senha' })).resolves.toMatchObject({ id: morador.id });
  });

  it('recusa código errado, código não numérico e senha curta', async () => {
    const { auth, morador } = setup();
    await auth.requestPasswordReset({ email: morador.email });
    await expect(auth.resetPassword({ email: morador.email, code: '000000', password: 'nova-senha' })).rejects.toBeInstanceOf(AuthenticationError);
    await expect(auth.resetPassword({ email: morador.email, code: 'abc', password: 'nova-senha' })).rejects.toBeInstanceOf(ValidationError);
    await expect(auth.resetPassword({ email: morador.email, code: '123456', password: '123' })).rejects.toBeInstanceOf(ValidationError);
  });

  it('e-mail sem conta não dá erro, para não revelar quem usa o app', async () => {
    const { auth } = setup();
    await expect(auth.requestPasswordReset({ email: 'ninguem@teste.com' })).resolves.toBeUndefined();
  });
});
