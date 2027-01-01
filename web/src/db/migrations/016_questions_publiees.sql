-- Une question d'une version publiée ne change plus de contenu, même remise en brouillon : la version suivante en utilise une autre.
create or replace function guard_question() returns trigger language plpgsql as $$
begin
  if old.status = 'approved' and new.status = 'approved' and (to_jsonb(new) - 'chapter_key') is distinct from (to_jsonb(old) - 'chapter_key')
  then raise exception 'Question validée : remettez-la en brouillon avant de la modifier'; end if;
  if (to_jsonb(new) - array['chapter_key','status','approved_by','approved_at']) is distinct from (to_jsonb(old) - array['chapter_key','status','approved_by','approved_at'])
    and exists (select 1 from quiz_questions x join course_versions v on v.id = x.version_id where x.question_id = old.id and v.status = 'published')
  then raise exception 'Question publiée : créez-en une nouvelle pour la remplacer'; end if;
  return new;
end $$;
