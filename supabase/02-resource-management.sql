begin;

-- Material management only. Existing projects, expenses, labourers,
-- labour_attendance, and labour_wage_totals are left untouched.

create table if not exists public.materials (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid()
    references auth.users(id) on delete restrict,
  project_id uuid not null
    references public.projects(id) on delete restrict,
  name text not null
    check (char_length(trim(name)) > 0),
  unit text not null
    check (char_length(trim(unit)) > 0),
  quantity numeric(14,3) not null default 0
    check (quantity >= 0),
  low_stock_threshold numeric(14,3) not null default 0
    check (low_stock_threshold >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.material_transactions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid()
    references auth.users(id) on delete restrict,
  project_id uuid not null
    references public.projects(id) on delete restrict,
  material_id uuid not null
    references public.materials(id) on delete restrict,
  transaction_type text not null
    check (transaction_type in ('Purchase', 'Consumption')),
  quantity numeric(14,3) not null
    check (quantity > 0),
  unit_cost numeric(14,2) not null default 0
    check (unit_cost >= 0),
  notes text not null default '',
  transaction_date date not null default current_date,
  created_at timestamptz not null default now()
);

-- Indexes support project filters, owner-scoped inventory, and transaction history.
create index if not exists materials_project_id_idx
  on public.materials(project_id);
create index if not exists materials_owner_project_idx
  on public.materials(owner_id, project_id);
create index if not exists material_transactions_project_id_idx
  on public.material_transactions(project_id);
create index if not exists material_transactions_material_id_idx
  on public.material_transactions(material_id);
create index if not exists material_transactions_owner_date_idx
  on public.material_transactions(owner_id, transaction_date desc);

-- Stock is changed only when a transaction is inserted. The row lock and
-- conditional update prevent concurrent consumption from creating negative stock.
create or replace function public.buildtrack_apply_material_transaction_v1()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  current_stock numeric(14,3);
begin
  if auth.uid() is null or new.owner_id <> auth.uid() then
    raise exception 'Transaction owner does not match the authenticated user';
  end if;

  select m.quantity
    into current_stock
    from public.materials as m
    where m.id = new.material_id
      and m.project_id = new.project_id
      and m.owner_id = auth.uid()
    for update;

  if not found then
    raise exception 'Material was not found in this owner project';
  end if;

  if new.transaction_type = 'Purchase' then
    update public.materials
      set quantity = quantity + new.quantity
      where id = new.material_id and owner_id = auth.uid();
  else
    update public.materials
      set quantity = quantity - new.quantity
      where id = new.material_id
        and owner_id = auth.uid()
        and quantity >= new.quantity;
    if not found then
      raise exception 'Insufficient material stock';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.buildtrack_apply_material_transaction_v1()
  from public, anon, authenticated;

drop trigger if exists buildtrack_material_tx_stock_update
  on public.material_transactions;
create trigger buildtrack_material_tx_stock_update
before insert on public.material_transactions
for each row execute function public.buildtrack_apply_material_transaction_v1();

alter table public.materials enable row level security;
alter table public.material_transactions enable row level security;

revoke all on public.materials, public.material_transactions
  from public, anon, authenticated;

grant select, delete on public.materials to authenticated;
grant insert (project_id, name, unit, low_stock_threshold)
  on public.materials to authenticated;
grant update (name, unit, low_stock_threshold)
  on public.materials to authenticated;

grant select on public.material_transactions to authenticated;
grant insert (project_id, material_id, transaction_type, quantity,
              unit_cost, notes, transaction_date)
  on public.material_transactions to authenticated;

-- RLS policies are created only when their named policy is absent, so rerunning
-- this migration does not drop or replace existing policies.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'materials'
      and policyname = 'materials_owner_select'
  ) then
    execute $policy$create policy materials_owner_select on public.materials
      for select to authenticated
      using (owner_id = (select auth.uid()))$policy$;
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'materials'
      and policyname = 'materials_owner_insert'
  ) then
    execute $policy$create policy materials_owner_insert on public.materials
      for insert to authenticated
      with check (
        owner_id = (select auth.uid())
        and exists (
          select 1 from public.projects as p
          where p.id = materials.project_id and p.owner_id = (select auth.uid())
        )
      )$policy$;
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'materials'
      and policyname = 'materials_owner_update'
  ) then
    execute $policy$create policy materials_owner_update on public.materials
      for update to authenticated
      using (
        owner_id = (select auth.uid())
        and exists (
          select 1 from public.projects as p
          where p.id = materials.project_id and p.owner_id = (select auth.uid())
        )
      )
      with check (
        owner_id = (select auth.uid())
        and exists (
          select 1 from public.projects as p
          where p.id = materials.project_id and p.owner_id = (select auth.uid())
        )
      )$policy$;
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'materials'
      and policyname = 'materials_owner_delete'
  ) then
    execute $policy$create policy materials_owner_delete on public.materials
      for delete to authenticated
      using (owner_id = (select auth.uid()))$policy$;
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'material_transactions'
      and policyname = 'material_transactions_owner_select'
  ) then
    execute $policy$create policy material_transactions_owner_select
      on public.material_transactions
      for select to authenticated
      using (owner_id = (select auth.uid()))$policy$;
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'material_transactions'
      and policyname = 'material_transactions_owner_insert'
  ) then
    execute $policy$create policy material_transactions_owner_insert
      on public.material_transactions
      for insert to authenticated
      with check (
        owner_id = (select auth.uid())
        and exists (
          select 1 from public.projects as p
          where p.id = material_transactions.project_id
            and p.owner_id = (select auth.uid())
        )
        and exists (
          select 1 from public.materials as m
          where m.id = material_transactions.material_id
            and m.project_id = material_transactions.project_id
            and m.owner_id = (select auth.uid())
        )
      )$policy$;
  end if;
end;
$$;

commit;
