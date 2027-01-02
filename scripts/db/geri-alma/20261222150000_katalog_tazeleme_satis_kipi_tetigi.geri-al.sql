-- ALT-357 GERİ ALMA — 20261222150000_katalog_tazeleme_satis_kipi_tetigi.sql'i geri alır.
--
-- NE YAPAR: site_settings üzerindeki üç kuyruk tetiğini kaldırır ve katalog_tazeleme_kuyrukla() gövdesini 20261216110000'daki hâline döndürür
-- (tenant_id yalnız satırdan okunur). Eski sitenin tetikleri (on_site_settings_satis_kipi_*) bu migration'a ait DEĞİLDİR, dokunulmaz.
-- VERİ: kuyrukta site_settings satırı kalmış olabilir; boşaltıcı onları `eslesme-yok` ile geçici hata sayıp 24 saat yeniden dener, sonra düşürür.
-- Hemen temizlemek için (isteğe bağlı, onaylı): delete from public.katalog_tazeleme_kuyrugu where tablo = 'site_settings';
-- ETKİ: satış kipi değişince vitrin yeniden 24 saatlik önbellek süresine bağlı kalır (satis-kipi etiketi tazelenmez).

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

drop trigger if exists katalog_tazeleme_kuyrugu_ekle_tg on public.site_settings;
drop trigger if exists katalog_tazeleme_kuyrugu_guncelle_tg on public.site_settings;
drop trigger if exists katalog_tazeleme_kuyrugu_ayar_sil_tg on public.site_settings;

create or replace function public.katalog_tazeleme_kuyrukla()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $f$
declare
  v_eski jsonb;
  v_yeni jsonb;
  v_ref  jsonb;
begin
  if tg_op = 'INSERT' then
    v_eski := null;
    v_yeni := to_jsonb(new);
  elsif tg_op = 'DELETE' then
    v_eski := to_jsonb(old);
    v_yeni := null;
  else
    v_eski := to_jsonb(old);
    v_yeni := to_jsonb(new);
  end if;
  v_ref := coalesce(v_yeni, v_eski);

  insert into public.katalog_tazeleme_kuyrugu as k (tenant_id, tablo, kayit_id, eski_kayit, yeni_kayit)
  values ((v_ref ->> 'tenant_id')::uuid, tg_table_name::text, (v_ref ->> 'id')::uuid, v_eski, v_yeni)
  on conflict (tenant_id, tablo, kayit_id) do update
    set surum                 = k.surum + 1,
        durum                 = 'bekliyor',
        deneme                = 0,
        son_zaman             = clock_timestamp(),
        sonraki_deneme_zamani = null,
        son_hata              = null,
        ilk_zaman             = case when k.durum = 'bekliyor' then k.ilk_zaman else clock_timestamp() end,
        yeni_kayit            = excluded.yeni_kayit,
        eski_kayit            = case
                                  when excluded.yeni_kayit is null and k.eski_kayit is null and k.gonderim_zamani is not null
                                    then k.yeni_kayit
                                  else k.eski_kayit
                                end;
  return null;
end;
$f$;

revoke all on function public.katalog_tazeleme_kuyrukla() from public, anon, authenticated, service_role;

commit;
