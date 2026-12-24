-- STS-81 · satis_talep: pazarlama izni saklama kolonları (pazarlama_izni, pazarlama_izni_at, pazarlama_izni_metin_surumu)
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NİÇİN
-- ═════════════════════════════════════════════════════════════════════════════
-- Siteden gelen talep misafir de olabilir: oturum ve kimlik yoktur. Üye iletişim izni defteri (kullanici_riza) üye kimliğine bağlı olduğundan
-- misafirin pazarlama izni orada tutulamaz. İzin kanıtı (verildi mi, ne zaman, hangi metin sürümüyle) talebin KENDİ satırında saklanır.
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NE YAPAR (yalnız bunlar; RLS, politika, grant ve mevcut hiçbir fonksiyon DEĞİŞMEZ)
-- ═════════════════════════════════════════════════════════════════════════════
--  1) public.satis_talep'e üç kolon ekler (add column if not exists):
--       pazarlama_izni               boolean     not null default false
--       pazarlama_izni_at            timestamptz null
--       pazarlama_izni_metin_surumu  text        null
--     Mevcut satırlar default false ile geçerli kalır (backfill yok).
--  2) İki isimli CHECK (NOT VALID eklenir, aynı işlemde doğrulanır):
--       satis_talep_pazarlama_izni_kanit_ck   izin true ise zaman VE sürüm dolu; izin false ise ikisi null
--       satis_talep_pazarlama_izni_surum_ck   sürüm biçimi YYYY-MM-DD (^[0-9]{4}-[0-9]{2}-[0-9]{2}$) ya da null
--  3) Kolon yorumları: yazım yalnız uç; izin kanıtı talep satırıyla birlikte saklanır ve silinir.
--
-- Tablo düzeyi yetki ve RESTRICTIVE yazma yasağı yeni kolonları zaten kapsar; bu migration yetkiye dokunmaz.
-- Bu migration TEK BAŞINA davranış değiştirmez: kolonu yazan uç ayrı iştir.
--
-- İDEMPOTENT: kolonlar `if not exists`, kısıtlar pg_constraint'te varlık kontrolüyle eklenir; ikinci uygulama hatasızdır.
--
-- GERİ ALMA: scripts/db/geri-alma/20261224150000_sts81_satis_talep_pazarlama_izni.geri-al.sql
--            (izni true olan satır varsa onaysız reddeder; kolon silinince izin kanıtı kaybolur).
--
-- DOĞRULAMA (merge sonrası, salt okuma):
--   select column_name, data_type, is_nullable from information_schema.columns
--    where table_schema = 'public' and table_name = 'satis_talep' and column_name like 'pazarlama_izni%';          → 3 satır
--   select conname, convalidated from pg_constraint where conname like 'satis_talep_pazarlama_izni%';              → 2 satır, convalidated = true
--   select count(*) from public.satis_talep where pazarlama_izni;                                                  → 0 (uç henüz yazmıyor)
--
-- Uygulama sonrası şema tabanı ve src/types/database.types.ts yeniden üretilir (INV-TABAN-TAZE-1, INV-TIP-DRIFT-1).

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- ───────── 1) kolonlar ─────────
alter table public.satis_talep add column if not exists pazarlama_izni boolean not null default false;
alter table public.satis_talep add column if not exists pazarlama_izni_at timestamptz;
alter table public.satis_talep add column if not exists pazarlama_izni_metin_surumu text;

comment on column public.satis_talep.pazarlama_izni is
  'Pazarlama iletişimi izni; varsayılan false. Yazım yalnız uç (service_role). İzin kanıtı talep satırıyla birlikte saklanır ve silinir. STS-81.';
comment on column public.satis_talep.pazarlama_izni_at is
  'İznin verildiği an; izin true iken dolu, false iken null. Yazım yalnız uç. STS-81.';
comment on column public.satis_talep.pazarlama_izni_metin_surumu is
  'Onaylanan izin metninin sürümü (YYYY-MM-DD); izin true iken dolu, false iken null. Yazım yalnız uç. STS-81.';

-- ───────── 2) kısıtlar (NOT VALID eklenir, sonra doğrulanır) ─────────
do $c$
begin
  if not exists (select 1 from pg_constraint where conname = 'satis_talep_pazarlama_izni_kanit_ck' and conrelid = 'public.satis_talep'::regclass) then
    alter table public.satis_talep add constraint satis_talep_pazarlama_izni_kanit_ck
      check (
        (pazarlama_izni and pazarlama_izni_at is not null and pazarlama_izni_metin_surumu is not null)
        or (not pazarlama_izni and pazarlama_izni_at is null and pazarlama_izni_metin_surumu is null)
      ) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'satis_talep_pazarlama_izni_surum_ck' and conrelid = 'public.satis_talep'::regclass) then
    alter table public.satis_talep add constraint satis_talep_pazarlama_izni_surum_ck
      check (pazarlama_izni_metin_surumu is null or pazarlama_izni_metin_surumu ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$') not valid;
  end if;
end
$c$;

alter table public.satis_talep validate constraint satis_talep_pazarlama_izni_kanit_ck;
alter table public.satis_talep validate constraint satis_talep_pazarlama_izni_surum_ck;

commit;
