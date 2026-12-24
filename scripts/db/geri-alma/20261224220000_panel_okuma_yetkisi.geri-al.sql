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

do $$
declare
  t text;
begin
  foreach t in array array[
    'katalog_model', 'katalog_aile', 'katalog_marka', 'katalog_ozellik', 'katalog_ozellik_grup', 'katalog_ozellik_deger',
    'vitrin_ayari', 'katalog_model_gorsel', 'katalog_model_stok', 'katalog_model_fiyat', 'katalog_fiyat_listesi'
  ] loop
    execute format('drop policy if exists %I on public.%I', t || '_okuma_yonetici', t);
  end loop;
end
$$;

commit;
