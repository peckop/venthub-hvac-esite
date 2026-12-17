-- KTL-161 geri alma. ⚠VERİ KAYBI: kart_ozeti_tr/en, guncelleme_tarihi, tarih_gizli kolonlarındaki veriler silinir.
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

do $geri$
declare
  v_def text;
  v_bas int;
  v_son int;
begin
  v_def := pg_get_functiondef(to_regprocedure('public.katalog_tablo_kurali(text)'));
  v_bas := position($s$('icerik_yazi', 'kod',$s$ in v_def);
  v_son := position($s$('vitrin_ayari', '', '',$s$ in v_def);
  if v_bas > 0 and v_son > v_bas then
    execute left(v_def, v_bas - 1) || substr(v_def, v_son);
  end if;
  v_def := pg_get_functiondef(to_regprocedure('public.katalog_satir_dogrula(text, jsonb, jsonb)'));
  execute replace(v_def, $s$when 'icerik_yazi' then array['slug_tr', 'slug_en'] $s$, '');
end
$geri$;

revoke all on function public.katalog_tablo_kurali(text) from public, anon, authenticated, service_role;

alter table public.icerik_yazi
  drop column if exists kart_ozeti_tr,
  drop column if exists kart_ozeti_en,
  drop column if exists guncelleme_tarihi,
  drop column if exists tarih_gizli;

commit;
