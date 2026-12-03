-- ============================================================================
-- Catalogue : deux nouvelles espèces, « oiseau » et « rongeur ».
-- La base 2 des produits apporte un rayon « Oiseaux & rongeurs » (cages, abreuvoirs,
-- biberons…). La contrainte d'origine de products.species n'acceptait que chien et chat.
--
-- Rejouable sans effet de bord : la contrainte n'est remplacée que si elle n'accepte
-- pas encore les nouvelles valeurs ; au second passage, rien n'est exécuté.
-- Ne touche pas à pets.species (animaux des clients) ni aux publics des campagnes
-- e-mail, qui restent chien / chat.
-- ============================================================================

do $$
declare
  v_allowed constant text[] := array['chien', 'chat', 'oiseau', 'rongeur'];
  c record;
begin
  -- déjà en place ?
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.products'::regclass and contype = 'c'
      and conname = 'products_species_check'
      and pg_get_constraintdef(oid) like '%oiseau%'
      and pg_get_constraintdef(oid) like '%rongeur%'
  ) then
    return;
  end if;

  -- Aucune fiche existante ne doit sortir de la nouvelle liste (sinon l'ajout échouerait
  -- avec un message moins clair).
  if exists (select 1 from public.products where not (species <@ v_allowed)) then
    raise exception 'products.species contient une espèce inattendue : migration interrompue';
  end if;

  -- L'ancienne contrainte (nommée automatiquement products_species_check, ou autrement
  -- si elle a été recréée à la main) : toute contrainte CHECK de products qui ne porte
  -- que sur la colonne species.
  for c in
    select con.conname
    from pg_constraint con
    where con.conrelid = 'public.products'::regclass and con.contype = 'c'
      and con.conkey = array[(select attnum from pg_attribute
                              where attrelid = 'public.products'::regclass and attname = 'species')]
  loop
    execute format('alter table public.products drop constraint %I', c.conname);
  end loop;

  alter table public.products
    add constraint products_species_check
    check (species <@ array['chien', 'chat', 'oiseau', 'rongeur']::text[]);
end $$;

comment on column public.products.species is
  'Espèces concernées par la fiche : chien, chat, oiseau, rongeur (plusieurs possibles).';
