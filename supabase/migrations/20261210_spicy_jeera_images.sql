-- Spicy Jeera product photos (bottle made from the April label), replacing the Lychee & Mango placeholder
update public.products set image_url = '/images/products/mibiotics-jeera.webp',
  gallery_json = '["/images/products/mibiotics-jeera.webp"]'::jsonb where id = 'prod_jeera_04';
update public.products set image_url = '/images/products/mibiotics-duo-lychee-jeera.webp',
  gallery_json = '["/images/products/mibiotics-duo-lychee-jeera.webp","/images/products/mibiotics-render.jpg","/images/products/mibiotics-jeera.webp"]'::jsonb where id = 'prod_duo_lj_05';
update public.products set image_url = '/images/products/mibiotics-duo-mango-jeera.webp',
  gallery_json = '["/images/products/mibiotics-duo-mango-jeera.webp","/images/products/mibiotics-mango.png","/images/products/mibiotics-jeera.webp"]'::jsonb where id = 'prod_duo_mj_06';
