-- ALT-442 Dalga B1: ürün ilişkisi tablosu (K-5): aksesuar, zorunlu, alternatif, yedek, uyumsuz.
-- KAYNAK/CETVEL: docs/standards/migration-safety-standard.md, rls-yetki-karari-standard.md; plan altyapi-panel-tek-migration-plani-2026-12-25.md (B1, OPS kabul 25 Aralık).
-- KAPSAM: yalnız TABLO + okuma. Yazma yolu bu migration'da YOK (anon/authenticated yazma grant'i yok); panel yazımı ayrı işlev işidir (Ürün isteğiyle, URN-383).
--   Tablo, katalog_yukle'nin tablo kuralı listesine (katalog_tablo_kurali) bilerek GİRMEZ: katalog paketi bu ilişkiyi yüklemez.
-- TASARIM: iki model de AYNI kiracıda olmak zorunda: bileşik yabancı anahtar (tenant_id, kaynak_model_id) ve (tenant_id, hedef_model_id) → katalog_model (tenant_id, id);
--   başka kiracının modeline bağlanmak yapısal olarak imkansız (kural 12). PK (kaynak, hedef, tur): aynı çift farklı türde bağlanabilir, aynı türde tek kez.
--   Denetim: denetim_izi_yaz() DML tetiği (satır kimliği için id kolonu).
-- OKUMA: yönetici politikası (is_admin_user + panel_yonetici_kiracisi, katalog_*_okuma_yonetici kalıbı); anon ve müşteri okuyamaz.
-- NOT (yazma işlevi yazılırken): ekleyen değeri gövdeden alınmaz, auth.uid() ile doldurulur (tablo ekleyen için FK taşımaz); 'uyumsuz' ile diğer türlerin aynı çiftte birlikteliği işlevde reddedilir (tablo kısıtı değil).
-- GERİ ALMA: scripts/db/geri-alma/20261225130000_katalog_model_iliski.geri-al.sql
-- TİP/TABAN: yeni tablo tipe girer (supabase:gen), şema tabanı yenilenir; Ürün'e önceden haber verildi.
-- ⚠ MIGRATION İÇERİR: prod'a otomatik uygulanır; yalnız Recep onayıyla birleşir.
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

create table if not exists public.katalog_model_iliski (
  id uuid not null default gen_random_uuid(),
  tenant_id uuid not null,
  kaynak_model_id uuid not null,
  hedef_model_id uuid not null,
  tur text not null,
  sira integer not null default 0,
  ekleyen uuid,
  zaman timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint katalog_model_iliski_pk primary key (tenant_id, kaynak_model_id, hedef_model_id, tur),
  constraint katalog_model_iliski_id_uq unique (id),
  constraint katalog_model_iliski_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint katalog_model_iliski_kaynak_fk foreign key (tenant_id, kaynak_model_id) references public.katalog_model (tenant_id, id),
  constraint katalog_model_iliski_hedef_fk foreign key (tenant_id, hedef_model_id) references public.katalog_model (tenant_id, id),
  constraint katalog_model_iliski_tur_ck check (tur in ('aksesuar', 'zorunlu', 'alternatif', 'yedek', 'uyumsuz')),
  constraint katalog_model_iliski_kendi_ck check (kaynak_model_id <> hedef_model_id),
  constraint katalog_model_iliski_sira_ck check (sira >= 0)
);
comment on table public.katalog_model_iliski is
  'Ürün ilişkisi (aksesuar, zorunlu, alternatif, yedek, uyumsuz). Yalnız yönetici okur; yazma yolu yok (ayrı işlev). ALT-442 B1.';
create index if not exists katalog_model_iliski_hedef_idx on public.katalog_model_iliski (tenant_id, hedef_model_id);

alter table public.katalog_model_iliski enable row level security;
revoke all on table public.katalog_model_iliski from public, anon, authenticated;
revoke truncate on table public.katalog_model_iliski from service_role; -- TRUNCATE satır tetiği ateşlemez: denetimsiz boşaltma yolu kapanır
grant select on table public.katalog_model_iliski to authenticated;

drop policy if exists katalog_model_iliski_okuma_yonetici on public.katalog_model_iliski;
create policy katalog_model_iliski_okuma_yonetici on public.katalog_model_iliski for select to authenticated
  using ((select public.is_admin_user()) and tenant_id = (select public.panel_yonetici_kiracisi()));

drop trigger if exists katalog_model_iliski_updated_at_tg on public.katalog_model_iliski;
create trigger katalog_model_iliski_updated_at_tg before update on public.katalog_model_iliski
  for each row execute function public.set_updated_at();

drop trigger if exists denetim_izi_katalog_model_iliski on public.katalog_model_iliski;
create trigger denetim_izi_katalog_model_iliski
  after insert or update or delete on public.katalog_model_iliski
  for each row execute function public.denetim_izi_yaz();

commit;
