-- ALT-444 D3 geri alma: iade_gecis işlevini düşürür. Veri değişikliği yok; yazılmış denetim satırları (admin_audit_log) KALIR.
set lock_timeout = '5s';
begin;
drop function if exists public.iade_gecis(uuid, text, text, timestamptz);
commit;
