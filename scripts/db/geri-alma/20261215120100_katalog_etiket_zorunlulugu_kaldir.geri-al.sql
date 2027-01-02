-- KTL-148 geri alma — 20261215120100_katalog_etiket_zorunlulugu_kaldir.sql. ELLE, tek işlem.
--
-- NE GERİ ALINIR: katalog_satir_dogrula'ya "yayına geçen serinin uygulama etiketi yok (katalog_aile_uygulama)" kuralı geri konur (katalog_aile dalı, yaprak
-- kategori kuralının hemen ardına, M2 ile aynı metin).
-- ETKİ: yeni yayına geçişlerde etiketsiz seri yeniden reddedilir. Bu migration'dan sonra yayına geçmiş etiketsiz seriler YAYINDA KALIR (veri geri çekilmez);
-- ama aynı seri sonradan bir kolonundan güncellenirse (durum yayinda → yayinda geçiş değil) kural v_gecis'e bağlı olduğu için yalnız yeni geçişi yakalar.
-- Uygulama sonrası şema tabanı yeniden üretilir (INV-TABAN-TAZE-1): `sema-tabani-uret.yml`.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $geri$
declare
  v_oid oid := to_regprocedure('public.katalog_satir_dogrula(text,jsonb,jsonb)');
  v_def text;
  v_yeni text;
begin
  if v_oid is null then raise exception 'katalog_satir_dogrula yok'; end if;
  v_def := pg_get_functiondef(v_oid);
  if v_def ~ 'yayına geçen serinin uygulama etiketi yok' then return; end if; -- zaten var (idempotent)
  v_yeni := regexp_replace(
    v_def,
    '(v_h := v_h \|\| ''kategori yaprak değil: seri yalnız yaprak kategoriye bağlanır''::text;\s+end if;)',
    E'\\1\n    if v_gecis and not exists (select 1 from public.katalog_aile_uygulama u\n                                where u.tenant_id = v_t and u.aile_id = v_id and u.durum <> ''arsiv'') then\n      v_h := v_h || ''yayına geçen serinin uygulama etiketi yok (katalog_aile_uygulama)''::text;\n    end if;',
    'n');
  if v_yeni = v_def then
    raise exception 'geri alma: yaprak kategori bloğu bulunamadı, değişiklik yapılmadı';
  end if;
  execute v_yeni;
end
$geri$;

do $guard$
declare
  v_oid oid := to_regprocedure('public.katalog_satir_dogrula(text,jsonb,jsonb)');
begin
  if (select prosrc from pg_proc where oid = v_oid) !~ 'yayına geçen serinin uygulama etiketi yok' then
    raise exception 'geri alma bekçisi: kural geri gelmedi';
  end if;
  if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute')
     or has_function_privilege('service_role', v_oid, 'execute') then
    raise exception 'geri alma bekçisi: ACL kapalı olmalı';
  end if;
end
$guard$;

commit;
