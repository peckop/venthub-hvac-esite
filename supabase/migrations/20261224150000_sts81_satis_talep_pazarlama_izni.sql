-- STS-81 · satis_talep: pazarlama izni saklama kolonları (pazarlama_izni, _at, _metin_surumu, _dil, _geri_alindi_at)
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NİÇİN
-- ═════════════════════════════════════════════════════════════════════════════
-- Siteden gelen talep misafir de olabilir: oturum ve kimlik yoktur. Üye iletişim izni defteri (kullanici_riza) üye kimliğine bağlı olduğundan
-- misafirin pazarlama izni orada tutulamaz. İzin kanıtı (verildi mi, ne zaman, hangi metin sürümüyle, hangi dilde, geri alındı mı)
-- talebin KENDİ satırında saklanır.
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NE YAPAR (yalnız bunlar; RLS, politika, grant ve mevcut hiçbir fonksiyon DEĞİŞMEZ)
-- ═════════════════════════════════════════════════════════════════════════════
--  1) public.satis_talep'e beş kolon ekler (add column if not exists):
--       pazarlama_izni                boolean     not null default false
--       pazarlama_izni_at             timestamptz null
--       pazarlama_izni_metin_surumu   text        null
--       pazarlama_izni_dil            text        null
--       pazarlama_izni_geri_alindi_at timestamptz null
--     Mevcut satırlar default false ile geçerli kalır (backfill yok).
--  2) Üç isimli CHECK (NOT VALID eklenir, aynı işlemde doğrulanır):
--       satis_talep_pazarlama_izni_kanit_ck   üç geçerli hâl, başka kombinasyon reddedilir:
--          (a) izin true: zaman, sürüm ve dil dolu; geri alınma zamanı null
--          (b) izin false ve geri alınmış: zaman, sürüm, dil ve geri alınma zamanı dolu; geri alınma >= verilme
--          (c) izin false ve hiç verilmemiş: dördü de null
--       satis_talep_pazarlama_izni_surum_ck   sürüm biçimi YYYY-MM-DD (^[0-9]{4}-[0-9]{2}-[0-9]{2}$) ya da null
--       satis_talep_pazarlama_izni_dil_ck     dil null ya da 'tr' / 'en'
--  3) Kolon yorumları: yazım yalnız uç; izin kanıtı talep satırıyla birlikte saklanır ve silinir.
--
-- Tablo düzeyi yetki ve RESTRICTIVE yazma yasağı yeni kolonları zaten kapsar; bu migration yetkiye dokunmaz.
-- Bu migration TEK BAŞINA davranış değiştirmez: kolonu yazan uç ayrı iştir.
--
-- İDEMPOTENT: kolonlar `if not exists`, kısıtlar pg_constraint'te varlık kontrolüyle eklenir; ikinci uygulama hatasızdır.
--
-- GERİ ALMA: scripts/db/geri-alma/20261224150000_sts81_satis_talep_pazarlama_izni.geri-al.sql
--            (izni true olan ya da geri alınmış satır varsa onaysız reddeder; kolon silinince izin kanıtı kaybolur).
--
-- DOĞRULAMA (merge sonrası, salt okuma):
--   select column_name, data_type, is_nullable from information_schema.columns
--    where table_schema = 'public' and table_name = 'satis_talep' and column_name like 'pazarlama_izni%';          → 5 satır
--   select conname, convalidated from pg_constraint where conname like 'satis_talep_pazarlama_izni%';              → 3 satır, convalidated = true
--   select count(*) from public.satis_talep where pazarlama_izni or pazarlama_izni_geri_alindi_at is not null;     → 0 (uç henüz yazmıyor)
--
-- Uygulama sonrası şema tabanı ve src/types/database.types.ts yeniden üretilir (INV-TABAN-TAZE-1, INV-TIP-DRIFT-1).

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- ───────── 1) kolonlar ─────────
alter table public.satis_talep add column if not exists pazarlama_izni boolean not null default false;
alter table public.satis_talep add column if not exists pazarlama_izni_at timestamptz;
alter table public.satis_talep add column if not exists pazarlama_izni_metin_surumu text;
alter table public.satis_talep add column if not exists pazarlama_izni_dil text;
alter table public.satis_talep add column if not exists pazarlama_izni_geri_alindi_at timestamptz;

comment on column public.satis_talep.pazarlama_izni is
  'Pazarlama iletişimi izni; varsayılan false. Yazım yalnız uç (service_role). İzin kanıtı talep satırıyla birlikte saklanır ve silinir. STS-81.';
comment on column public.satis_talep.pazarlama_izni_at is
  'İznin verildiği an; izin verilmişse (sonradan geri alınmış olsa da) dolu, hiç verilmemişse null. Yazım yalnız uç. STS-81.';
comment on column public.satis_talep.pazarlama_izni_metin_surumu is
  'Onaylanan izin metninin sürümü (YYYY-MM-DD); izin verilmişse (geri alınmış olsa da) dolu, hiç verilmemişse null. Yazım yalnız uç. STS-81.';
comment on column public.satis_talep.pazarlama_izni_dil is
  'İzin metninin gösterildiği dil (tr ya da en); izin verilmişse (geri alınmış olsa da) dolu, hiç verilmemişse null. Yazım yalnız uç. STS-81.';
comment on column public.satis_talep.pazarlama_izni_geri_alindi_at is
  'İznin geri alındığı an; yalnız izin false iken dolu; verilme zamanı, sürüm ve dil geri alınmış kayıtta da kalır. Yazım yalnız uç. STS-81.';

-- ───────── 2) kısıtlar (NOT VALID eklenir, sonra doğrulanır) ─────────
do $c$
begin
  if not exists (select 1 from pg_constraint where conname = 'satis_talep_pazarlama_izni_kanit_ck' and conrelid = 'public.satis_talep'::regclass) then
    alter table public.satis_talep add constraint satis_talep_pazarlama_izni_kanit_ck
      check (
        (pazarlama_izni and pazarlama_izni_at is not null and pazarlama_izni_metin_surumu is not null and pazarlama_izni_dil is not null and pazarlama_izni_geri_alindi_at is null)
        or (not pazarlama_izni and pazarlama_izni_at is not null and pazarlama_izni_metin_surumu is not null and pazarlama_izni_dil is not null and pazarlama_izni_geri_alindi_at is not null and pazarlama_izni_geri_alindi_at >= pazarlama_izni_at)
        or (not pazarlama_izni and pazarlama_izni_at is null and pazarlama_izni_metin_surumu is null and pazarlama_izni_dil is null and pazarlama_izni_geri_alindi_at is null)
      ) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'satis_talep_pazarlama_izni_surum_ck' and conrelid = 'public.satis_talep'::regclass) then
    alter table public.satis_talep add constraint satis_talep_pazarlama_izni_surum_ck
      check (pazarlama_izni_metin_surumu is null or pazarlama_izni_metin_surumu ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'satis_talep_pazarlama_izni_dil_ck' and conrelid = 'public.satis_talep'::regclass) then
    alter table public.satis_talep add constraint satis_talep_pazarlama_izni_dil_ck
      check (pazarlama_izni_dil is null or pazarlama_izni_dil in ('tr', 'en')) not valid;
  end if;
end
$c$;

alter table public.satis_talep validate constraint satis_talep_pazarlama_izni_kanit_ck;
alter table public.satis_talep validate constraint satis_talep_pazarlama_izni_surum_ck;
alter table public.satis_talep validate constraint satis_talep_pazarlama_izni_dil_ck;

commit;
