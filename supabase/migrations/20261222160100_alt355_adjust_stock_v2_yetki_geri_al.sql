-- ALT-355 — adjust_stock_v2(uuid, integer): service_role EXECUTE yetkisi GERİ ALINIR (işlev durur, silinmez).
--
-- NİÇİN: işlevi canlıda hiçbir işlev gövdesi, tetik, pg_cron işi, Edge Function ya da depo kodu çağırmıyor (22 Aralık ölçümü, kart ALT-355); yalnız service_role'e
-- açıktı. Kullanılmayan SECURITY DEFINER stok yazıcısı gereksiz saldırı yüzeyidir. Önce yetki geri alınır (geri alınabilir); 1-2 hafta hiç 42501 görülmezse ikinci adım
-- (DROP) AYRI migration olur (scripts/db/audit_checks.js:231 ve src/types/database.types.ts aynı akışta güncellenir).
-- GERİ ALMA: scripts/db/geri-alma/20261222160100_alt355_adjust_stock_v2_yetki_geri_al.geri-al.sql (grant execute ... to service_role).
-- ⛔ Kural 13: migration'lı PR yalnız Recep onayıyla birleşir.

set lock_timeout = '3s';
set statement_timeout = '15s';

begin;

do $$
begin
  if to_regprocedure('public.adjust_stock_v2(uuid, integer)') is null then
    raise exception 'adjust_stock_v2(uuid, integer) bulunamadı: migration bayat';
  end if;
end $$;

revoke execute on function public.adjust_stock_v2(uuid, integer) from service_role;

do $$
begin
  if has_function_privilege('service_role', 'public.adjust_stock_v2(uuid, integer)', 'execute') then
    raise exception 'service_role hâlâ execute edebiliyor';
  end if;
end $$;

commit;
