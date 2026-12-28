-- What the family saves on the site. One row per note, approval, answer or photo.
create sequence if not exists entries_rev;
create table if not exists entries (
  kind text not null check (kind in ('note', 'approval', 'answer', 'photo')),
  id   text not null,
  body jsonb,                                  -- null once deleted, so other devices hear about it
  by_email text not null,
  at   timestamptz not null default now(),
  rev  bigint not null default nextval('entries_rev'),
  primary key (kind, id)
);
create index if not exists entries_rev_idx on entries (rev);
-- Every save ever made, so nothing is lost when an answer is changed or deleted.
create table if not exists history (
  n    bigint generated always as identity primary key,
  kind text not null, id text not null, body jsonb,
  by_email text not null, at timestamptz not null default now()
);
