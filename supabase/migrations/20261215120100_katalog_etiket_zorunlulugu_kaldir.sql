-- KTL-148 · KATALOG: yayına geçen serinin uygulama etiketi zorunluluğu kalkar (OPS kararı 15 Aralık 2026)
--
-- NİÇİN: katalog_satir_dogrula (20261208120000_katalog_yukle_m2.sql, katalog_aile dalı) seriyi yayına geçirirken en az bir katalog_aile_uygulama satırı
-- arıyordu ("yayına geçen serinin uygulama etiketi yok"). Bu kural prototipte (Design Venthub New) yok; ürün ağacı seriyi etiketsiz de gösteriyor. Kural
-- yüzünden etiketsiz 14 seri (82 model) yayına geçemiyordu. OPS kararı: prototip esastır, kural kalkar. Sonuç: etiketsiz seri yayına geçebilir, ürün
-- ağacında (kategori sayfası, seri ve model sayfası) görünür, yalnız uygulama alanı sayfasında listelenmez (listeyi etiket besler).
--
-- NE YAPAR: katalog_satir_dogrula gövdesinden YALNIZ o `if v_gecis and not exists (... katalog_aile_uygulama ...) then ... end if;` bloğunu çıkarır.
-- Diğer kuralların hiçbiri değişmez; özellikle "yayındaki serinin SON uygulama etiketi arşive çekilemez" kuralı (katalog_aile_uygulama dalı) yerinde kalır.
-- Gövde pg_get_functiondef ile okunur, blok metinle çıkarılır, create or replace ile yeniden kurulur (ACL, search_path ve imza korunur). Blok bulunmazsa
-- (yeniden çalıştırma) hiçbir şey yapılmaz; gövde başka biçimdeyse işlem bekçi hatasıyla durur ve hiçbir şey değişmez.
--
-- GERİ ALMA: scripts/db/geri-alma/20261215120100_katalog_etiket_zorunlulugu_kaldir.geri-al.sql (bloğu geri koyar; yayına geçmiş etiketsiz serileri taslağa çekmez).
-- KURAL 13: merge = prod'a otomatik uygulama; yalnız Recep onayıyla birleşir. TİP DOSYASI değişmez.

set local lock_timeout = '5s';
set local statement_timeout = '60s';

begin;

do $mig$
declare
  v_def text;
  v_yeni text;
  v_oid oid := to_regprocedure('public.katalog_satir_dogrula(text,jsonb,jsonb)');
  v_desen constant text := '\s*if v_gecis and not exists \(select 1 from public\.katalog_aile_uygulama u\s+where u\.tenant_id = v_t and u\.aile_id = v_id and u\.durum <> ''arsiv''\) then\s+v_h := v_h \|\| ''yayına geçen serinin uygulama etiketi yok \(katalog_aile_uygulama\)''::text;\s+end if;';
begin
  if v_oid is null then
    raise exception 'katalog_satir_dogrula yok: önce 20261208120000_katalog_yukle_m2 uygulanmalı';
  end if;
  v_def := pg_get_functiondef(v_oid);
  if v_def !~ 'yayına geçen serinin uygulama etiketi yok' then
    return; -- zaten kaldırılmış (idempotent)
  end if;
  v_yeni := regexp_replace(v_def, v_desen, E'\n', 'n');
  if v_yeni = v_def or v_yeni ~ 'yayına geçen serinin uygulama etiketi yok' then
    raise exception 'katalog_satir_dogrula: etiket bloğu beklenen biçimde bulunamadı, değişiklik yapılmadı';
  end if;
  execute v_yeni;
end
$mig$;

-- bekçi: kural gitti, gövde hâlâ doğrulama kurallarını taşıyor, ACL kapalı
do $guard$
declare
  v_oid oid := to_regprocedure('public.katalog_satir_dogrula(text,jsonb,jsonb)');
  v_src text := (select prosrc from pg_proc where oid = to_regprocedure('public.katalog_satir_dogrula(text,jsonb,jsonb)'));
begin
  if v_src ~ 'yayına geçen serinin uygulama etiketi yok' then raise exception 'bekçi: etiket kuralı hâlâ var'; end if;
  if v_src !~ 'yayındaki serinin son uygulama etiketi arşive çekilemez' then raise exception 'bekçi: son etiket arşiv kuralı kayıp'; end if;
  if v_src !~ 'kategori yaprak değil' then raise exception 'bekçi: gövde bozuldu (yaprak kategori kuralı yok)'; end if;
  if (select p.prosecdef from pg_proc p where p.oid = v_oid) then raise exception 'bekçi: DEFINER olmamalı'; end if;
  if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute')
     or has_function_privilege('service_role', v_oid, 'execute') then
    raise exception 'bekçi: katalog_satir_dogrula ACL kapalı olmalı';
  end if;
end
$guard$;

commit;
