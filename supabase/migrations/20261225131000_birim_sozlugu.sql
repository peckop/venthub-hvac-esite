-- ALT-442 Dalga B2: ölçü birimi sözlüğü (K-6) + kullanım sayacı görünümü.
-- KAYNAK/CETVEL: docs/standards/migration-safety-standard.md, rls-yetki-karari-standard.md; plan altyapi-panel-tek-migration-plani-2026-12-25.md (B2, OPS kabul 25 Aralık).
-- KAPSAM: yalnız SÖZLÜK tablosu + okuma. Ürün başına birim kolonu (U-5/U-14) AYRI karardır; bu yüzden sayaç görünümü bugün 0 döner (kullanım kaynağı yok).
--   Sözlük BOŞ gelir (içerik kararı Ürün'ün; seed uydurulmaz). Yazma yolu bu migration'da YOK (anon/authenticated yazma grant'i yok); doldurma ayrı işlev işidir.
-- TASARIM: PK (tenant_id, kod); kod küçük harf/rakam/alt çizgi (ör. adet, m2); tam_sayi: bu birimde adet kesirli olamaz; pasif: yeni üründe seçilmez, eski kayıt bozulmaz.
--   Denetim: denetim_izi_yaz() DML tetiği (satır kimliği için id kolonu).
-- OKUMA: yönetici politikası (is_admin_user + panel_yonetici_kiracisi); sayaç görünümü security_invoker: tablo politikası aynen uygulanır (başka kiracının sayacı görünmez).
-- GERİ ALMA: scripts/db/geri-alma/20261225131000_birim_sozlugu.geri-al.sql
-- TİP/TABAN: yeni tablo ve görünüm tipe girer (supabase:gen), şema tabanı yenilenir.
-- ⚠ MIGRATION İÇERİR: prod'a otomatik uygulanır; yalnız Recep onayıyla birleşir.
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

create table if not exists public.birim_sozlugu (
  id uuid not null default gen_random_uuid(),
  tenant_id uuid not null,
  kod text not null,
  ad_tr text not null,
  ad_en text,
  tam_sayi boolean not null default false,
  pasif boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint birim_sozlugu_pk primary key (tenant_id, kod),
  constraint birim_sozlugu_id_uq unique (id),
  constraint birim_sozlugu_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint birim_sozlugu_kod_ck check (kod ~ '^[a-z][a-z0-9_]{0,15}$'),
  constraint birim_sozlugu_ad_ck check (ad_tr ~ '[^[:space:]]' and char_length(ad_tr) <= 80 and (ad_en is null or (ad_en ~ '[^[:space:]]' and char_length(ad_en) <= 80)))
);
comment on table public.birim_sozlugu is
  'Ölçü birimi sözlüğü. Yalnız yönetici okur; yazma yolu yok (ayrı işlev). Ürün başına birim kolonu ayrı karar (U-5/U-14). ALT-442 B2.';

alter table public.birim_sozlugu enable row level security;
revoke all on table public.birim_sozlugu from public, anon, authenticated;
revoke truncate on table public.birim_sozlugu from service_role; -- TRUNCATE satır tetiği ateşlemez: denetimsiz boşaltma yolu kapanır
grant select on table public.birim_sozlugu to authenticated;

drop policy if exists birim_sozlugu_okuma_yonetici on public.birim_sozlugu;
create policy birim_sozlugu_okuma_yonetici on public.birim_sozlugu for select to authenticated
  using ((select public.is_admin_user()) and tenant_id = (select public.panel_yonetici_kiracisi()));

drop trigger if exists birim_sozlugu_updated_at_tg on public.birim_sozlugu;
create trigger birim_sozlugu_updated_at_tg before update on public.birim_sozlugu
  for each row execute function public.set_updated_at();

drop trigger if exists denetim_izi_birim_sozlugu on public.birim_sozlugu;
create trigger denetim_izi_birim_sozlugu
  after insert or update or delete on public.birim_sozlugu
  for each row execute function public.denetim_izi_yaz();

-- Kullanım sayacı: ürün başına birim kolonu gelene kadar 0 (kaynak yok). Kolon gelince bu görünüm yeniden tanımlanır (create or replace).
create or replace view public.birim_sozlugu_kullanim with (security_invoker = true) as
  select b.tenant_id, b.kod, 0::bigint as kullanim_sayisi
    from public.birim_sozlugu b;
comment on view public.birim_sozlugu_kullanim is
  'Birim kullanım sayacı. Ürün birim kolonu gelene kadar 0 (kaynak yok). security_invoker: birim_sozlugu politikası uygulanır. ALT-442 B2.';
revoke all on public.birim_sozlugu_kullanim from public, anon, authenticated, service_role;
grant select on public.birim_sozlugu_kullanim to authenticated, service_role;

commit;
