-- Geri alma: 20261225110000_panel_iade_kupon_okuma.sql
-- Elle koşulur (CI uygulamaz). Üç okuma işlevi düşer; veri ve tablolar değişmez. Panel iade/kupon geçmişi ekranları bu işlevlere bağlanmışsa önce onlar geri alınır.
set lock_timeout = '5s';
set statement_timeout = '60s';

drop function if exists public.admin_iade_listesi(text, integer, integer);
drop function if exists public.admin_iade_detay(uuid);
drop function if exists public.admin_kupon_gecmisi(text, integer, integer);
