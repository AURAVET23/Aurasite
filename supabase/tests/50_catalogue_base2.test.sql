-- ============================================================================
-- Fusion de la base 2 dans le catalogue (local). Vérifie ce qui ne doit JAMAIS bouger :
-- adresses et SKU déjà publiés, numérotation à la suite, aucun doublon, nouvelles
-- espèces et rubriques, et le rejeu du seed qui n'écrase ni prix ni disponibilité.
-- Transaction annulée à la fin : la base reste propre.
-- ============================================================================
begin;

-- 1. Les 386 fiches de la base 1 gardent leur adresse -----------------------------------------
do $$ begin
  -- empreinte calculée sur le catalogue d'avant la fusion (réf=slug, une ligne par fiche, triées)
  perform test.ok((select md5(string_agg(ref || '=' || slug, E'\n' order by ref collate "C"))
                   from public.products where ref !~ '^AURA-N') = '74d3a734c35a04adb7a1feab37430418',
                  'les 386 fiches de la base 1 ont gardé leur référence et leur adresse');
  perform test.ok((select count(*) from public.products where ref !~ '^AURA-N') = 386, '386 fiches de la base 1');
  perform test.ok((select count(*) from public.products where ref ~ '^AURA-N[0-9]{4}H?$') = 160, '160 fiches nouvelles (138 + 1 scindée, puis 21 nouveautés du 30/12)');
  perform test.ok(not exists (select 1 from public.products where ref in ('AURA-N0001', 'AURA-N0031', 'AURA-N0105')),
                  'une fiche « complément » de la base 2 ne crée pas de fiche : ses variantes rejoignent la fiche d''origine');
end $$;

-- 2. SKU : rattachement, numérotation à la suite, aucun trou ni doublon ---------------------------
do $$ begin
  perform test.ok(not exists (
      select 1 from public.product_variants v join public.products p on p.id = v.product_id
      where v.sku !~ ('^' || regexp_replace(p.ref, 'H$', '') || '-[0-9]{2,}$')),
    'chaque SKU dérive de la référence de sa fiche (fiche « H » = fiche d''origine)');
  perform test.ok(not exists (
      select 1 from (select regexp_replace(sku, '-[0-9]+$', '') as origine, count(*) as n,
                            max(substring(sku from '[0-9]+$')::int) as dernier
                     from public.product_variants group by 1) t
      where t.n <> t.dernier),
    'dans chaque fiche d''origine les numéros se suivent de 01 au dernier, sans trou (croquettes et humide confondus)');
  perform test.ok((select count(*) from public.product_variants where sku !~ '^AURA-N') = 1533, '1175 SKU de la base 1 + 356 ajoutés à 105 fiches existantes, puis 2 le 30/12');
  perform test.ok((select count(*) from public.product_variants where sku ~ '^AURA-N') = 855, '770 SKU dans les fiches nouvelles, puis 85 le 30/12');
  -- SKU existants, inchangés (fiche, libellé, EAN, prix)
  perform test.ok(exists (select 1 from public.product_variants v join public.products p on p.id = v.product_id
                          where v.sku = 'AURA-0001-01' and p.ref = 'AURA-0001' and v.label = 'Bœuf S' and v.ean = '4048422108764' and v.price_millimes = 20800),
                  'AURA-0001-01 inchangé');
  perform test.ok(exists (select 1 from public.product_variants v join public.products p on p.id = v.product_id
                          where v.sku = 'AURA-0006-01' and p.ref = 'AURA-0006' and v.label = 'Crunchy Rolls 85 g' and v.ean = '4048422152569' and v.price_millimes = 18000),
                  'AURA-0006-01 inchangé');
  -- variantes ajoutées : à la suite, dans la bonne moitié d'une fiche scindée
  perform test.ok((select p.ref from public.product_variants v join public.products p on p.id = v.product_id where v.sku = 'AURA-0001-04') = 'AURA-0001',
                  'AURA-0001 avait 3 variantes : la variante ajoutée prend le numéro 04');
  perform test.ok((select p.ref from public.product_variants v join public.products p on p.id = v.product_id where v.sku = 'AURA-0228-08') = 'AURA-0228H',
                  'pâtée ajoutée à une fiche scindée : numéro à la suite (08), rangée dans la fiche humide');
  perform test.ok((select p.ref from public.product_variants v join public.products p on p.id = v.product_id where v.sku = 'AURA-0317-08') = 'AURA-0317',
                  'croquettes ajoutées à une fiche scindée : rangées dans la fiche croquettes');
  perform test.ok((select p.ref from public.product_variants v join public.products p on p.id = v.product_id where v.sku = 'AURA-0317-07') = 'AURA-0317H',
                  'boîte 195 g (vérifiée sur la photo du fournisseur) rangée avec l''aliment humide');
  perform test.ok((select p.ref from public.product_variants v join public.products p on p.id = v.product_id where v.sku = 'AURA-N0241-01') = 'AURA-N0241H'
              and (select p.ref from public.product_variants v join public.products p on p.id = v.product_id where v.sku = 'AURA-N0241-02') = 'AURA-N0241',
                  'fiche nouvelle mêlant croquettes et pâtée : scindée comme celles de la base 1');
  perform test.ok((select count(*) from public.products where ref like 'AURA-N0241%' and is_vet) = 2, 'les deux moitiés restent dans la gamme vétérinaire');
end $$;

-- 3. Aucun doublon : la variante déjà présente n'est pas recréée ------------------------------
do $$ begin
  perform test.ok(not exists (select 1 from public.product_variants where ean = '799494162218'),
                  'le doublon de la base 2 (même code-barres que AURA-0141-02, écrit sans le zéro initial) n''est pas créé');
  perform test.ok(exists (select 1 from public.product_variants where sku = 'AURA-0141-02' and ean = '0799494162218' and price_millimes = 24999),
                  'AURA-0141-02 garde son code-barres et son prix');
  perform test.ok((select count(*) from public.product_variants v join public.products p on p.id = v.product_id where p.ref = 'AURA-0141') = 3,
                  'AURA-0141 : 2 variantes d''origine + 1 seule ajoutée');
  perform test.ok(not exists (select 1 from public.product_variants where ean is not null group by ltrim(ean, '0') having count(*) > 1),
                  'aucun code-barres en double, zéro initial ignoré (UPC 12 chiffres = EAN-13)');
  perform test.ok(not exists (select 1 from public.products group by slug having count(*) > 1), 'aucune adresse de fiche en double');
  -- codes-barres invalides de la base 2 : non publiés, comme ceux de la base 1
  perform test.ok((select count(*) from public.product_variants where sku in ('AURA-0270-14', 'AURA-0287-07', 'AURA-N0181-02', 'AURA-N0193-01') and ean is null) = 4,
                  'les 4 codes-barres invalides de la base 2 ne sont pas publiés');
end $$;

-- 4. Nouvelles espèces et nouvelles rubriques ---------------------------------------------------
do $$ begin
  perform test.ok((select count(*) from public.products where species = array['oiseau']) = 4, '4 fiches pour oiseaux');
  perform test.ok((select count(*) from public.products where species = array['rongeur']) = 5, '5 fiches pour rongeurs');
  perform test.ok(not exists (select 1 from public.products where not (species <@ array['chien', 'chat', 'oiseau', 'rongeur']) or species = '{}'),
                  'chaque fiche a une espèce connue');
  perform test.expect_error($q$update public.products set species = array['poisson'] where ref = 'AURA-0001'$q$, '23514');
  perform test.ok((select count(*) from pg_constraint where conrelid = 'public.products'::regclass and contype = 'c'
                    and pg_get_constraintdef(oid) like '%species%') = 1,
                  'une seule contrainte sur products.species après deux passages de la migration');
  perform test.ok(exists (select 1 from public.categories where path = 'oiseaux-et-rongeurs' and depth = 0 and parent_id is null),
                  'rayon racine « Oiseaux & rongeurs »');
  perform test.ok((select count(*) from public.categories c join public.categories p on p.id = c.parent_id where p.path = 'oiseaux-et-rongeurs') = 2,
                  'ses deux sous-rayons : cages et accessoires');
  perform test.ok((select count(*) from public.categories c join public.categories p on p.id = c.parent_id
                   where (p.path, c.path) in (('chien', 'chien/vetements'), ('chat', 'chat/chatieres'), ('chat', 'chat/couchage'),
                                              ('chien', 'chien/education-et-sport'), ('transport', 'transport/cages-et-parcs'))) = 5,
                  'nouvelles rubriques rattachées au bon parent');
  -- les rayons d'origine gardent leur rang ; le nouveau rayon racine arrive à la suite
  perform test.ok((select string_agg(path, ',' order by position) from public.categories where depth = 0)
                  = 'chien,hygiene-et-soins,sante,chat,transport,oiseaux-et-rongeurs', 'ordre des rayons racines conservé');
  perform test.ok(not exists (select 1 from public.categories c where not exists (
                    select 1 from public.products p join public.categories pc on pc.id = p.category_id
                    where pc.path = c.path or pc.path like c.path || '/%')),
                  'aucune rubrique vide');
end $$;

-- 5. Rejouer le seed n'écrase ni un prix ni une disponibilité modifiés dans l'administration -----
update public.product_variants
   set price_millimes = 19500, compare_at_price_millimes = 21000, availability = 'in_stock', stock_qty = 7
 where sku = 'AURA-0006-01';                                   -- variante de la base 1
update public.product_variants
   set price_millimes = 27500, availability = 'out_of_stock', is_active = false
 where sku = 'AURA-0001-04';                                   -- variante ajoutée par la base 2
update public.products set status = 'archived', merch_rank = 42 where ref = 'AURA-N0170';
create temporary table avant_rejeu on commit drop as
  select sku, price_millimes, availability, stock_qty, is_active, compare_at_price_millimes, updated_at from public.product_variants;

\ir ../seed/001_catalogue.sql

do $$ begin
  perform test.ok(exists (select 1 from public.product_variants where sku = 'AURA-0006-01' and price_millimes = 19500
                          and compare_at_price_millimes = 21000 and availability = 'in_stock' and stock_qty = 7),
                  'rejeu du seed : prix, prix barré, disponibilité et stock saisis dans l''administration conservés (base 1)');
  perform test.ok(exists (select 1 from public.product_variants where sku = 'AURA-0001-04' and price_millimes = 27500
                          and availability = 'out_of_stock' and not is_active),
                  'rejeu du seed : prix et disponibilité conservés (variante de la base 2)');
  perform test.ok(exists (select 1 from public.products where ref = 'AURA-N0170' and status = 'archived' and merch_rank = 42),
                  'rejeu du seed : statut et rang d''une fiche conservés');
  perform test.ok(not exists (select 1 from public.product_variants v join avant_rejeu a using (sku)
                              where (v.price_millimes, v.availability, v.stock_qty, v.is_active, v.compare_at_price_millimes, v.updated_at)
                                    is distinct from (a.price_millimes, a.availability, a.stock_qty, a.is_active, a.compare_at_price_millimes, a.updated_at)),
                  'rejeu du seed : aucune variante réécrite');
  perform test.ok((select count(*) from public.product_variants) = (select count(*) from avant_rejeu), 'rejeu du seed : aucune variante créée');
end $$;

rollback;
\echo '  5 groupes de tests fusion de la base 2 réussis'
