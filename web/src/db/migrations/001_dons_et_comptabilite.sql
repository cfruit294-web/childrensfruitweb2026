-- Dons, espace partenaire et comptabilité.
-- Les montants sont des entiers en plus petite unité de la devise (centimes ; franc pour le FCFA).

create table files (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('proof','document','signature','stamp','receipt')),
  name text not null, mime text not null, size int not null, sha256 text not null, data bytea not null,
  created_at timestamptz not null default now()
);

create table users (
  id bigint generated always as identity primary key,
  email text not null unique check (email = lower(email)),
  name text not null, password_hash text not null,
  role text not null default 'partner' check (role in ('super_admin','finance','donations','accountant','partner')),
  can_verify boolean not null default false,
  phone text not null default '', country text not null default '', city text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(), last_login_at timestamptz
);
create table sessions (
  token_hash text primary key, user_id bigint not null references users on delete cascade,
  expires_at timestamptz not null, created_at timestamptz not null default now()
);
create index on sessions (user_id);
create table rate_limits (key text primary key, hits int not null, reset_at timestamptz not null);
create table counters (key text primary key, value bigint not null);
create table settings (key text primary key, value jsonb not null);
create table currencies (code text primary key check (code ~ '^[A-Z]{3}$'), name text not null, decimals int not null default 2 check (decimals in (0,2)), active boolean not null default true);

create table donors (
  id bigint generated always as identity primary key,
  email text not null, name text not null, organization text not null default '',
  type text not null check (type in ('individual','organization','company','church','association','sponsor')),
  phone text not null default '', country text not null default '', city text not null default '', notes text not null default '',
  created_at timestamptz not null default now()
);
create unique index on donors (email) where email <> '';

-- Invitations et réinitialisations : seul le condensat du jeton est conservé.
create table invites (
  token_hash text primary key, kind text not null check (kind in ('invite','reset')),
  email text not null, name text not null default '', role text not null default 'partner', can_verify boolean not null default false,
  donor_id bigint references donors, user_id bigint references users,
  expires_at timestamptz not null, used_at timestamptz, created_by bigint references users, created_at timestamptz not null default now()
);

create table accounts (
  id bigint generated always as identity primary key,
  code text not null unique, name text not null,
  type text not null check (type in ('asset','income','expense','equity')),
  is_money boolean not null default false,
  currency text references currencies,
  system_key text unique, active boolean not null default true,
  check (not is_money or (type = 'asset' and currency is not null))
);

-- Un projet est aussi un fonds : « restricted » = argent réservé à ce projet.
create table projects (
  id bigint generated always as identity primary key,
  slug text not null unique, name text not null, description text not null default '', icon text not null default 'heart',
  restricted boolean not null default true, is_general boolean not null default false, public boolean not null default true,
  status text not null default 'active' check (status in ('active','paused','closed')),
  budget bigint not null default 0 check (budget >= 0), budget_currency text not null default 'XOF' references currencies,
  position int not null default 0
);
create unique index on projects (is_general) where is_general;

create table payment_methods (
  id bigint generated always as identity primary key,
  name text not null, description text not null default '', country text not null default '',
  currency text not null references currencies, recipient text not null default '', identifier text not null default '',
  instructions text not null default '', account_id bigint references accounts, active boolean not null default false,
  approved_by bigint references users, approved_at timestamptz,
  check (not active or approved_by is not null)
);

create table journal_entries (
  id bigint generated always as identity primary key,
  number text not null unique, entry_date date not null, description text not null,
  kind text not null check (kind in ('donation','income','expense','opening','transfer','fund_transfer','adjustment','manual','reversal')),
  currency text not null references currencies,
  source_key text not null unique,                        -- empêche d'écrire deux fois la même opération
  reversal_of bigint unique references journal_entries,
  file_id uuid references files, created_by bigint not null references users, created_at timestamptz not null default now()
);
create index on journal_entries (entry_date);
create table journal_lines (
  id bigint generated always as identity primary key,
  entry_id bigint not null references journal_entries, account_id bigint not null references accounts,
  project_id bigint references projects,
  debit bigint not null default 0 check (debit >= 0), credit bigint not null default 0 check (credit >= 0),
  check ((debit = 0) <> (credit = 0))
);
create index on journal_lines (entry_id);
create index on journal_lines (account_id);
create index on journal_lines (project_id);
create table closed_periods (month date primary key check (extract(day from month) = 1), closed_by bigint not null references users, closed_at timestamptz not null default now());

create table donations (
  id bigint generated always as identity primary key,
  ref text not null unique, request_key text not null unique,
  donor_id bigint not null references donors, user_id bigint references users,
  name text not null, email text not null, phone text not null default '', country text not null default '', city text not null default '',
  organization text not null default '', donor_type text not null,
  amount bigint not null check (amount > 0), currency text not null references currencies,
  project_id bigint not null references projects, purpose text not null default '', message text not null default '',
  frequency text not null default 'once' check (frequency in ('once','monthly','quarterly','yearly')), anonymous boolean not null default false,
  status text not null default 'pending' check (status in ('pending','info_requested','proof_submitted','proof_rejected','verified','cancelled')),
  status_note text not null default '',
  received_amount bigint check (received_amount > 0), received_currency text references currencies, received_on date,
  account_id bigint references accounts, channel text not null default '', tx_ref text not null default '',
  verified_by bigint references users, verified_at timestamptz, entry_id bigint unique references journal_entries,
  created_by bigint references users, created_at timestamptz not null default now(),
  check (status <> 'verified' or (received_amount is not null and received_currency is not null and received_on is not null and account_id is not null and verified_by is not null and verified_at is not null and entry_id is not null))
);
create index on donations (status, created_at desc);
create index on donations (user_id);
create index on donations (donor_id);
-- Une même transaction de paiement ne peut pas confirmer deux dons.
create unique index donations_tx_once on donations (account_id, lower(tx_ref)) where status = 'verified' and tx_ref <> '';

create table donation_proofs (
  id bigint generated always as identity primary key,
  donation_id bigint not null references donations, file_id uuid not null references files,
  tx_ref text not null default '', paid_on date not null, amount bigint not null check (amount > 0), currency text not null references currencies, channel text not null default '',
  status text not null default 'submitted' check (status in ('submitted','accepted','rejected')), reason text not null default '',
  reviewed_by bigint references users, reviewed_at timestamptz, created_at timestamptz not null default now()
);
create index on donation_proofs (donation_id);
create table donation_notes (
  id bigint generated always as identity primary key, donation_id bigint not null references donations,
  user_id bigint not null references users, body text not null, created_at timestamptz not null default now()
);
create index on donation_notes (donation_id);

create table receipts (
  id bigint generated always as identity primary key,
  number text not null unique, public_id uuid not null unique default gen_random_uuid(),
  donation_id bigint not null unique references donations,
  data jsonb not null, issued_by bigint not null references users, issued_at timestamptz not null default now(),
  file_id uuid references files, revoked_at timestamptz, revoked_reason text not null default ''
);

create table incomes (
  id bigint generated always as identity primary key,
  ref text not null unique, income_date date not null, description text not null, amount bigint not null check (amount > 0), currency text not null references currencies,
  account_id bigint not null references accounts, money_account_id bigint not null references accounts, project_id bigint not null references projects,
  donor_id bigint references donors, tx_ref text not null default '', notes text not null default '', file_id uuid references files,
  entry_id bigint not null unique references journal_entries, created_by bigint not null references users, created_at timestamptz not null default now()
);
create table expenses (
  id bigint generated always as identity primary key,
  ref text not null unique, request_key text not null unique, expense_date date not null, description text not null,
  amount bigint not null check (amount > 0), currency text not null references currencies,
  account_id bigint not null references accounts, project_id bigint not null references projects,
  supplier text not null default '', responsible text not null default '', notes text not null default '', file_id uuid references files,
  status text not null default 'draft' check (status in ('draft','submitted','approved','paid','rejected','cancelled')), status_note text not null default '',
  approved_by bigint references users, approved_at timestamptz,
  money_account_id bigint references accounts, paid_on date, paid_by bigint references users, entry_id bigint unique references journal_entries,
  created_by bigint not null references users, created_at timestamptz not null default now(),
  check (status <> 'paid' or (entry_id is not null and paid_on is not null and money_account_id is not null))
);
create index on expenses (status);
create table reconciliations (
  id bigint generated always as identity primary key,
  account_id bigint not null references accounts, as_of date not null, book_balance bigint not null, actual_balance bigint not null,
  explanation text not null default '', entry_id bigint references journal_entries,
  created_by bigint not null references users, created_at timestamptz not null default now()
);

create table notifications (
  id bigint generated always as identity primary key,
  user_id bigint references users, donation_id bigint references donations, for_donor boolean not null default false,
  title text not null, body text not null default '', link text not null default '',
  email_to text not null default '', file_id uuid references files,
  email_status text not null check (email_status in ('none','not_configured','pending','sending','sent','failed')),
  attempts int not null default 0, last_error text not null default '', email_at timestamptz,
  read_at timestamptz, created_at timestamptz not null default now()
);
create index on notifications (user_id, read_at);
create index on notifications (donation_id);

create table audit_logs (
  id bigint generated always as identity primary key,
  user_id bigint references users, actor text not null, action text not null,
  record_type text not null, record_id text not null, before jsonb, after jsonb, created_at timestamptz not null default now()
);
create index on audit_logs (record_type, record_id);

-- ─── Garanties tenues par la base elle-même ───
create function refuse_change() returns trigger language plpgsql as $$
begin raise exception 'Enregistrement définitif : modification interdite (%)', tg_table_name using errcode = 'P0001'; end $$;
create trigger t before update or delete on journal_entries for each row execute function refuse_change();
create trigger t before update or delete on journal_lines for each row execute function refuse_change();
create trigger t before update or delete on audit_logs for each row execute function refuse_change();
create trigger t before update or delete on files for each row execute function refuse_change();
create trigger d before delete on donations for each row execute function refuse_change();
create trigger d before delete on donation_proofs for each row execute function refuse_change();
create trigger d before delete on receipts for each row execute function refuse_change();
create trigger d before delete on expenses for each row execute function refuse_change();
create trigger d before update or delete on incomes for each row execute function refuse_change();
create trigger d before delete on accounts for each row execute function refuse_change();

-- Une décharge émise ne change plus : on peut seulement y attacher le PDF, ou l'annuler, une fois.
create function guard_receipt() returns trigger language plpgsql as $$
begin
  if (new.number, new.public_id, new.donation_id, new.data, new.issued_by, new.issued_at) is distinct from (old.number, old.public_id, old.donation_id, old.data, old.issued_by, old.issued_at)
     or (old.file_id is not null and new.file_id is distinct from old.file_id)
     or (old.revoked_at is not null and new.revoked_at is distinct from old.revoked_at)
  then raise exception 'Décharge définitive : modification interdite'; end if;
  return new;
end $$;
create trigger g before update on receipts for each row execute function guard_receipt();

-- Un compte utilisé garde son type et sa devise.
create function guard_account() returns trigger language plpgsql as $$
begin
  if (new.type, new.is_money, new.currency) is distinct from (old.type, old.is_money, old.currency) and exists (select 1 from journal_lines where account_id = old.id)
  then raise exception 'Compte déjà utilisé : son type et sa devise ne changent plus'; end if;
  return new;
end $$;
create trigger g before update on accounts for each row execute function guard_account();

-- Débit = crédit, au moins deux lignes, vérifié à la fin de chaque transaction.
create function check_balance() returns trigger language plpgsql as $$
declare d bigint; c bigint; n int; e bigint;
begin
  e := case when tg_table_name = 'journal_entries' then new.id else (to_jsonb(new)->>'entry_id')::bigint end;
  select coalesce(sum(debit),0), coalesce(sum(credit),0), count(*) into d, c, n from journal_lines where entry_id = e;
  if n < 2 or d <> c then raise exception 'Écriture non équilibrée : débit %, crédit %', d, c; end if;
  return null;
end $$;
create constraint trigger b after insert on journal_entries deferrable initially deferred for each row execute function check_balance();
create constraint trigger b after insert on journal_lines deferrable initially deferred for each row execute function check_balance();

-- Un compte d'argent ne reçoit que sa devise ; toute autre ligne appartient à un fonds.
create function check_line() returns trigger language plpgsql as $$
declare a accounts; cur text;
begin
  select * into a from accounts where id = new.account_id;
  select currency into cur from journal_entries where id = new.entry_id;
  if a.is_money and a.currency <> cur then raise exception 'Devise différente de celle du compte %', a.name; end if;
  if not a.is_money and new.project_id is null then raise exception 'Ligne sans fonds'; end if;
  return new;
end $$;
create trigger c before insert on journal_lines for each row execute function check_line();

create function check_period() returns trigger language plpgsql as $$
begin
  if exists (select 1 from closed_periods where month = date_trunc('month', new.entry_date)::date)
  then raise exception 'PERIODE_CLOSE'; end if;
  return new;
end $$;
create trigger p before insert on journal_entries for each row execute function check_period();

-- ─── Réglages de départ (aucune opération financière) ───
insert into currencies (code, name, decimals) values ('XOF','Franc CFA',0), ('EUR','Euro',2), ('USD','Dollar américain',2);
insert into accounts (code, name, type, is_money, currency, system_key) values
  ('102','Solde d''ouverture','equity',false,null,'opening'),
  ('110','Fonds accumulés','equity',false,null,'accumulated'),
  ('158','Transferts entre fonds','equity',false,null,'fund_transfer'),
  ('159','Change entre devises','equity',false,null,'exchange'),
  ('240','Autres actifs','asset',false,null,null),
  ('552','Portefeuille Mobile Money','asset',true,'XOF','mobile'),
  ('571','Caisse','asset',true,'XOF','cash'),
  ('601','Programmes éducatifs','expense',false,null,null),
  ('602','Production de films chrétiens','expense',false,null,null),
  ('603','Activités jeunesse','expense',false,null,null),
  ('604','Événements gospel','expense',false,null,null),
  ('605','Frais administratifs','expense',false,null,null),
  ('606','Transport','expense',false,null,null),
  ('607','Communication','expense',false,null,null),
  ('608','Équipement','expense',false,null,null),
  ('658','Autres dépenses','expense',false,null,null),
  ('659','Écarts de caisse','expense',false,null,'difference'),
  ('701','Dons de particuliers','income',false,null,'individual'),
  ('702','Dons d''organisations','income',false,null,'organization'),
  ('703','Parrainages','income',false,null,'sponsor'),
  ('704','Contributions à un projet','income',false,null,null),
  ('758','Autres contributions','income',false,null,null);
insert into projects (slug, name, description, icon, restricted, is_general, position) values
  ('soutien-general','Soutien général','Votre don est utilisé là où le besoin est le plus grand.','heart',false,true,0),
  ('education-chretienne','Éducation chrétienne','Des enseignements bibliques pour les enfants, les jeunes et les adultes.','book',true,false,1),
  ('developpement-enfants','Développement des enfants','Des contenus et des activités pour aider les enfants à grandir.','child',true,false,2),
  ('mentorat-jeunes','Mentorat des jeunes','Un accompagnement vers une vie responsable et pleine de sens.','youth',true,false,3),
  ('films-chretiens','Production de films chrétiens','L''écriture, le tournage et la diffusion de films qui font réfléchir.','film',true,false,4),
  ('vacances-bibliques','Vacances bibliques','Des vacances pour apprendre, jouer et découvrir la Parole de Dieu.','calendar',true,false,5),
  ('gospel-communaute','Gospel et actions de terrain','Des concerts et des rencontres pour partager la foi.','live',true,false,6);
-- Numéros déjà publiés par l'ancien site : inactifs tant qu'un responsable ne les a pas confirmés.
insert into payment_methods (name, description, country, currency, identifier, instructions, account_id)
  select v.n, 'Repris de l''ancien site, à confirmer', 'Côte d''Ivoire', 'XOF', v.i, v.h, a.id from accounts a, (values
    ('Wave','+225 05 44 82 20 43','Wave → Envoyer → Numéro → Montant → Confirmer'),
    ('Orange Money','+225 07 12 39 84 42','Composez #144# → Transfert → Numéro → Montant'),
    ('MTN Mobile Money','+225 05 44 82 20 43','Composez *133# → Transférer → Numéro → Montant'),
    ('Moov Money','+225 01 01 92 80 13','Composez *555# → Transfert d''argent → Numéro → Montant')) v(n,i,h) where a.system_key = 'mobile';
insert into settings (key, value) values
  ('org','{"name":"Children''s Fruit","address":"Riviera, Abidjan, Côte d''Ivoire","phone":"+225 01 01 92 80 13","email":""}'),
  ('receipt','{"format":"CF-DON-{AAAA}-{000000}","signatory":"","title":"","signature":"","stamp":""}'),
  ('indicators','{"total":false,"donors":false,"projects":false,"allocated":false}'),
  ('expenses','{"approval":true,"documentFrom":0}'),
  ('donation','{"suggested":{"XOF":[2000,5000,10000,25000]}}');
