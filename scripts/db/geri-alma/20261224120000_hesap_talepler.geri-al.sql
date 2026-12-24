-- ALT-392 geri alma — 20261224120000_hesap_talepler.sql. ELLE, tek işlem.
--
-- NE GERİ ALINIR: hesap_taleplerim() fonksiyonu düşer; satis_talep_kullanici_zaman_idx indeksi düşer; satis_talep.kullanici_id kolonu düşer.
-- Tablo politikaları ve grant'leri bu migration'da değişmediği için geri alınacak bir şey yoktur.
-- ⚠VERİ: kolon düşünce talep-kullanıcı bağı SİLİNİR (talep satırlarının kendisi kalır). PR-B yazıcısı (kullanici_id'yi dolduran Edge ucu) canlıdaysa
--   ÖNCE o geri alınır; yoksa yazıcı 42703 (kolon yok) ile talep kaydını kaybettirir. Yedek (isteğe bağlı):
--     select id, kullanici_id from public.satis_talep where kullanici_id is not null;
-- Hesabım > Gönderdiğim talepler okuması (apps/site/lib/hesap/talepler.ts) bu fonksiyonu çağırır: önce o kod geri alınır ya da sekme "okunamadı" der.
-- Uygulama sonrası şema tabanı yeniden üretilir (INV-TABAN-TAZE-1: sema-tabani-uret.yml); tip dosyasından kullanici_id ve hesap_taleplerim çıkar.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

drop function if exists public.hesap_taleplerim();
drop index if exists public.satis_talep_kullanici_zaman_idx;
alter table public.satis_talep drop column if exists kullanici_id;

commit;
