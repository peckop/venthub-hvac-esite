-- ALT-444 D2 geri alma: üç sipariş yazma işlevini düşürür. Veri değişikliği yok; yazılmış denetim satırları (admin_audit_log) KALIR.
set lock_timeout = '5s';
begin;
drop function if exists public.siparis_hazirlaniyor(uuid, text, timestamptz);
drop function if exists public.siparis_teslim_edildi(uuid, text, timestamptz);
drop function if exists public.siparis_iptal_odenmemis(uuid, text, timestamptz);
commit;
