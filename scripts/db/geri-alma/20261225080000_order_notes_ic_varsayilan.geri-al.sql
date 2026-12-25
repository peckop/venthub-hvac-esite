-- STS-109 geri alma — 20261225080000_order_notes_ic_varsayilan.sql. ELLE, tek işlem.
--
-- NE GERİ ALINIR: order_notes.is_internal varsayılanı yeniden false olur. Mevcut satırlara dokunulmaz (bu dosya veri değiştirmez).
-- ⚠UYARI: geri alınca alanı göndermeyen yazım yeniden dış (müşteriye görünür) not olur; geri almadan önce o yazım yerlerinin alanı açıkça gönderdiğinden emin ol.
-- Şema tabanı yeniden üretilir (INV-TABAN-TAZE-1).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.order_notes alter column is_internal set default false;
alter table public.order_attachments alter column is_internal set default false;

commit;
