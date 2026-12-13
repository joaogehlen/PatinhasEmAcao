-- =============================================================================
-- 0013 — Prestação de contas (Sprint final, RF0015 e RF0023)
--
-- O que entra já existe: são os lançamentos das vaquinhas (0006). Aqui entra o
-- que sai: os gastos da ONG, lançados pelo admin, opcionalmente ligados a uma
-- vaquinha ("como foi usado").
--
-- O resumo periódico é calculado, não publicado: prestacao_mensal() soma
-- entradas e gastos por mês. Um mês fecha sozinho quando acaba.
--
-- Transparência: quem tem conta vê os gastos e o resumo; só o admin lança e
-- remove. Sem UPDATE: lançamento errado se remove e se lança de novo, como nas
-- entradas.
--
-- Seguro para rodar mais de uma vez.
-- =============================================================================

create table if not exists public.gastos (
  id            uuid primary key default gen_random_uuid(),
  amount_cents  integer not null check (amount_cents > 0 and amount_cents <= 100000000),
  description   text not null check (char_length(trim(description)) between 3 and 200),
  category      text not null check (category in ('veterinario', 'racao', 'medicamento', 'castracao', 'estrutura', 'outro')),
  vaquinha_id   uuid references public.vaquinhas (id) on delete set null,
  spent_on      date not null default current_date,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now()
);

create index if not exists idx_gastos_spent_on on public.gastos (spent_on desc);
create index if not exists idx_gastos_vaquinha on public.gastos (vaquinha_id) where vaquinha_id is not null;

alter table public.gastos enable row level security;

drop policy if exists "gastos_select" on public.gastos;
drop policy if exists "gastos_insert" on public.gastos;
drop policy if exists "gastos_delete" on public.gastos;

create policy "gastos_select" on public.gastos for select to authenticated
  using (not public.is_guest());

create policy "gastos_insert" on public.gastos for insert to authenticated
  with check (public.auth_role() = 'admin' and created_by = (select auth.uid()));

create policy "gastos_delete" on public.gastos for delete to authenticated
  using (public.auth_role() = 'admin');

-- Resumo mensal dos últimos 12 meses, o atual incluído. SECURITY DEFINER para
-- que todos vejam o mesmo número: pela RLS, o morador não lê as entradas de
-- vaquinhas encerradas, e o total dele sairia menor. Devolve só somas.
create or replace function public.prestacao_mensal()
returns table (mes date, entradas_cents bigint, gastos_cents bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or public.is_guest() then
    return;
  end if;
  return query
  with meses as (
    select generate_series(
      date_trunc('month', current_date) - interval '11 months',
      date_trunc('month', current_date),
      interval '1 month'
    )::date as mes
  )
  select
    m.mes,
    coalesce((select sum(e.amount_cents) from public.vaquinha_entradas e
              where date_trunc('month', e.created_at)::date = m.mes), 0)::bigint,
    coalesce((select sum(g.amount_cents) from public.gastos g
              where date_trunc('month', g.spent_on)::date = m.mes), 0)::bigint
  from meses m
  order by m.mes;
end;
$$;

revoke execute on function public.prestacao_mensal() from public, anon;
grant execute on function public.prestacao_mensal() to authenticated;
