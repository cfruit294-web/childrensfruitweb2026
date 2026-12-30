-- La connexion avec Google et Facebook est retirée. La table n'a jamais servi : si elle contient des lignes, on la garde.
do $$ begin
  if not exists (select 1 from identities) then drop table identities; end if;
end $$;
