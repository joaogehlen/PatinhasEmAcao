-- =============================================================================
-- 0015 — Painel do admin (Sprint final)
--
-- Números da operação num período, contados a partir do histórico de status,
-- que é a trilha imutável do que aconteceu: denúncias recebidas, resgates,
-- adoções e devoluções; casos abertos agora; e quanto tempo, em média, uma
-- denúncia leva para virar resgate.
--
-- Só números reais do banco. Sem dado, o painel mostra zero.
--
-- Seguro para rodar mais de uma vez.
-- =============================================================================

create or replace function public.painel_resumo(p_desde timestamptz default null)
returns table (
  denuncias        integer,
  resgates         integer,
  adocoes          integer,
  devolucoes       integer,
  casos_abertos    integer,
  horas_ate_resgate numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.auth_role() is distinct from 'admin' then
    raise exception 'Apenas administradores veem o painel.';
  end if;

  return query
  with periodo as (
    select h.*
    from public.animal_status_history h
    where p_desde is null or h.changed_at >= p_desde
  )
  select
    (select count(*) from periodo where from_status is null and to_status = 'denunciado')::integer,
    (select count(*) from periodo where to_status = 'resgatado')::integer,
    (select count(*) from periodo where to_status = 'adotado')::integer,
    (select count(*) from periodo where from_status = 'adotado' and to_status = 'disponivel')::integer,
    (select count(*) from public.animals where status = 'denunciado')::integer,
    (select round(avg(extract(epoch from (p.changed_at - a.created_at)) / 3600)::numeric, 1)
       from periodo p join public.animals a on a.id = p.animal_id
      where p.to_status = 'resgatado' and p.from_status = 'denunciado');
end;
$$;

revoke execute on function public.painel_resumo(timestamptz) from public, anon;
grant execute on function public.painel_resumo(timestamptz) to authenticated;
