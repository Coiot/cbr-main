-- Private working storage for the loopback Exchange server. Never client writable.
create table public.exchange_lab_state (
  scope text primary key check (length(scope) between 1 and 250),
  reader_id uuid references auth.users(id) on delete cascade,
  version integer not null default 1 check (version > 0),
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  updated_at timestamptz not null default now()
);
create index exchange_lab_state_reader on public.exchange_lab_state (reader_id);
alter table public.exchange_lab_state enable row level security;
revoke all on public.exchange_lab_state from public, anon, authenticated, service_role;
grant select, insert, update on public.exchange_lab_state to service_role;
comment on table public.exchange_lab_state is 'Private server-managed reader saves and shared season ledgers. No browser policies.';
