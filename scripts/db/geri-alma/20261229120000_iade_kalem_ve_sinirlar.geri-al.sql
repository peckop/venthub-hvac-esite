-- ALT-410 geri alma: iade kalemi/miktarı kolonları, kalem başına / kalemsiz sipariş başına tek açık talep indeksleri, sınır tetiği ve işlevleri düşer; authenticated'ın tablo düzeyi INSERT/UPDATE yetkisi
-- (iade_no dahil) geri verilir.
-- ⚠ order_item_id ve quantity verisi KAYBOLUR (kolonlar düşer). Geri almadan önce dışa al: select id, order_item_id, quantity from public.venthub_returns where order_item_id is not null;
-- ⚠ public._migration_ledger satırı silinmez: CI migration'ı kendiliğinden yeniden uygulamaz; yeniden uygulama elle ve onayla yapılır.
-- Elle koşulur (CI uygulamaz). Önce iade kalemini yazan/okuyan uygulama kodu geri alınır.
set lock_timeout = '5s';
set statement_timeout = '60s';
begin;

drop trigger if exists iade_talep_sinirlari on public.venthub_returns;
drop function if exists public.iade_talep_sinirlari();

drop index if exists public.uq_venthub_returns_kalem_acik;
drop index if exists public.uq_venthub_returns_siparis_acik_kalemsiz;
drop index if exists public.idx_venthub_returns_order_item_id;

alter table public.venthub_returns drop constraint if exists venthub_returns_kalem_miktar;
alter table public.venthub_returns drop constraint if exists venthub_returns_order_item_id_fkey;
alter table public.venthub_returns drop column if exists order_item_id;
alter table public.venthub_returns drop column if exists quantity;

drop function if exists public.iade_acik_talep_tavani();
drop function if exists public.iade_durumu_acik(text);

-- Önceki yetki durumu (20261224180000/20261225190000 sonrası): tablo düzeyi INSERT/UPDATE (iade_no tetikle korunur), kolon düzeyi SELECT dokunulmaz.
grant insert, update on table public.venthub_returns to authenticated;

commit;
