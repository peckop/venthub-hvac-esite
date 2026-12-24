-- ALT-400 geri alma — 20261224140000_fatura_adres_bos.sql. ELLE, tek işlem.
--
-- NE GERİ ALINIR: user_invoice_profiles.address_line, district, city yeniden NOT NULL olur.
-- ⚠ÖNCE SAYIM: üç kolonda null (adressiz profil) satır varsa SET NOT NULL 23502 ile BAŞARISIZ olur ve işlem geri sarılır. Sayım:
--     select count(*) from public.user_invoice_profiles where address_line is null or district is null or city is null;
--   Sıfır değilse: o satırlar elle doldurulur ya da silinir (veri kararı, bu dosya otomatik yapmaz), sonra bu dosya koşulur.
-- ⚠UYGULAMA: önce yeni site kodu (null'u kabul eden fatura-profilleri) geri alınmalı; yoksa adressiz profil yazan uç 23502 alır.
-- Tip dosyasında üç kolon `string` olarak geri döner; şema tabanı yeniden üretilir (INV-TABAN-TAZE-1).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.user_invoice_profiles alter column address_line set not null;
alter table public.user_invoice_profiles alter column district set not null;
alter table public.user_invoice_profiles alter column city set not null;

commit;
