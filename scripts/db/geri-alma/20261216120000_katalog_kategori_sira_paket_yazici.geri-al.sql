-- KTL-154 geri alma — 20261216120000_katalog_kategori_sira_paket_yazici.sql. ELLE, tek işlem.
--
-- NE GERİ ALINIR: katalog_kategori paket (P) listesinden `sira` çıkar; panel (Y) listesi aynı kalır.
-- VERİ: hiçbir satır okunmaz ya da yazılmaz. Yazılmış sıralar KALIR; onları geri almak için betik yedeği kullanılır
-- (scripts/icerik-hatti/katalog-vitrin-alanlari.mjs --is sira --geri-al <yedek.json>), ve bu geri alma SQL'inden ÖNCE koşulur.
-- Uygulama sonrası şema tabanı yeniden üretilir (INV-TABAN-TAZE-1): `sema-tabani-uret.yml`.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $geri$
declare
  v_oid oid := to_regprocedure('public.katalog_tablo_kurali(text)');
  v_def text;
  v_eski constant text := 'kart_kolonlari,kaynak,durum,sira''';
  v_yeni constant text := 'kart_kolonlari,kaynak,durum''';
begin
  if v_oid is null then raise exception 'geri alma: katalog_tablo_kurali yok'; end if;
  v_def := pg_get_functiondef(v_oid);
  if position(v_eski in v_def) = 0 then
    if position(v_yeni in v_def) > 0 then return; end if; -- zaten geri alınmış
    raise exception 'geri alma: katalog_kategori paket listesi beklenen biçimde bulunamadı, kural değişmedi';
  end if;
  execute replace(v_def, v_eski, v_yeni);
end
$geri$;

revoke all on function public.katalog_tablo_kurali(text) from public, anon, authenticated, service_role;

do $guard$
begin
  if public.katalog_tablo_kurali('katalog_kategori') -> 'p' ? 'sira' then raise exception 'geri alma bekçisi: sira hâlâ pakette'; end if;
  if not (public.katalog_tablo_kurali('katalog_kategori') -> 'y' ? 'sira') then raise exception 'geri alma bekçisi: panel sira kaybetmiş'; end if;
  if has_function_privilege('anon', 'public.katalog_tablo_kurali(text)', 'execute') or has_function_privilege('authenticated', 'public.katalog_tablo_kurali(text)', 'execute')
     or has_function_privilege('service_role', 'public.katalog_tablo_kurali(text)', 'execute') then
    raise exception 'geri alma bekçisi: ACL kapalı olmalı';
  end if;
  if exists (select 1 from pg_proc p where p.oid = to_regprocedure('public.katalog_tablo_kurali(text)')
              and (p.prosecdef or p.provolatile <> 'i' or p.proconfig is distinct from array['search_path=""'])) then
    raise exception 'geri alma bekçisi: INVOKER, immutable ve boş search_path olmalı';
  end if;
end
$guard$;

commit;
