create or replace function public.register_paid_event_guest(_event_id uuid, _name text, _position text, _responsible uuid)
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
  values(ev.id,ev.group_id,guest,'payment_pending',null,auth.uid());
  insert into public.finance_charges(venue_id,group_id,player_id,kind,event_id,description,amount_cents,due_date,created_by,idempotency_key)
  values(ev.venue_id,ev.group_id,guest,'daily',ev.id,left('Diária · '||ev.title,200),cfg.daily_fee_cents,(ev.starts_at at time zone 'America/Sao_Paulo')::date,auth.uid(),'guest:'||guest) returning id into charge;
  insert into public.event_guest_pix_links(charge_id) values(charge);
end $$;
create or replace function public.guest_pix_details(_token uuid)
returns table(amount bigint, pix_key text, key_type text, receiver text, instructions text)
language sql stable security definer set search_path = public, pg_temp as $$
  select public._fin_charge_outstanding(c.id), s.pix_key, s.pix_key_type, s.pix_receiver_name, s.payment_instructions
  from public.event_guest_pix_links l join public.finance_charges c on c.id=l.charge_id
  join public.finance_settings s on s.venue_id=c.venue_id join public.events e on e.id=c.event_id
  join public.attendances a on a.event_id=e.id and a.player_id=c.player_id
  where l.token=_token and c.status='open' and e.status<>'cancelled' and a.status='payment_pending' and public._fin_charge_outstanding(c.id)>0
$$;

create or replace function public.admin_add_event_guest(_event_id uuid,_name text,_position text,_responsible_player_id uuid)
returns text language plpgsql security definer set search_path=public,pg_temp as $$
begin
 perform public.register_paid_event_guest(_event_id,_name,_position,_responsible_player_id);
 return 'payment_pending';
end $$;

create function public.cancel_pending_guest(_charge uuid) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare c public.finance_charges;
begin
 select c1.* into strict c from public.finance_charges c1 join public.event_guest_pix_links l on l.charge_id=c1.id where c1.id=_charge for update of c1;
 if auth.uid() is null or not public.is_group_admin(c.group_id) then raise exception 'Somente o administrador pode cancelar'; end if;
 if c.status='cancelled' then return; end if;
 if public._fin_charge_outstanding(c.id)=0 then
  perform public.rsvp_cancel(c.event_id,c.player_id);
  return;
 end if;
 if public._fin_charge_outstanding(c.id)<>c.amount_cents then raise exception 'Confira o pagamento registrado antes de cancelar'; end if;
 perform public.finance_cancel_charge(c.id,'Inscrição do avulso cancelada');
 update public.attendances set status='cancelled',confirmed_at=null,cancelled_at=now(),updated_by=auth.uid()
 where event_id=c.event_id and player_id=c.player_id and status='payment_pending';
end $$;
revoke all on function public.cancel_pending_guest(uuid) from public,anon;
grant execute on function public.cancel_pending_guest(uuid) to authenticated;

create function public.confirm_settled_guest() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare c public.finance_charges;
begin
 if new.entry_type='payment' and exists(select 1 from public.event_guest_pix_links where charge_id=new.charge_id) then
  select * into strict c from public.finance_charges where id=new.charge_id;
  if public._fin_charge_outstanding(c.id)=0 and exists(select 1 from public.attendances where event_id=c.event_id and player_id=c.player_id and status='payment_pending') then
   perform public.rsvp_confirm(c.event_id,c.player_id);
  end if;
 end if;
 return new;
end $$;
revoke all on function public.confirm_settled_guest() from public,anon,authenticated;
create trigger confirm_settled_guest after insert on public.finance_ledger for each row execute function public.confirm_settled_guest();

create function public.check_guest_attendance_payment() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if new.status in ('confirmed','offered','waitlist') and exists(
 select 1 from public.finance_charges c join public.event_guest_pix_links l on l.charge_id=c.id
 where c.event_id=new.event_id and c.player_id=new.player_id and (c.status='cancelled' or public._fin_charge_outstanding(c.id)>0)
 ) then raise exception 'Confirme o pagamento do avulso antes da presença'; end if;
 return new;
end $$;
revoke all on function public.check_guest_attendance_payment() from public,anon,authenticated;
create trigger check_guest_attendance_payment before insert or update of status on public.attendances for each row execute function public.check_guest_attendance_payment();

update public.attendances a set status='payment_pending',confirmed_at=null
from public.finance_charges c join public.event_guest_pix_links l on l.charge_id=c.id join public.events e on e.id=c.event_id
where a.event_id=c.event_id and a.player_id=c.player_id and a.status='confirmed' and c.status='open' and public._fin_charge_outstanding(c.id)>0 and e.status='scheduled' and e.starts_at>now();