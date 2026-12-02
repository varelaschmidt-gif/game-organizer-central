-- Provider credentials are stored in Edge Function secrets, scoped by venue.
create table public.mp_venues (
 venue_id uuid primary key references public.venues(id),
 enabled boolean not null default false,
 collector text not null,
 configured_by uuid not null
);
create table public.mp_attempts (
 id uuid primary key default gen_random_uuid(),
 charge_id uuid not null references public.finance_charges(id),
 amount bigint not null check(amount>0),
 checkout_total bigint generated always as (amount + (amount + 50) / 100) stored,
 collector text not null,
 live boolean not null,
 expires_at timestamptz not null default now()+interval '30 minutes',
 checkout_url text,
 unique(charge_id, id)
);
create index mp_attempts_charge on public.mp_attempts(charge_id,expires_at);
create table public.mp_receipts (
 payment text primary key,
 attempt uuid not null references public.mp_attempts(id),
 status text not null,
 review boolean not null default false,
 ledger_id uuid references public.finance_ledger(id)
);
alter table public.mp_venues enable row level security;
alter table public.mp_attempts enable row level security;
alter table public.mp_receipts enable row level security;
revoke all on public.mp_venues,public.mp_attempts,public.mp_receipts from public,anon,authenticated;
grant all on public.mp_venues,public.mp_attempts,public.mp_receipts to service_role;

-- Resolve the charge using the same access rules as the two payment pages.
create function public.mp_checkout_context(_charge uuid,_guest uuid)
returns table(charge_id uuid,venue_id uuid) language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 return query select c.id,c.venue_id from public.finance_charges c
 join public.mp_venues m on m.venue_id=c.venue_id and m.enabled
 where c.status='open' and public._fin_charge_outstanding(c.id)>0 and (
 (_guest is null and c.id=_charge and auth.uid() is not null and
 (public.can_manage_finance(c.group_id) or exists(select 1 from public.players p where p.id=c.player_id and p.user_id=auth.uid())))
 or (_charge is null and exists(select 1 from public.event_guest_pix_links l where l.charge_id=c.id and l.token=_guest)
 and exists(select 1 from public.guest_pix_details(_guest))));
end $$;
revoke all on function public.mp_checkout_context(uuid,uuid) from public;
grant execute on function public.mp_checkout_context(uuid,uuid) to anon,authenticated;

create function public.mp_prepare(_charge uuid,_live boolean) returns public.mp_attempts
language plpgsql security invoker set search_path=public,pg_temp as $$
declare c public.finance_charges; m public.mp_venues; a public.mp_attempts; balance bigint;
begin
 select * into strict c from public.finance_charges where id=_charge for update;
 select * into strict m from public.mp_venues where venue_id=c.venue_id and enabled;
 balance:=public._fin_charge_outstanding(c.id);
 if c.status<>'open' or balance<=0 then raise exception 'Cobrança encerrada'; end if;
 select * into a from public.mp_attempts where charge_id=c.id and amount=balance and collector=m.collector and live=_live and expires_at>now()+interval '1 minute' order by expires_at desc limit 1;
 if not found then insert into public.mp_attempts(charge_id,amount,collector,live) values(c.id,balance,m.collector,_live) returning * into a; end if;
 return a;
end $$;

-- The existing manual settlement also locks finance_charges before writing.
create function public.mp_reconcile(_attempt uuid,_payment text,_collector text,_amount bigint,_currency text,_live boolean,_status text,_approved timestamptz,_refunded boolean)
returns void language plpgsql security invoker set search_path=public,pg_temp as $$
declare a public.mp_attempts; c public.finance_charges; r public.mp_receipts; actor uuid; lid uuid;
begin
 select * into strict a from public.mp_attempts where id=_attempt;
 select * into strict c from public.finance_charges where id=a.charge_id for update;
 if a.collector<>_collector or a.live<>_live then raise exception 'Conta ou ambiente incompatível'; end if;
 select * into r from public.mp_receipts where payment=_payment for update;
 if found and r.attempt<>a.id then raise exception 'Referência incompatível'; end if;
 if _status not in ('approved','refunded','charged_back') and not _refunded then return; end if;
 if r.ledger_id is not null and _status='approved' and not _refunded then return; end if;
 insert into public.mp_receipts(payment,attempt,status,review) values(_payment,a.id,_status,true)
 on conflict(payment) do update set status=excluded.status,review=true;
 if _status<>'approved' or _refunded or _currency<>'BRL' or _approved is null or _amount is distinct from a.checkout_total or c.status<>'open' or public._fin_charge_outstanding(c.id)<>a.amount then return; end if;
 if r.payment is not null then return; end if;
 select configured_by into strict actor from public.mp_venues where venue_id=c.venue_id;
 insert into public.finance_ledger(venue_id,group_id,entry_type,amount_cents,occurred_on,charge_id,player_id,method,notes,created_by,idempotency_key,category)
 values(c.venue_id,c.group_id,'payment',a.amount,(_approved at time zone 'America/Sao_Paulo')::date,c.id,c.player_id,'outro','Mercado Pago · '||_payment,actor,'mp:'||_payment,c.kind) returning id into lid;
 update public.mp_receipts set ledger_id=lid,review=false where payment=_payment;
end $$;
revoke all on function public.mp_prepare(uuid,boolean),public.mp_reconcile(uuid,text,text,bigint,text,boolean,text,timestamptz,boolean) from public,anon,authenticated;
grant execute on function public.mp_prepare(uuid,boolean),public.mp_reconcile(uuid,text,text,bigint,text,boolean,text,timestamptz,boolean) to service_role;

-- Only a service-role reconciliation may settle a guest automatically.
create or replace function public.guard_guest_payment() returns trigger language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 if new.entry_type='payment' and exists(select 1 from public.event_guest_pix_links where charge_id=new.charge_id)
 and not (current_user='service_role' and new.idempotency_key='mp:'||substring(new.notes from '^Mercado Pago · ([0-9]+)$') and new.notes ~ '^Mercado Pago · [0-9]+$')
 and (auth.uid() is null or not public.is_group_admin(new.group_id)) then raise exception 'Somente o administrador pode confirmar o pagamento do avulso'; end if;
 return new;
end $$;
grant select on public.event_guest_pix_links to service_role;
create function public.mp_admin_status(_venue uuid) returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if not exists(select 1 from public.venues v where v.id=_venue and public.is_group_admin(v.group_id)) then raise exception 'Acesso restrito ao administrador'; end if;
 return jsonb_build_object('enabled',exists(select 1 from public.mp_venues where venue_id=_venue and enabled),'review',coalesce((select jsonb_agg(jsonb_build_object('payment',r.payment,'description',c.description,'status',r.status)) from public.mp_receipts r join public.mp_attempts a on a.id=r.attempt join public.finance_charges c on c.id=a.charge_id where c.venue_id=_venue and r.review),'[]'::jsonb));
end $$;
revoke all on function public.mp_admin_status(uuid) from public,anon;
grant execute on function public.mp_admin_status(uuid) to authenticated;
