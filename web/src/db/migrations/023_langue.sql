-- Site en anglais : chaque personne reçoit ses messages dans la langue qu'elle utilise.
alter table users add column lang text not null default 'fr' check (lang in ('fr','en'));
alter table donations add column lang text not null default 'fr' check (lang in ('fr','en'));
alter table notifications add column lang text not null default 'fr' check (lang in ('fr','en'));
-- Noms anglais des projets. Vide : le nom français s'affiche.
alter table projects add column name_en text not null default '', add column description_en text not null default '';
update projects p set name_en = v.n, description_en = v.d from (values
  ('soutien-general','Soutien général','General support','Your donation is used where the need is greatest.'),
  ('education-chretienne','Éducation chrétienne','Christian education','Bible teaching for children, young people and adults.'),
  ('developpement-enfants','Développement des enfants','Child development','Content and activities to help children grow.'),
  ('mentorat-jeunes','Mentorat des jeunes','Youth mentoring','Guidance towards a responsible and meaningful life.'),
  ('films-chretiens','Production de films chrétiens','Christian film production','Writing, shooting and sharing films that make people think.'),
  ('vacances-bibliques','Vacances bibliques','Holiday Bible camps','Holidays to learn, play and discover the Word of God.'),
  ('gospel-communaute','Gospel et actions de terrain','Gospel and outreach','Concerts and gatherings to share the faith.')) v(slug, fr, n, d)
  where p.slug = v.slug and p.name = v.fr;
