-- =============================================================================
-- Patinhas em Ação — simulação de alguns dias de uso (para o vídeo de demonstração)
--
-- Cria uma história coerente nas últimas três semanas, com datas relativas a
-- agora: denúncias de moradores, acionamento da equipe, resgates, tratamento,
-- pedidos de adoção (aprovado, recusado, em análise, enviado), contatos
-- pós-adoção (um feito, um atrasado, uma devolução), gastos, vaquinhas,
-- notícias no mural e os avisos que cada passo teria gerado.
--
-- TUDO É FICTÍCIO: pessoas, telefones, valores e animais. As fotos são do
-- Unsplash (placeholder). Não use em produção.
--
-- PRÉ-REQUISITOS: as migrações até 0015 e pelo menos uma conta de admin.
-- O admin principal é o admin mais antigo do banco; o morador principal é o
-- morador com e-mail mais antigo, ou carlos@patinhas.org (senha demo1234),
-- criado aqui se não houver nenhum. O fim da execução mostra os e-mails usados.
--
-- Contas criadas aqui, todas com a senha  demo1234 :
--   bia@patinhas.org      admin    (Bia Fontana)
--   rafael@patinhas.org   admin    (Rafael Menezes)
--   ana@patinhas.org      morador  (Ana Paula Ribeiro)
--   joao@patinhas.org     morador  (João Vitor Dal Pai)
--   lucia@patinhas.org    morador  (Lúcia Bertolini)
--   marcos@patinhas.org   morador  (Marcos Antunes)
--
-- Para gravar o vídeo: entre com o admin principal (gestão) e com o morador
-- principal (ele tem um pedido de adoção enviado).
--
-- Como funciona: os triggers de animals, histórico, adoções, acionamentos e
-- contatos ficam desligados durante a carga, para que as datas do passado
-- sejam gravadas como estão (os triggers carimbariam "agora"). Os avisos são
-- recriados no fim, com as mesmas regras da migração 0010. Tudo numa
-- transação: se algo falhar, nada fica pela metade.
--
-- Roda uma vez: se a Bia já existir, não faz nada.
-- =============================================================================

begin;

-- Utilitários desta sessão ----------------------------------------------------

create function pg_temp.ago(d numeric) returns timestamptz
language sql as $$ select now() - d * interval '1 day' $$;

-- Cria a conta de login (como criar_usuarios.sql) e ajusta o perfil.
create function pg_temp.conta(p_email text, p_nome text, p_perfil text, p_phone text) returns uuid
language plpgsql as $$
declare
  uid uuid;
begin
  select id into uid from auth.users where lower(email) = lower(p_email);
  if uid is null then
    uid := gen_random_uuid();
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) values (
      '00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated',
      lower(p_email), extensions.crypt('demo1234', extensions.gen_salt('bf')), now() - interval '30 days',
      '{"provider":"email","providers":["email"]}', jsonb_build_object('name', p_nome),
      now() - interval '30 days', now() - interval '30 days', '', '', '', ''
    );
    insert into auth.identities (
      id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at
    ) values (
      gen_random_uuid(), uid, uid::text, 'email',
      jsonb_build_object('sub', uid::text, 'email', lower(p_email), 'email_verified', true),
      now(), now(), now()
    );
  end if;
  update public.profiles
  set name = p_nome, role = p_perfil::public.user_role, phone = p_phone, deleted_at = null,
      created_at = now() - interval '30 days'
  where id = uid;
  return uid;
end;
$$;

create function pg_temp.animal(
  p_name text, p_species text, p_size text, p_sex text, p_age int, p_temper text,
  p_desc text, p_health text, p_status text, p_photo text, p_lat float8, p_lng float8,
  p_by uuid, p_at timestamptz
) returns uuid
language plpgsql as $$
declare
  v_id uuid;
begin
  insert into public.animals
    (name, species, size, sex, age_months, temperament, description, health_notes, status,
     photo_uri, latitude, longitude, created_by, created_at, updated_at)
  values
    (p_name, p_species::public.animal_species, p_size::public.animal_size, p_sex::public.animal_sex, p_age,
     p_temper::public.animal_temperament, p_desc, p_health, p_status::public.animal_status,
     'https://images.unsplash.com/photo-' || p_photo || '?w=900&q=80&auto=format&fit=crop',
     p_lat, p_lng, p_by, p_at, p_at)
  returning id into v_id;
  return v_id;
end;
$$;

create function pg_temp.hist(p_animal uuid, p_from text, p_to text, p_note text, p_by uuid, p_at timestamptz) returns void
language sql as $$
  insert into public.animal_status_history (animal_id, from_status, to_status, note, changed_by, changed_at)
  values (p_animal, p_from::public.animal_status, p_to::public.animal_status, p_note, p_by, p_at);
  update public.animals set updated_at = greatest(updated_at, p_at) where id = p_animal;
$$;

create function pg_temp.aciona(p_animal uuid, p_admin uuid, p_by uuid, p_note text, p_at timestamptz) returns void
language sql as $$
  insert into public.acionamentos (animal_id, admin_id, created_by, note, created_at)
  values (p_animal, p_admin, p_by, p_note, p_at);
$$;

-- Carga ------------------------------------------------------------------------

alter table public.animals disable trigger user;
alter table public.animal_status_history disable trigger user;
alter table public.adocoes disable trigger user;
alter table public.acionamentos disable trigger user;
alter table public.contatos_pos_adocao disable trigger user;

do $$
declare
  a_admin  uuid;
  a_bia    uuid;
  a_rafa   uuid;
  m_carlos uuid;
  m_ana    uuid;
  m_joao   uuid;
  m_lucia  uuid;
  m_marcos uuid;

  pipoca   uuid;
  biscoito uuid;
  tobias   uuid;
  fumaca   uuid;
  duque    uuid;
  amora    uuid;
  bolinha  uuid;
  rodov    uuid;
  caramela uuid;
  ferragem uuid;
  filhotes uuid;

  ad       uuid;
  v_amora  uuid;
  v_abrigo uuid;
  v_castra uuid;
  demo     uuid[];
  img      constant text := 'https://images.unsplash.com/photo-';
  cover    constant text := '?w=1200&q=80&auto=format&fit=crop';
begin
  if exists (select 1 from public.profiles where email = 'bia@patinhas.org') then
    raise notice 'A simulação já foi aplicada (bia@patinhas.org existe). Nada foi feito.';
    return;
  end if;

  -- Admin e morador principais: os que já existem no banco.
  select id into a_admin from public.profiles
  where role = 'admin' and deleted_at is null and email is not null
  order by created_at limit 1;
  if a_admin is null then
    raise exception 'Nenhum administrador encontrado. Crie um com supabase/criar_usuarios.sql antes.';
  end if;
  select id into m_carlos from public.profiles
  where role = 'morador' and deleted_at is null and email is not null
  order by created_at limit 1;
  if m_carlos is null then
    m_carlos := pg_temp.conta('carlos@patinhas.org', 'Carlos Souza', 'morador', '54999990001');
  end if;
  if to_regclass('public.contatos_pos_adocao') is null or to_regclass('public.gastos') is null then
    raise exception 'Aplique as migrações 0012 a 0015 antes deste arquivo.';
  end if;
  -- Pessoas ---------------------------------------------------------------------
  a_bia    := pg_temp.conta('bia@patinhas.org',    'Bia Fontana',        'admin',   '54999990010');
  a_rafa   := pg_temp.conta('rafael@patinhas.org', 'Rafael Menezes',     'admin',   '54999990011');
  m_ana    := pg_temp.conta('ana@patinhas.org',    'Ana Paula Ribeiro',  'morador', '54999990002');
  m_joao   := pg_temp.conta('joao@patinhas.org',   'João Vitor Dal Pai', 'morador', '54999990003');
  m_lucia  := pg_temp.conta('lucia@patinhas.org',  'Lúcia Bertolini',    'morador', '54999990004');
  m_marcos := pg_temp.conta('marcos@patinhas.org', 'Marcos Antunes',     'morador', '54999990005');
  update public.profiles set phone = coalesce(phone, '54999990001') where id = m_carlos;

  -- Tobias: adotado, com dificuldade, devolvido ontem ----------------------------
  tobias := pg_temp.animal('Tobias', 'cachorro', 'grande', 'macho', 30, 'agitado',
    'Grandalhão cheio de energia, adora correr e buscar a bolinha. Precisa de casa com pátio e de alguém que goste de passear.',
    'Vacinado, vermifugado e castrado.', 'disponivel', '1588943211346-0908a1fb0b01', -28.8751, -52.1779, a_admin, pg_temp.ago(20));
  perform pg_temp.hist(tobias, null, 'disponivel', 'Cadastro inicial', a_admin, pg_temp.ago(20));
  insert into public.adocoes (animal_id, requester_id, housing, has_yard, other_animals, has_children, experience, reason,
                              status, review_note, reviewed_by, reviewed_at, created_at, updated_at)
  values (tobias, m_marcos, 'casa', true, null, true, 'Tive um labrador por 12 anos.',
          'Meus filhos pedem um cachorro há tempos e temos pátio grande para ele correr.',
          'aprovada', 'Aprovado! Entrega combinada para sábado.', a_bia, pg_temp.ago(15.1), pg_temp.ago(17), pg_temp.ago(15.1))
  returning id into ad;
  perform pg_temp.hist(tobias, 'disponivel', 'adotado', 'Pedido de adoção aprovado.', a_bia, pg_temp.ago(15));
  insert into public.contatos_pos_adocao (adocao_id, due_on, done_at, outcome, note, done_by, created_at) values
    (ad, pg_temp.ago(13)::date, pg_temp.ago(12.9), 'tudo_bem', 'Adaptação começando; ainda estranha o pátio, mas come bem.', a_bia, pg_temp.ago(15.1)),
    (ad, pg_temp.ago(8)::date,  pg_temp.ago(7.9),  'dificuldade', 'Late muito à noite e os vizinhos reclamaram. Passamos dicas de passeio e brinquedos.', a_bia, pg_temp.ago(15.1)),
    (ad, pg_temp.ago(1)::date,  pg_temp.ago(0.8),  'devolvido', 'A família vai se mudar para apartamento e não conseguiu ficar com ele. Tobias voltou bem.', a_bia, pg_temp.ago(15.1));
  perform pg_temp.hist(tobias, 'adotado', 'disponivel', 'Devolvido após a adoção.', a_bia, pg_temp.ago(0.8));

  -- Pipoca: denúncia → resgate → tratamento → adoção; primeiro contato feito ----
  pipoca := pg_temp.animal('Pipoca', 'gato', 'pequeno', 'femea', 4, 'brincalhao',
    'Filhote tricolor encontrada no pátio da escola estadual. Curiosa, brinca com tudo e adora colo.',
    'Vacinada e vermifugada. Castração prevista aos 6 meses.', 'adotado', '1518791841217-8f162f1e1131', -28.8722, -52.1735, m_carlos, pg_temp.ago(10.2));
  perform pg_temp.hist(pipoca, null, 'denunciado', 'Cadastro inicial', m_carlos, pg_temp.ago(10.2));
  perform pg_temp.aciona(pipoca, a_admin, a_admin, 'Fica no pátio da escola, perto do portão dos fundos.', pg_temp.ago(10.1));
  perform pg_temp.hist(pipoca, 'denunciado', 'resgatado', 'Recolhida no pátio da escola, com fome e assustada.', a_admin, pg_temp.ago(9.9));
  perform pg_temp.hist(pipoca, 'resgatado', 'em_tratamento', 'Sarna leve e pulgas; banho medicamentoso.', a_admin, pg_temp.ago(9.8));
  perform pg_temp.hist(pipoca, 'em_tratamento', 'disponivel', 'Tratamento concluído, vacinada.', a_admin, pg_temp.ago(7.5));
  insert into public.adocoes (animal_id, requester_id, housing, has_yard, other_animals, has_children, experience, reason,
                              status, review_note, reviewed_by, reviewed_at, created_at, updated_at)
  values (pipoca, m_lucia, 'apartamento', false, null, true, 'Sempre tivemos gatos na família.',
          'As crianças se apaixonaram pela foto dela e temos tela em todas as janelas.',
          'aprovada', 'Aprovado! Combinamos a entrega para amanhã.', a_admin, pg_temp.ago(6.1), pg_temp.ago(7.2), pg_temp.ago(6.1))
  returning id into ad;
  perform pg_temp.hist(pipoca, 'disponivel', 'adotado', 'Pedido de adoção aprovado.', a_admin, pg_temp.ago(6));
  insert into public.contatos_pos_adocao (adocao_id, due_on, done_at, outcome, note, done_by, created_at) values
    (ad, pg_temp.ago(4)::date,  pg_temp.ago(3.9), 'tudo_bem', 'Pipoca já dorme na cama das crianças. Comendo bem.', a_admin, pg_temp.ago(6.1)),
    (ad, pg_temp.ago(-1)::date, null, null, null, null, pg_temp.ago(6.1)),
    (ad, pg_temp.ago(-8)::date, null, null, null, null, pg_temp.ago(6.1));

  -- Biscoito: adotado pelo João; o pedido da Ana foi recusado; contato atrasado -
  biscoito := pg_temp.animal('Biscoito', 'cachorro', 'medio', 'macho', 18, 'docil',
    'Caramelo brincalhão e muito educado. Anda bem na guia e se dá bem com outros cães.',
    'Vacinado, vermifugado e castrado.', 'adotado', '1537151608828-ea2b11777ee8', -28.8769, -52.1748, m_ana, pg_temp.ago(9));
  perform pg_temp.hist(biscoito, null, 'denunciado', 'Cadastro inicial', m_ana, pg_temp.ago(9));
  perform pg_temp.aciona(biscoito, a_bia, a_admin, 'Amarrado num poste na rua Júlio de Castilhos.', pg_temp.ago(8.9));
  perform pg_temp.hist(biscoito, 'denunciado', 'resgatado', 'Estava amarrado num poste, sem água. Dono não localizado.', a_bia, pg_temp.ago(8.2));
  perform pg_temp.hist(biscoito, 'resgatado', 'disponivel', 'Saudável, vacinado e castrado.', a_bia, pg_temp.ago(5.2));
  insert into public.adocoes (animal_id, requester_id, housing, has_yard, other_animals, has_children, experience, reason,
                              status, review_note, reviewed_by, reviewed_at, created_at, updated_at)
  values (biscoito, m_joao, 'casa', true, 'Uma gata castrada, a Mimi.', false, 'Cresci com cachorros no sítio dos meus pais.',
          'Moro sozinho, trabalho em casa e quero um companheiro para as caminhadas.',
          'aprovada', 'Aprovado. Obrigado por adotar!', a_admin, pg_temp.ago(3.1), pg_temp.ago(5), pg_temp.ago(3.1))
  returning id into ad;
  insert into public.contatos_pos_adocao (adocao_id, due_on, created_at) values
    (ad, pg_temp.ago(1)::date,   pg_temp.ago(3.1)),
    (ad, pg_temp.ago(-4)::date,  pg_temp.ago(3.1)),
    (ad, pg_temp.ago(-11)::date, pg_temp.ago(3.1));
  insert into public.adocoes (animal_id, requester_id, housing, has_yard, other_animals, has_children, experience, reason,
                              status, review_note, reviewed_by, reviewed_at, created_at, updated_at)
  values (biscoito, m_ana, 'casa', true, null, false, null,
          'Fui eu que denunciei o Biscoito e me apeguei a ele desde o primeiro dia.',
          'recusada', 'Este animal foi adotado por outra família. Obrigado pelo carinho.', a_admin, pg_temp.ago(3.1), pg_temp.ago(4.2), pg_temp.ago(3.1));
  perform pg_temp.hist(biscoito, 'disponivel', 'adotado', 'Pedido de adoção aprovado.', a_admin, pg_temp.ago(3));

  -- Fumaça: cadastrado já resgatado; pedido do Carlos aguardando -----------------
  fumaca := pg_temp.animal('Fumaça', 'gato', 'medio', 'macho', 24, 'timido',
    'Gato cinza de olhos verdes. Chega desconfiado, mas depois de uns dias não sai do colo.',
    'Castrado. Testado negativo para FIV/FeLV.', 'disponivel', '1494256997604-768d1f608cac', -28.8733, -52.1792, a_rafa, pg_temp.ago(9.5));
  perform pg_temp.hist(fumaca, null, 'resgatado', 'Cadastro inicial', a_rafa, pg_temp.ago(9.5));
  perform pg_temp.hist(fumaca, 'resgatado', 'em_tratamento', 'Desidratado; no soro por dois dias.', a_rafa, pg_temp.ago(9.4));
  perform pg_temp.hist(fumaca, 'em_tratamento', 'disponivel', 'Recuperado e castrado.', a_rafa, pg_temp.ago(2.3));
  insert into public.adocoes (animal_id, requester_id, housing, has_yard, other_animals, has_children, experience, reason,
                              status, created_at, updated_at)
  values (fumaca, m_carlos, 'apartamento', false, null, false, 'Tive um gato na faculdade.',
          'Moro sozinho e passo bastante tempo em casa; um gato calmo combina comigo.',
          'enviada', pg_temp.ago(1.1), pg_temp.ago(1.1));

  -- Duque: disponível; pedido da Ana em análise ---------------------------------
  duque := pg_temp.animal('Duque', 'cachorro', 'grande', 'macho', 60, 'docil',
    'Senhor tranquilo de cinco anos, ótimo com crianças. Gosta de deitar no sol e de carinho na barriga.',
    'Vacinado e castrado. Leve displasia; caminhadas curtas.', 'disponivel', '1450778869180-41d0601e046e', -28.8708, -52.1760, a_bia, pg_temp.ago(6.5));
  perform pg_temp.hist(duque, null, 'resgatado', 'Cadastro inicial', a_bia, pg_temp.ago(6.5));
  perform pg_temp.hist(duque, 'resgatado', 'disponivel', 'Pronto para adoção.', a_bia, pg_temp.ago(3.2));
  insert into public.adocoes (animal_id, requester_id, housing, has_yard, other_animals, has_children, experience, reason,
                              status, review_note, reviewed_by, reviewed_at, created_at, updated_at)
  values (duque, m_ana, 'casa', true, null, false, 'Já cuidei de cachorros grandes.',
          'Não consegui adotar o Biscoito, mas me encantei pelo jeito calmo do Duque. Tenho pátio cercado.',
          'em_analise', 'Vamos ligar para combinar uma visita.', a_admin, pg_temp.ago(0.3), pg_temp.ago(2), pg_temp.ago(0.3));

  -- Amora: resgatada, em tratamento, com vaquinha da cirurgia --------------------
  amora := pg_temp.animal('Amora', 'gato', 'pequeno', 'femea', 12, 'timido',
    'Gatinha preta e branca encontrada embaixo de um carro. Muito doce, apesar do susto.',
    'Fratura na pata traseira esquerda. Cirurgia ortopédica agendada.', 'em_tratamento', '1574158622682-e40e69881006', -28.8790, -52.1731, m_carlos, pg_temp.ago(7.3));
  perform pg_temp.hist(amora, null, 'denunciado', 'Cadastro inicial', m_carlos, pg_temp.ago(7.3));
  perform pg_temp.aciona(amora, a_rafa, a_admin, 'Gata mancando muito, levar caixa de transporte.', pg_temp.ago(7.2));
  perform pg_temp.hist(amora, 'denunciado', 'resgatado', 'Recolhida embaixo de um carro na rua Coronel Gervásio.', a_rafa, pg_temp.ago(6.8));
  perform pg_temp.hist(amora, 'resgatado', 'em_tratamento', 'Fratura na pata traseira. Cirurgia ortopédica indicada.', a_rafa, pg_temp.ago(6.7));

  -- Bolinha: resgatado anteontem ------------------------------------------------
  bolinha := pg_temp.animal('Bolinha', 'cachorro', 'pequeno', 'macho', 36, 'docil',
    'Pequeno, peludo e muito sociável. Apareceu na praça e seguia todo mundo.',
    'Aguardando consulta.', 'resgatado', '1583511655857-d19b40a7a54e', -28.8741, -52.1757, m_lucia, pg_temp.ago(5.4));
  perform pg_temp.hist(bolinha, null, 'denunciado', 'Cadastro inicial', m_lucia, pg_temp.ago(5.4));
  perform pg_temp.aciona(bolinha, a_admin, a_admin, null, pg_temp.ago(5.3));
  perform pg_temp.hist(bolinha, 'denunciado', 'resgatado', 'Resgatado na praça; muito dócil.', a_admin, pg_temp.ago(4.6));

  -- Casos abertos (denunciados) -------------------------------------------------
  rodov := pg_temp.animal('Cão da rodoviária', 'cachorro', 'grande', 'macho', null, 'bravo',
    'Cão grande e magro que fica perto da rodoviária. Rosna para quem se aproxima, mas parece estar com fome.',
    null, 'denunciado', '1548199973-03cce0bbc87b', -28.8697, -52.1810, m_ana, pg_temp.ago(6.2));
  perform pg_temp.hist(rodov, null, 'denunciado', 'Cadastro inicial', m_ana, pg_temp.ago(6.2));
  perform pg_temp.aciona(rodov, a_admin, a_admin, 'Cuidado: rosna para quem se aproxima.', pg_temp.ago(6.1));
  perform pg_temp.aciona(rodov, a_bia, a_admin, 'A Bia tem experiência com cães bravos.', pg_temp.ago(5));

  caramela := pg_temp.animal('Caramela', 'cachorro', 'medio', 'femea', null, 'docil',
    'Cadela caramelo prenha, dormindo na garagem de um prédio abandonado.',
    null, 'denunciado', '1530281700549-e82e7bf110d6', -28.8781, -52.1702, m_carlos, pg_temp.ago(3.3));
  perform pg_temp.hist(caramela, null, 'denunciado', 'Cadastro inicial', m_carlos, pg_temp.ago(3.3));
  perform pg_temp.aciona(caramela, a_rafa, a_admin, 'Prenha: levar caixa grande e cobertor.', pg_temp.ago(2.4));

  ferragem := pg_temp.animal('Gato da ferragem', 'gato', 'medio', 'desconhecido', null, 'timido',
    'Gato laranja com um corte na orelha, escondido atrás da ferragem da avenida.',
    null, 'denunciado', '1495360010541-f48722b34f7d', -28.8716, -52.1726, m_joao, pg_temp.ago(1.2));
  perform pg_temp.hist(ferragem, null, 'denunciado', 'Cadastro inicial', m_joao, pg_temp.ago(1.2));

  filhotes := pg_temp.animal('Filhotes da ponte', 'cachorro', 'pequeno', 'desconhecido', 2, 'timido',
    'Quatro filhotes numa caixa de papelão embaixo da ponte do arroio. Choram muito.',
    null, 'denunciado', '1576201836106-db1758fd1c97', -28.8803, -52.1768, m_lucia, pg_temp.ago(0.15));
  perform pg_temp.hist(filhotes, null, 'denunciado', 'Cadastro inicial', m_lucia, pg_temp.ago(0.15));
  perform pg_temp.aciona(filhotes, a_bia, a_admin, 'Urgente: filhotes pequenos no frio.', pg_temp.ago(0.05));

  demo := array[tobias, pipoca, biscoito, fumaca, duque, amora, bolinha, rodov, caramela, ferragem, filhotes];

  -- Vaquinhas e arrecadação -----------------------------------------------------
  insert into public.vaquinhas (title, description, details, cover_uri, photo_uris, goal_cents, pix_key, animal_id, active, created_by, created_at, updated_at)
  values ('Cirurgia da Amora',
          'Cirurgia ortopédica para a Amora voltar a andar sem dor.',
          'A Amora foi resgatada com uma fratura na pata traseira. A clínica parceira indicou cirurgia com placa.' || chr(10) || chr(10) ||
          'O valor cobre a cirurgia (R$ 1.100), os exames pré-operatórios (R$ 200) e a medicação do pós (R$ 200).',
          img || '1574158622682-e40e69881006' || cover, '{}', 150000, '12.345.678/0001-90', amora, true, a_admin, pg_temp.ago(5), pg_temp.ago(5))
  returning id into v_amora;
  insert into public.vaquinha_entradas (vaquinha_id, amount_cents, note, created_by, created_at) values
    (v_amora, 20000, 'PIX das primeiras horas', a_admin, pg_temp.ago(4.8)),
    (v_amora, 35000, 'Divulgação no grupo do bairro', a_admin, pg_temp.ago(3.5)),
    (v_amora, 18000, 'Rifa de uma cesta de café', a_bia, pg_temp.ago(1));

  insert into public.vaquinhas (title, description, details, cover_uri, photo_uris, goal_cents, pix_key, animal_id, active, created_by, created_at, updated_at)
  values ('Manutenção do abrigo',
          'Ração, limpeza e contas do dia a dia dos animais que estão com a ONG.',
          'Campanha permanente: cobre o custo fixo do abrigo. Cada lançamento aqui aparece também na prestação de contas.',
          img || '1517423440428-a5a00ad493e8' || cover, '{}', 500000, '12.345.678/0001-90', null, true, a_admin, pg_temp.ago(110), pg_temp.ago(110))
  returning id into v_abrigo;
  insert into public.vaquinha_entradas (vaquinha_id, amount_cents, note, created_by, created_at) values
    (v_abrigo, 40000, 'Doações do mês', a_admin, pg_temp.ago(100)),
    (v_abrigo, 52000, 'Feira de adoção', a_admin, pg_temp.ago(72)),
    (v_abrigo, 61000, 'Bazar de inverno', a_admin, pg_temp.ago(41)),
    (v_abrigo, 38000, 'PIX recebidos', a_bia, pg_temp.ago(12)),
    (v_abrigo, 15500, 'Contribuição mensal dos padrinhos', a_admin, pg_temp.ago(2));

  select id into v_castra from public.vaquinhas where title = 'Mutirão de castração' limit 1;

  -- Gastos ----------------------------------------------------------------------
  insert into public.gastos (amount_cents, description, category, vaquinha_id, spent_on, created_by, created_at) values
    (26000, 'Ração (5 sacos de 15 kg)',                  'racao',       v_abrigo, pg_temp.ago(95)::date, a_admin, pg_temp.ago(95)),
    (22000, 'Consultas de rotina',                       'veterinario', null,     pg_temp.ago(80)::date, a_admin, pg_temp.ago(80)),
    (45000, 'Castração de 3 cadelas',                    'castracao',   v_castra, pg_temp.ago(66)::date, a_admin, pg_temp.ago(66)),
    (28000, 'Ração (5 sacos de 15 kg)',                  'racao',       v_abrigo, pg_temp.ago(50)::date, a_admin, pg_temp.ago(50)),
    (35000, 'Exames e vacinas dos resgatados',           'veterinario', null,     pg_temp.ago(38)::date, a_admin, pg_temp.ago(38)),
    ( 9800, 'Antibióticos e curativos',                  'medicamento', null,     pg_temp.ago(20)::date, a_bia,   pg_temp.ago(20)),
    (32000, 'Ração (6 sacos de 15 kg)',                  'racao',       v_abrigo, pg_temp.ago(9)::date,  a_admin, pg_temp.ago(9)),
    ( 8750, 'Vermífugo e antipulgas dos resgatados da semana', 'medicamento', null, pg_temp.ago(6)::date, a_rafa, pg_temp.ago(6)),
    (45000, 'Cirurgia ortopédica da Amora (sinal)',      'veterinario', v_amora,  pg_temp.ago(4)::date,  a_admin, pg_temp.ago(4)),
    (30000, 'Castração de 2 gatas',                      'castracao',   v_castra, pg_temp.ago(3)::date,  a_bia,   pg_temp.ago(3)),
    (12000, 'Duas caixas de transporte',                 'estrutura',   null,     pg_temp.ago(2)::date,  a_admin, pg_temp.ago(2));

  -- Mural ------------------------------------------------------------------------
  insert into public.noticias (title, body, cover_uri, photo_uris, animal_id, vaquinha_id, pinned, created_by, created_at, updated_at) values
    ('Pipoca ganhou uma família',
     'A Pipoca chegou assustada, cheia de pulgas, depois da denúncia de um morador. Três dias de tratamento depois, foi para a casa da Lúcia, onde já dorme na cama das crianças.',
     img || '1518791841217-8f162f1e1131' || cover, '{}', pipoca, null, false, a_admin, pg_temp.ago(5.9), pg_temp.ago(5.9)),
    ('Amora precisa de cirurgia',
     'A Amora foi resgatada com a pata traseira fraturada e precisa de uma cirurgia ortopédica. Qualquer valor ajuda: a chave PIX está na vaquinha.',
     img || '1574158622682-e40e69881006' || cover, '{}', null, v_amora, true, a_admin, pg_temp.ago(4.9), pg_temp.ago(4.9)),
    ('Biscoito foi adotado!',
     'Resgatado amarrado num poste, o Biscoito agora tem quintal e companhia para as caminhadas. Obrigado, João!',
     img || '1537151608828-ea2b11777ee8' || cover, '{}', biscoito, null, false, a_bia, pg_temp.ago(2.9), pg_temp.ago(2.9)),
    ('Tobias está de volta e procura um lar',
     'O Tobias voltou para a ONG depois que a família precisou se mudar para um apartamento. Ele está bem e procura uma casa com pátio e gente que goste de passear.',
     img || '1588943211346-0908a1fb0b01' || cover, '{}', tobias, null, false, a_bia, pg_temp.ago(0.7), pg_temp.ago(0.7));

  -- Avisos (mesmas regras da 0010 e 0012), lidos se tiverem mais de 2 dias -----------
  -- Denúncia nova → admins, menos quem denunciou.
  insert into public.avisos (user_id, kind, title, body, animal_id, created_at)
  select p.id, 'denuncia_nova', 'Nova denúncia', a.name || ' precisa de ajuda.', a.id, h.changed_at
  from public.animal_status_history h
  join public.animals a on a.id = h.animal_id
  join public.profiles p on p.role = 'admin' and p.deleted_at is null and p.id is distinct from a.created_by
  where h.animal_id = any (demo) and h.from_status is null and h.to_status = 'denunciado';

  -- Mudança de situação → quem denunciou, se não foi quem mudou.
  insert into public.avisos (user_id, kind, title, body, animal_id, created_at)
  select a.created_by, 'status_animal', 'Novidade sobre ' || a.name,
         'Agora: ' || public.animal_status_label(h.to_status) || '.', a.id, h.changed_at
  from public.animal_status_history h
  join public.animals a on a.id = h.animal_id
  where h.animal_id = any (demo) and h.from_status is not null
    and a.created_by is not null and a.created_by is distinct from h.changed_by;

  -- Pedido de adoção novo → admins.
  insert into public.avisos (user_id, kind, title, body, animal_id, adocao_id, created_at)
  select p.id, 'adocao_nova', 'Novo pedido de adoção',
         r.name || ' quer adotar ' || a.name || '.', a.id, ad.id, ad.created_at
  from public.adocoes ad
  join public.animals a on a.id = ad.animal_id
  join public.profiles r on r.id = ad.requester_id
  join public.profiles p on p.role = 'admin' and p.deleted_at is null and p.id <> ad.requester_id
  where ad.animal_id = any (demo);

  -- Pedido avaliado → quem pediu (a decisão mais recente).
  insert into public.avisos (user_id, kind, title, body, animal_id, adocao_id, created_at)
  select ad.requester_id, 'adocao_status', 'Pedido de adoção: ' || public.adocao_status_label(ad.status),
         'Seu pedido para adotar ' || a.name || ' foi atualizado.' || coalesce(' ' || ad.review_note, ''),
         a.id, ad.id, ad.reviewed_at
  from public.adocoes ad
  join public.animals a on a.id = ad.animal_id
  where ad.animal_id = any (demo) and ad.status <> 'enviada';

  -- Acionamento → quem foi acionado, se não acionou a si mesmo.
  insert into public.avisos (user_id, kind, title, body, animal_id, created_at)
  select ac.admin_id, 'caso_acionado', 'Você foi acionado',
         a.name || ' precisa de atendimento.' || coalesce(' ' || ac.note, ''), a.id, ac.created_at
  from public.acionamentos ac
  join public.animals a on a.id = ac.animal_id
  where ac.animal_id = any (demo) and ac.admin_id is distinct from ac.created_by;

  update public.avisos
  set read_at = created_at + interval '3 hours'
  where animal_id = any (demo) and created_at < now() - interval '2 days';

  raise notice 'Admin principal: %. Morador principal: %.',
    (select email from public.profiles where id = a_admin), (select email from public.profiles where id = m_carlos);
  raise notice 'Simulação aplicada: 6 contas, 11 animais, 6 pedidos de adoção, 8 acionamentos, 2 vaquinhas, 11 gastos, 4 notícias.';
end $$;

alter table public.animals enable trigger user;
alter table public.animal_status_history enable trigger user;
alter table public.adocoes enable trigger user;
alter table public.acionamentos enable trigger user;
alter table public.contatos_pos_adocao enable trigger user;

commit;
