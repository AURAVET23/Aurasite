-- AURA PET SHOP — Seed 003 : classes d'expédition des articles sans poids
-- FICHIER GÉNÉRÉ par scripts/build_seed.py depuis data/shipping-classes.json. Ne pas modifier à la main.
-- standard = petit colis ordinaire (frais calculés) ; bulky = exception dans un rayon standard ;
-- tout le reste reste NULL (frais à confirmer). Proposition de l'équipe, à valider par le propriétaire.

set client_encoding = 'UTF8';
set standard_conforming_strings = on;

begin;

update public.categories c set shipping_class = v.cls
from (values
  ('chat/colliers-et-harnais', 'standard'),
  ('chat/friandises', 'standard'),
  ('chat/gamelles-et-fontaines', 'standard'),
  ('chat/jouets', 'standard'),
  ('chat/sante-et-complements', 'standard'),
  ('chien/colliers-harnais-et-laisses', 'standard'),
  ('chien/education-et-proprete', 'standard'),
  ('chien/education-et-sport', 'standard'),
  ('chien/friandises-et-os-a-macher', 'standard'),
  ('chien/gamelles-et-distributeurs', 'standard'),
  ('chien/jouets', 'standard'),
  ('chien/promenade-et-hygiene', 'standard'),
  ('chien/vetements', 'standard'),
  ('hygiene-et-soins/antiparasitaires-et-repulsifs', 'standard'),
  ('hygiene-et-soins/brosses-et-toilettage', 'standard'),
  ('hygiene-et-soins/hygiene-dentaire', 'standard'),
  ('hygiene-et-soins/lingettes', 'standard'),
  ('hygiene-et-soins/maison-et-odeurs', 'standard'),
  ('hygiene-et-soins/parfums-et-deodorants', 'standard'),
  ('hygiene-et-soins/shampooings', 'standard'),
  ('hygiene-et-soins/soins-de-la-peau-et-coussinets', 'standard'),
  ('hygiene-et-soins/tonte-et-toilettage-pro', 'standard'),
  ('hygiene-et-soins/yeux-et-oreilles', 'standard'),
  ('oiseaux-et-rongeurs/accessoires', 'standard'),
  ('sante/accessoires-de-soins', 'standard'),
  ('sante/alimentation-de-convalescence', 'standard'),
  ('sante/allaitement-et-sevrage', 'standard'),
  ('sante/antiparasitaires', 'standard'),
  ('sante/complements-alimentaires', 'standard'),
  ('sante/comportement-et-anti-stress', 'standard'),
  ('transport/accessoires-voiture', 'standard')
) as v(path, cls)
where c.path = v.path and c.shipping_class is distinct from v.cls;

update public.categories set shipping_class = null
where shipping_class is not null and path not in ('chat/colliers-et-harnais', 'chat/friandises', 'chat/gamelles-et-fontaines', 'chat/jouets', 'chat/sante-et-complements', 'chien/colliers-harnais-et-laisses', 'chien/education-et-proprete', 'chien/education-et-sport', 'chien/friandises-et-os-a-macher', 'chien/gamelles-et-distributeurs', 'chien/jouets', 'chien/promenade-et-hygiene', 'chien/vetements', 'hygiene-et-soins/antiparasitaires-et-repulsifs', 'hygiene-et-soins/brosses-et-toilettage', 'hygiene-et-soins/hygiene-dentaire', 'hygiene-et-soins/lingettes', 'hygiene-et-soins/maison-et-odeurs', 'hygiene-et-soins/parfums-et-deodorants', 'hygiene-et-soins/shampooings', 'hygiene-et-soins/soins-de-la-peau-et-coussinets', 'hygiene-et-soins/tonte-et-toilettage-pro', 'hygiene-et-soins/yeux-et-oreilles', 'oiseaux-et-rongeurs/accessoires', 'sante/accessoires-de-soins', 'sante/alimentation-de-convalescence', 'sante/allaitement-et-sevrage', 'sante/antiparasitaires', 'sante/complements-alimentaires', 'sante/comportement-et-anti-stress', 'transport/accessoires-voiture');

update public.products p set shipping_class = v.cls
from (values
  ('felican-crocky-conteneur-hermetique-a-croquettes', 'bulky'),
  ('felican-multibin-conteneur-a-croquettes-20-ou-50-l', 'bulky'),
  ('felican-nuvola-et-viola-distributeur-d-eau-et-de-croquettes', 'bulky'),
  ('royal-canin-conteneur-a-croquettes', 'bulky'),
  ('felican-stella-gamelles-et-distributeur', 'bulky'),
  ('felican-puppy-trainer-parc-tapis-d-education-pour-chiot', 'bulky'),
  ('record-assorbipiu-tapis-absorbants-pour-chien', 'bulky'),
  ('agility-tunnel-et-anneau-d-entrainement-pour-chien', 'bulky'),
  ('record-cage-de-protection-pour-cables-55-x-30-x-34-cm', 'bulky'),
  ('camon-desodorisant-pour-litiere-400-g', 'standard'),
  ('felican-pelle-a-litiere', 'standard')
) as v(slug, cls)
where p.slug = v.slug and p.shipping_class is distinct from v.cls;

update public.products set shipping_class = null
where shipping_class is not null and slug not in ('felican-crocky-conteneur-hermetique-a-croquettes', 'felican-multibin-conteneur-a-croquettes-20-ou-50-l', 'felican-nuvola-et-viola-distributeur-d-eau-et-de-croquettes', 'royal-canin-conteneur-a-croquettes', 'felican-stella-gamelles-et-distributeur', 'felican-puppy-trainer-parc-tapis-d-education-pour-chiot', 'record-assorbipiu-tapis-absorbants-pour-chien', 'agility-tunnel-et-anneau-d-entrainement-pour-chien', 'record-cage-de-protection-pour-cables-55-x-30-x-34-cm', 'camon-desodorisant-pour-litiere-400-g', 'felican-pelle-a-litiere');

commit;
