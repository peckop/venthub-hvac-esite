-- Geri alma: 20261225100000_firma_ayar_denetim_izi.sql
-- Elle koşulur (CI uygulamaz). Denetim satırları (admin_audit_log) SİLİNMEZ; yalnız tetik ve iki işlev kalkar.
-- Güvenlik gevşetir (firma ayarı yazımı denetimsiz kalır): yalnız Recep onayıyla ve gerekçeyle.
set lock_timeout = '5s';
set statement_timeout = '60s';

drop trigger if exists denetim_izi_firma_ayar on public.firma_ayar;
drop function if exists public.firma_ayar_denetim_yaz();
drop function if exists public.firma_ayar_denetim_maskele(text, jsonb);
