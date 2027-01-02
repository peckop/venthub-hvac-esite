-- ALT-435 geri alma — 20261224234000_katalog_urun_yaz_m2.sql. ELLE, tek işlem. Veri değişikliği yok: yalnız iki işlev kalkar.
-- Panel ürün ekranları bu işlevlere bağlandıktan sonra geri alınırsa ekran yazımı başarısız olur (okuma etkilenmez); önce ekran kapatılır.
begin;
drop function if exists public.katalog_urun_ekle(uuid, jsonb);
drop function if exists public.katalog_urun_guncelle(uuid, uuid, jsonb, text);
commit;
