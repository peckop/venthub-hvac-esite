-- ALT-430 geri alma — 20261224220000_panel_okuma_yetkisi.sql. ELLE, tek işlem.
--
-- NE GERİ ALINIR: yönetici SELECT politikaları (`*_okuma_yonetici`) kaldırılır; fiyat/liste/stok tablolarından authenticated SELECT yetkisi geri alınır
-- (önceki durum: 0 politika, 0 kolon yetkisi); iki okuma RPC'si düşer. Mevcut `*_okuma_yayinda` politikalarına DOKUNULMADI, geri almada da dokunulmaz.
-- ETKİ: panel okuma ekranları (Ürünler D1a) taslak/arşiv satırı ve fiyat/stok göremez hâle döner; vitrin etkilenmez. Uygulama sonrası şema tabanı yenilenir.
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

drop function if exists public.katalog_panel_model_oku(uuid, uuid);
drop function if exists public.katalog_panel_model_liste(uuid, text, text, text, uuid, boolean, boolean, text, text, integer, integer);

revoke select on table public.katalog_model_fiyat from authenticated;
revoke select on table public.katalog_fiyat_listesi from authenticated;
revoke select on table public.katalog_model_stok from authenticated;

comment on table public.katalog_fiyat_listesi is 'Fiyat listeleri (standart, bayi, kurumsal). Anon ve authenticated için GRANT ve SELECT politikası YOKTUR. ALT-245 M1.';
comment on table public.katalog_model_fiyat is 'Model fiyatı. net kaynaktır, brut türetilir. Anon ve authenticated için GRANT ve SELECT politikası YOKTUR; görünür fiyatın tek yolu vitrin_fiyat (M2). ALT-245 M1.';
comment on table public.katalog_model_stok is 'Yalnız yönetici. Vitrin yalnız RPC üzerinden stokta bool görür (M2). ALT-245 M1.';

drop policy if exists katalog_model_okuma_yonetici on public.katalog_model;
drop policy if exists katalog_aile_okuma_yonetici on public.katalog_aile;
drop policy if exists katalog_marka_okuma_yonetici on public.katalog_marka;
drop policy if exists katalog_ozellik_okuma_yonetici on public.katalog_ozellik;
drop policy if exists katalog_ozellik_grup_okuma_yonetici on public.katalog_ozellik_grup;
drop policy if exists katalog_ozellik_deger_okuma_yonetici on public.katalog_ozellik_deger;
drop policy if exists vitrin_ayari_okuma_yonetici on public.vitrin_ayari;
drop policy if exists katalog_model_gorsel_okuma_yonetici on public.katalog_model_gorsel;
drop policy if exists katalog_model_stok_okuma_yonetici on public.katalog_model_stok;
drop policy if exists katalog_model_fiyat_okuma_yonetici on public.katalog_model_fiyat;
drop policy if exists katalog_fiyat_listesi_okuma_yonetici on public.katalog_fiyat_listesi;

-- Politikalar kalkmadan düşmez (bağımlılık): en sonda.
drop function if exists public.panel_yonetici_kiracisi();

commit;
