-- ALT-299 · Satış STS-28 (#2973) isteği — user_addresses(user_id) İNDEKSİ GERİ EKLENİR
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NİÇİN (cetvel: docs/standards/migration-safety-standard.md)
-- ═════════════════════════════════════════════════════════════════════════════
-- `idx_user_addresses_user_id` 202508260945'te eklenmiş, 20250910_perf_fk_indexes_and_drop_unused.sql (satır 21)
-- Advisor'ın "kullanılmıyor" uyarısıyla düşürülmüştü. Artık iki okuma yolu user_id ile süzüyor:
--   · #2973 adres tavanı tetiği her INSERT'te `count(*) ... where user_id = ...` yapar;
--   · yeni sitenin adres listesi `user_id` ile süzer (RLS de `user_id = auth.uid()` ile).
-- Ayrıca user_addresses.user_id → auth.users yabancı anahtarı indekssiz kalmıştı (ALT-142 "dizinsiz FK" kalemi).
-- Var olan iki kısmi tekil indeks (`... (user_id) where is_default_billing/shipping`) yalnız varsayılan satırları kapsar,
-- genel süzgece hizmet etmez.
--
-- NE YAPAR: tek bir btree indeks ekler. Veri yazmaz; kolon, tip, politika, fonksiyon değiştirmez.
--
-- ÖLÇÜM (canlı SELECT, salt okuma, 2026-12-14): pg_indexes → user_addresses_pkey (id), idx_user_addresses_tenant_id,
-- user_addresses_one_default_billing (user_id, kısmi tekil), user_addresses_one_default_shipping (user_id, kısmi tekil).
-- Tam user_id indeksi YOK. Tablo 0 satır: kurulum milisaniyelerdir.
--
-- BU MIGRATION PROD'A OTOMATİK UYGULANIR (kural 13). Yalnız Recep onayıyla birleşir.
-- TİP DOSYASI: indeks `src/types/database.types.ts`'e yansımaz; dokunulmaz.
-- ŞEMA TABANI: INV-TABAN-TAZE-1 gereği birleşme sonrası AYNI GÜN `sema-tabani-uret.yml` koşturulur.
--
-- YAPI (INV-MIGRATION-3: squawk `require-concurrent-index-creation`). Emsal: 20261011100000_kategori_slug_dil_basina_tekil.sql.
--   B) işlem DIŞI: yarıda kalmış geçersiz indeks varsa düşür, sonra CREATE INDEX CONCURRENTLY
--   C) işlem: açıklama + son doğrulama (indeks var, geçerli, kısmi değil, tek kolon user_id)
-- Dosya kendi `begin;`'ini yazdığı için supabase-migrate.yml onu --single-transaction ile SARMAZ (CONCURRENTLY işlem
-- içinde koşamaz). CONCURRENTLY yarıda kalırsa geçersiz indeks bırakır ve `if not exists` onu "var" sayar; bu yüzden B'nin
-- başında geçersiz olan düşürülür, C ayrıca `indisvalid` ölçer.
--
-- GERİ ALMA (veri kaybı yok): scripts/db/geri-alma/20261214092050_user_addresses_user_id_indeks.geri-al.sql
--   drop index if exists public.idx_user_addresses_user_id;
set lock_timeout = '5s';
set statement_timeout = '30s';

-- B) İNDEKS — CONCURRENTLY, işlem DIŞINDA.
do $$
begin
  if exists (select 1 from pg_index x join pg_class c on c.oid = x.indexrelid
              join pg_namespace n on n.oid = c.relnamespace
             where n.nspname = 'public' and c.relname = 'idx_user_addresses_user_id' and not x.indisvalid) then
    drop index public.idx_user_addresses_user_id;
    raise notice 'GEÇERSİZ indeks düşürüldü, yeniden kurulacak: idx_user_addresses_user_id';
  end if;
end $$;

create index concurrently if not exists idx_user_addresses_user_id
  on public.user_addresses (user_id);

-- C) Açıklama + son-guard.
begin;

comment on index public.idx_user_addresses_user_id is
  'ALT-299: user_id ile süzme (adres tavanı tetiği count(*), adres listesi, RLS) ve auth.users FK''si için. 20250910 perf migration''ı düşürmüştü; geri eklendi.';

do $$
declare
  v_adet integer;
begin
  select count(*) into v_adet
    from pg_index x
    join pg_class c on c.oid = x.indexrelid
    join pg_class t on t.oid = x.indrelid
    join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and t.relname = 'user_addresses'
     and c.relname = 'idx_user_addresses_user_id'
     and x.indisvalid and not x.indisunique and x.indpred is null and x.indnkeyatts = 1
     and pg_get_indexdef(x.indexrelid) like '%(user_id)';
  if v_adet <> 1 then
    raise exception 'idx_user_addresses_user_id olusmadi ya da gecersiz/kismi/tekil/yanlis kolon (gecerli: % / 1)', v_adet;
  end if;
end $$;

commit;
