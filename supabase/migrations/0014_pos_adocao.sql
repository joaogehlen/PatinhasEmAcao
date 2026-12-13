-- =============================================================================
-- 0014 — Acompanhamento pós-adoção (Sprint final, RF0020)
--
-- Quando um pedido de adoção é aprovado, nascem três lembretes de contato com
-- quem adotou: 2, 7 e 14 dias depois. Os primeiros quinze dias são quando a
-- maior parte das devoluções acontece (RF0020).
--
-- O admin registra o resultado de cada contato: tudo bem, dificuldade ou
-- devolvido. Na devolução, o app volta o animal para "disponível" pelo fluxo
-- de status de sempre (adotado → disponivel já é transição válida desde 0001),
-- que grava o histórico.
--
-- Sem agendador: lembrete vencido é due_on <= hoje e sem resultado, calculado
-- na consulta. Push fica de fora pelo mesmo motivo da 0010.
--
-- Seguro para rodar mais de uma vez.
-- =============================================================================

create table if not exists public.contatos_pos_adocao (
  id          uuid primary key default gen_random_uuid(),
  adocao_id   uuid not null references public.adocoes (id) on delete cascade,
  due_on      date not null,
  done_at     timestamptz,
  outcome     text check (outcome in ('tudo_bem', 'dificuldade', 'devolvido')),
  note        text check (note is null or char_length(note) <= 500),
  done_by     uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (adocao_id, due_on)
);

create index if not exists idx_contatos_pendentes on public.contatos_pos_adocao (due_on) where done_at is null;

-- Pedido aprovado → três lembretes. on conflict cobre aprovar duas vezes.
create or replace function public.criar_contatos_pos_adocao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'aprovada' and old.status is distinct from 'aprovada' then
    insert into public.contatos_pos_adocao (adocao_id, due_on)
    select new.id, current_date + d from unnest(array[2, 7, 14]) as d
    on conflict (adocao_id, due_on) do nothing;
  end if;
  return null;
end;
$$;

drop trigger if exists adocoes_contatos_pos on public.adocoes;
create trigger adocoes_contatos_pos after update of status on public.adocoes
  for each row execute function public.criar_contatos_pos_adocao();

-- Registrar o resultado é a única mudança possível, e só uma vez. Quem e
-- quando são carimbados aqui.
create or replace function public.guard_contato_pos_adocao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.adocao_id, new.due_on, new.created_at) is distinct from (old.adocao_id, old.due_on, old.created_at) then
    raise exception 'O lembrete não pode ser alterado, só registrado.';
  end if;
  if old.outcome is not null then
    raise exception 'Este contato já foi registrado.';
  end if;
  if new.outcome is null then
    raise exception 'Informe como foi o contato.';
  end if;
  new.done_at := now();
  new.done_by := (select auth.uid());
  return new;
end;
$$;

drop trigger if exists contatos_pos_adocao_guard on public.contatos_pos_adocao;
create trigger contatos_pos_adocao_guard before update on public.contatos_pos_adocao
  for each row execute function public.guard_contato_pos_adocao();

alter table public.contatos_pos_adocao enable row level security;

drop policy if exists "contatos_pos_select" on public.contatos_pos_adocao;
drop policy if exists "contatos_pos_update" on public.contatos_pos_adocao;

create policy "contatos_pos_select" on public.contatos_pos_adocao for select to authenticated
  using (public.auth_role() = 'admin');

create policy "contatos_pos_update" on public.contatos_pos_adocao for update to authenticated
  using      (public.auth_role() = 'admin')
  with check (public.auth_role() = 'admin');

-- Sem INSERT nem DELETE pelo cliente: lembretes nascem do trigger.

-- O lembrete com quem adotou e o animal, para ligar sem abrir o pedido.
create or replace view public.contatos_pos_adocao_detalhe
with (security_invoker = true)
as
select c.*, ad.animal_id, ad.animal_name, ad.animal_photo, ad.requester_name, ad.requester_phone
from public.contatos_pos_adocao c
join public.adocoes_detalhe ad on ad.id = c.adocao_id;

grant select on public.contatos_pos_adocao_detalhe to authenticated;
