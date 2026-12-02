CREATE OR REPLACE FUNCTION public.validate_event_guest()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if not new.is_event_guest then
    if new.guest_event_id is not null or new.guest_responsible_player_id is not null then
      raise exception 'Dados de convidado só podem existir para avulsos vinculados a um evento';
    end if;
    return new;
  end if;

  if auth.uid() is null or (not public.is_group_admin(new.group_id) and not exists (
    select 1 from public.players r where r.id = new.guest_responsible_player_id
      and r.user_id = auth.uid() and r.venue_id = new.venue_id and r.group_id = new.group_id
      and r.status = 'active' and not r.is_event_guest
  )) then
    raise exception 'Somente o administrador pode cadastrar avulsos para um evento';
  end if;
  if new.user_id is not null or new.participation_type <> 'avulso'
     or new.guest_event_id is null or new.guest_responsible_player_id is null then
    raise exception 'Cadastro de avulso incompleto';
  end if;
  if not exists (
    select 1 from public.events e
    where e.id = new.guest_event_id and e.group_id = new.group_id and e.venue_id = new.venue_id
  ) then
    raise exception 'Evento não pertence à quadra do avulso';
  end if;
  if not exists (
    select 1 from public.players responsible
    where responsible.id = new.guest_responsible_player_id
      and responsible.group_id = new.group_id and responsible.venue_id = new.venue_id
      and responsible.status = 'active' and not responsible.is_event_guest
  ) then
    raise exception 'Responsável não pertence a esta quadra ou não está ativo';
  end if;
  return new;
end;
$function$
;
create table public.event_guest_pix_links (
  charge_id uuid primary key references public.finance_charges(id) on delete cascade,
  token uuid not null unique default gen_random_uuid()
);
alter table public.event_guest_pix_links enable row level security;
revoke all on public.event_guest_pix_links from public, anon, authenticated;

create function public.register_paid_event_guest(_event_id uuid, _name text, _position text, _responsible uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare ev public.events; guest uuid; charge uuid; cfg public.finance_settings;
begin
  ev := public._lock_event(_event_id);
  if auth.uid() is null or not exists (
    select 1 from public.players where id = _responsible and group_id = ev.group_id and venue_id = ev.venue_id
      and status = 'active' and not is_event_guest and (user_id = auth.uid() or public.is_group_admin(ev.group_id))
  ) then raise exception 'Escolha um responsável ativo desta quadra'; end if;
  if ev.status <> 'scheduled' or ev.starts_at <= now() or
    (now() > ev.confirm_deadline and not public.is_group_admin(ev.group_id))
    then raise exception 'Inscrição encerrada'; end if;
  if coalesce(length(trim(_name)),0) not between 2 and 120 or _position is null or _position not in ('Goleiro','Zagueiro','Lateral','Volante','Meia','Ponta','Atacante')
    then raise exception 'Informe nome e posição válidos'; end if;
  select * into cfg from public.finance_settings where venue_id = ev.venue_id;
  if coalesce(cfg.daily_fee_cents,0) <= 0 or nullif(trim(cfg.pix_key),'') is null
    then raise exception 'Cadastre a diária e a chave Pix no Financeiro da quadra'; end if;
  if exists(select 1 from public.players where guest_event_id=ev.id and lower(trim(name))=lower(trim(_name)))
    then raise exception 'Avulso já incluído neste evento'; end if;
  perform public._expire_offers(ev.id);
  if (select count(*) from public.attendances where event_id=ev.id and status in ('confirmed','offered')) >= ev.max_participants
    or exists(select 1 from public.attendances where event_id=ev.id and status='waitlist')
    then raise exception 'Não há vaga disponível para o avulso'; end if;
  insert into public.players(group_id,venue_id,name,position,status,is_monthly,participation_type,joined_at,is_event_guest,guest_event_id,guest_responsible_player_id)
  values(ev.group_id,ev.venue_id,trim(_name),_position,'active',false,'avulso',public._fin_today(),true,ev.id,_responsible) returning id into guest;
  insert into public.attendances(event_id,group_id,player_id,status,confirmed_at,updated_by)
  values(ev.id,ev.group_id,guest,'confirmed',now(),auth.uid());
  insert into public.finance_charges(venue_id,group_id,player_id,kind,event_id,description,amount_cents,due_date,created_by,idempotency_key)
  values(ev.venue_id,ev.group_id,guest,'daily',ev.id,left('Diária · '||ev.title,200),cfg.daily_fee_cents,(ev.starts_at at time zone 'America/Sao_Paulo')::date,auth.uid(),'guest:'||guest) returning id into charge;
  insert into public.event_guest_pix_links(charge_id) values(charge);
end $$;
revoke all on function public.register_paid_event_guest(uuid,text,text,uuid) from public,anon;
grant execute on function public.register_paid_event_guest(uuid,text,text,uuid) to authenticated;

create function public.event_guest_charges(_event_id uuid)
returns table(player_id uuid, amount bigint, token uuid, charge_id uuid, cancelled boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select c.player_id, public._fin_charge_outstanding(c.id),
    case when public.is_group_admin(c.group_id) or r.user_id=auth.uid() then l.token end,
    case when public.is_group_admin(c.group_id) then c.id end, c.status='cancelled'
  from public.event_guest_pix_links l join public.finance_charges c on c.id=l.charge_id
  join public.players p on p.id=c.player_id join public.players r on r.id=p.guest_responsible_player_id
  where c.event_id=_event_id and (public.is_group_admin(c.group_id) or public.is_court_member(c.venue_id))
$$;
revoke all on function public.event_guest_charges(uuid) from public,anon;
grant execute on function public.event_guest_charges(uuid) to authenticated;

create function public.guest_pix_details(_token uuid)
returns table(amount bigint, pix_key text, key_type text, receiver text, instructions text)
language sql stable security definer set search_path = public, pg_temp as $$
  select public._fin_charge_outstanding(c.id), s.pix_key, s.pix_key_type, s.pix_receiver_name, s.payment_instructions
  from public.event_guest_pix_links l join public.finance_charges c on c.id=l.charge_id
  join public.finance_settings s on s.venue_id=c.venue_id join public.events e on e.id=c.event_id
  join public.attendances a on a.event_id=e.id and a.player_id=c.player_id
  where l.token=_token and c.status='open' and e.status<>'cancelled' and a.status='confirmed' and public._fin_charge_outstanding(c.id)>0
$$;
revoke all on function public.guest_pix_details(uuid) from public;
grant execute on function public.guest_pix_details(uuid) to anon,authenticated;

create function public.guard_guest_payment() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.entry_type='payment' and exists(select 1 from public.event_guest_pix_links where charge_id=new.charge_id)
    and (auth.uid() is null or not public.is_group_admin(new.group_id)) then
    raise exception 'Somente o administrador pode confirmar o pagamento do avulso';
  end if;
  return new;
end $$;
revoke all on function public.guard_guest_payment() from public,anon,authenticated;
create trigger guard_guest_payment before insert on public.finance_ledger for each row execute function public.guard_guest_payment();
