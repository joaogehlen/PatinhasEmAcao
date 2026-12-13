-- =============================================================================
-- 0012 — Fila de casos abertos e acionamento (Sprint final, RF0021 e RF0022)
--
-- A fila de casos abertos não precisa de tabela: é a lista de animais em
-- 'denunciado', do mais antigo para o mais novo. O tempo de espera é
-- now() - created_at.
--
-- Acionamento é o registro de quem da equipe foi chamado para atender um caso.
-- É um log: não se edita nem se apaga, e o responsável atual é o último
-- acionamento. Serve para tornar visível a concentração de casos numa pessoa
-- (RF0022) — sem distribuir nada automaticamente.
--
-- O admin acionado recebe aviso, a menos que tenha acionado a si mesmo.
--
-- Seguro para rodar mais de uma vez.
-- =============================================================================

create table if not exists public.acionamentos (
  id          uuid primary key default gen_random_uuid(),
  animal_id   uuid not null references public.animals (id) on delete cascade,
  admin_id    uuid not null references public.profiles (id) on delete cascade,
  created_by  uuid references public.profiles (id) on delete set null,
  note        text check (note is null or char_length(note) <= 300),
  created_at  timestamptz not null default now()
);

create index if not exists idx_acionamentos_animal on public.acionamentos (animal_id, created_at desc);
create index if not exists idx_acionamentos_created on public.acionamentos (created_at desc);

-- Quem acionou e quando são carimbados aqui, não confiados ao cliente.
create or replace function public.guard_acionamento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.profiles p where p.id = new.admin_id and p.role = 'admin' and p.deleted_at is null
  ) then
    raise exception 'Só é possível acionar alguém da equipe da ONG.';
  end if;
  new.created_by := (select auth.uid());
  new.created_at := now();
  return new;
end;
$$;

drop trigger if exists acionamentos_guard on public.acionamentos;
create trigger acionamentos_guard before insert on public.acionamentos
  for each row execute function public.guard_acionamento();

alter table public.acionamentos enable row level security;

drop policy if exists "acionamentos_select" on public.acionamentos;
drop policy if exists "acionamentos_insert" on public.acionamentos;

create policy "acionamentos_select" on public.acionamentos for select to authenticated
  using (public.auth_role() = 'admin');

create policy "acionamentos_insert" on public.acionamentos for insert to authenticated
  with check (public.auth_role() = 'admin');

-- Sem UPDATE nem DELETE: acionar outra pessoa é um novo registro.

-- Nome de quem foi acionado, para a fila e a página do animal. O admin já lê
-- profiles pela RLS; security_invoker mantém a RLS de cada tabela.
create or replace view public.acionamentos_detalhe
with (security_invoker = true)
as
select ac.*, p.name as admin_name, p.avatar_url as admin_avatar
from public.acionamentos ac
left join public.profiles p on p.id = ac.admin_id;

grant select on public.acionamentos_detalhe to authenticated;

-- Aviso para quem foi acionado ---------------------------------------------------
alter table public.avisos drop constraint if exists avisos_kind_check;
alter table public.avisos add constraint avisos_kind_check
  check (kind in ('denuncia_nova', 'status_animal', 'adocao_nova', 'adocao_status', 'caso_acionado'));

create or replace function public.aviso_caso_acionado()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_animal text;
begin
  if new.admin_id is not distinct from new.created_by then return null; end if;
  select name into v_animal from public.animals where id = new.animal_id;
  insert into public.avisos (user_id, kind, title, body, animal_id)
  values (
    new.admin_id, 'caso_acionado', 'Você foi acionado',
    coalesce(v_animal, 'Um animal') || ' precisa de atendimento.' || coalesce(' ' || new.note, ''),
    new.animal_id
  );
  return null;
end;
$$;

drop trigger if exists acionamentos_aviso on public.acionamentos;
create trigger acionamentos_aviso after insert on public.acionamentos
  for each row execute function public.aviso_caso_acionado();
