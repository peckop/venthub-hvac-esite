-- ALT-399 geri alma — 20261224130000_kullanici_riza.sql. ELLE, tek işlem.
--
-- NE GERİ ALINIR: riza_ver, riza_geri_al, riza_durumum işlevleri düşer; kullanici_riza tablosu (indeks, kısıtlar, kimlik dizisi, RLS ile birlikte) düşer.
-- ⚠VERİ: tablo düşünce TÜM rıza kanıt kayıtları SİLİNİR (kim, ne zaman, hangi metin sürümü). Bu bir KVKK ispat defteridir: önce yedek alınır ve saklanır:
--     select id, tenant_id, user_id, tur, verildi_at, geri_alindi_at, metin_surumu, metin_hash, kaynak from public.kullanici_riza order by id;
-- Hesabım > Bilgilerim > İletişim izinleri (apps/site/lib/hesap/izin.ts) bu işlevleri çağırır: önce o kod geri alınır ya da bölüm "okunamadı" der.
-- Sepet hatırlatma e-postası gönderen bir uç canlıdaysa (bu PR'da yok) önce o durdurulur: defter olmadan rıza doğrulanamaz.
-- Uygulama sonrası şema tabanı yeniden üretilir (INV-TABAN-TAZE-1: sema-tabani-uret.yml); tip dosyasından kullanici_riza ve üç işlev çıkar.
-- service_role için kaldırılan yazma yetkileri tabloyla birlikte yok olur (ayrıca geri verilecek bir şey yoktur).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

drop function if exists public.riza_ver(text, text, text, text);
drop function if exists public.riza_geri_al(text);
drop function if exists public.riza_durumum();
drop table if exists public.kullanici_riza;

commit;
