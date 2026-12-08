-- Spicy Jeera six-packs (wireframe "Coming soon" packs). Added switched off with no stock;
-- the admin enables them in Settings once stock, label details and images are ready.
insert into public.products (id, name, slug, tagline, description, flavor, category, image_url, gallery_json, ingredients, nutrition_json, usage_instructions, is_active, is_verified_price)
select v.id, v.name, v.slug, d.tagline, v.description, v.flavor, d.category, d.image_url, '[]'::jsonb, d.ingredients, d.nutrition_json, d.usage_instructions, true, d.is_verified_price
from public.products d,
  (values
    ('prod_jeera_04', 'mi-biotics™ Fermented Millet Gut Shot - Spicy Jeera', 'mibiotics-spicy-jeera', 'Spicy Jeera', 'Six Spicy Jeera shots.'),
    ('prod_duo_lj_05', 'mi-biotics™ Lychee & Spicy Jeera Pack', 'mibiotics-lychee-spicy-jeera', 'Lychee + Spicy Jeera', '3 Lychee + 3 Spicy Jeera shots.'),
    ('prod_duo_mj_06', 'mi-biotics™ Mango & Spicy Jeera Pack', 'mibiotics-mango-spicy-jeera', 'Mango + Spicy Jeera', '3 Mango + 3 Spicy Jeera shots.')
  ) as v(id, name, slug, flavor, description)
where d.id = 'prod_duo_03'
on conflict (id) do nothing;

insert into public.product_variants (id, product_id, name, sku, pack_size, price_paise, stock_quantity, is_active)
select v.id, v.product_id, v.name, v.sku, 6, d.price_paise, 0, false
from public.product_variants d,
  (values
    ('var_jeera_6p', 'prod_jeera_04', '6-Pack (6 × 75ml)', 'RETU-MB-JRA-6P'),
    ('var_duo_lj_6p', 'prod_duo_lj_05', '6-Pack (3 Lychee + 3 Spicy Jeera)', 'RETU-MB-LJ-6P'),
    ('var_duo_mj_6p', 'prod_duo_mj_06', '6-Pack (3 Mango + 3 Spicy Jeera)', 'RETU-MB-MJ-6P')
  ) as v(id, product_id, name, sku)
where d.id = 'var_duo_6p'
on conflict (id) do nothing;
