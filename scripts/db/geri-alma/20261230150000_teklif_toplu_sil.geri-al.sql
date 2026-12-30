-- STS-166 geri alma: quote_toplu_sil işlevi düşer. Tablo ya da veri değişikliği yoktur.
-- ⚠ Silinmiş tekliflerin kendisi GERİ GELMEZ (silme geri alınamaz); işlevi düşürmek yalnız yeni silmeleri durdurur. Silinenlerin kimlikleri admin_audit_log'da
--   (table_name = 'venthub_quotes', action = 'quote_delete') kalır; denetim satırları silinmez.
-- ⚠ public._migration_ledger satırı silinmez: CI migration'ı kendiliğinden yeniden uygulamaz; yeniden uygulama elle ve onayla yapılır.
-- Elle koşulur (CI uygulamaz). Önce panelin toplu silme eylemi (varsa) geri alınır; işlev yokken eylem hata döner.
set lock_timeout = '5s';
set statement_timeout = '60s';
begin;

drop function if exists public.quote_toplu_sil(uuid[]);

commit;
