-- STS-109 · order_notes.is_internal varsayılanı true olur (yönetici notu varsayılan olarak iç nottur)
--
-- NİÇİN (cetvel: migration-safety-standard.md, data-governance): sipariş notu yazan iki panel yeri alanı hiç göndermiyor ve kolon varsayılanı false;
-- iç/dış ayrımı politikada (`NOT is_internal`) yapıldığı için varsayılan "dış" olmamalı. Varsayılan true olunca alanı göndermeyen yazım iç not olur,
-- müşteriye görünür not yalnız açıkça `is_internal = false` yazılarak oluşur.
-- ÖLÇÜM (25 Aralık, depo + canlı salt okuma): order_notes'a yazan yerler: iki panel yazımı (alan yok) ve release-expired-reservations Edge (is_internal: true verir);
--   başka yazım yolu (RPC, tetik, başka Edge, apps/site) yok; anonimleştirme yalnız UPDATE. Canlıda satır sayısı 0 (birleşmeden hemen önce yeniden sayılır).
-- ETKİ: yalnız yeni satırların varsayılanı; mevcut satırlara dokunmaz (metadata düzeyi, tablo yeniden yazılmaz). Politika, kolon tipi ve izinler değişmez.
-- order_attachments.is_internal aynı kusurlu varsayılana (false) ve aynı `NOT is_internal` politikasına sahip; bugün alanı göndermeden yazan kod yok, ama aynı kapı kapatılır.
-- İDEMPOTENT: `set default` tekrar koşulabilir.
-- GERİ ALMA: scripts/db/geri-alma/20261225080000_order_notes_ic_varsayilan.geri-al.sql (ELLE).
-- Uygulama sonrası şema tabanı yeniden üretilir (INV-TABAN-TAZE-1).
-- ⛔ Kural 13: migration'lı PR yalnız Recep onayıyla birleşir.
set lock_timeout = '5s';
set statement_timeout = '60s';
begin;
alter table public.order_notes alter column is_internal set default true;
alter table public.order_attachments alter column is_internal set default true;
commit;
