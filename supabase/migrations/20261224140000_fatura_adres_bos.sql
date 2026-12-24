-- squawk-ignore-file ban-drop-not-null
-- ban-drop-not-null gerekçesi: tablo canlıda 0 satır, istemci kodu ölçüldü (null güvenli hâle getirildi), görünüm/politika/CHECK bu kolonlara bakmıyor.
-- ALT-400 · user_invoice_profiles fatura adresi kolonları (address_line, district, city) boş olabilir: NOT NULL kalkar
--
-- NİÇİN (cetvel: docs/standards/migration-safety-standard.md): yeni sitede fatura adresi prototipte ödeme adımında sorulur; Hesabım > Fatura
-- bilgisi formu adres alanlarını zorunlu tutmaz. Üç kolon NOT NULL kaldığı sürece adressiz bir profil yazılamaz.
-- ÖLÇÜM (canlı salt okuma): tablo 0 satır; görünüm, politika, CHECK ve fonksiyon bu üç kolonu kullanmıyor; Edge uçları tabloyu okumuyor.
-- Yalnız `drop not null` (metadata düzeyinde, tablo yeniden yazılmaz, mevcut satırları doğrulamaz): squawk açısından güvenlidir.
-- İDEMPOTENT: kolon zaten nullable ise `drop not null` hata vermez, tekrar koşulabilir.
-- TİP: src/types/database.types.ts user_invoice_profiles Row/Insert/Update üç kolon `string | null` (aynı dalda).
--
-- GERİ ALMA: scripts/db/geri-alma/20261224140000_fatura_adres_bos.geri-al.sql (ELLE; önce null satır sayımı, sıfır değilse SET NOT NULL başarısız olur).
-- Uygulama sonrası şema tabanı yeniden üretilir (INV-TABAN-TAZE-1: sema-tabani-uret.yml).
set lock_timeout = '5s';
set statement_timeout = '60s';
begin;
alter table public.user_invoice_profiles alter column address_line drop not null;
alter table public.user_invoice_profiles alter column district drop not null;
alter table public.user_invoice_profiles alter column city drop not null;
commit;
