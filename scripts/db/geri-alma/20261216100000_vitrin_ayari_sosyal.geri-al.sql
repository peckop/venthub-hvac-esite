-- KTL-151 geri alma — 20261216100000_vitrin_ayari_sosyal.sql. ELLE, tek işlem.
--
-- NE GERİ ALINIR: vitrin_ayari.sosyal kolonu ve iki CHECK kısıtı düşer, kolon yetkisi kalkar, katalog_tablo_kurali'nde vitrin_ayari panel listesinden `sosyal` çıkar.
-- VERİ: kolondaki değerler GİDER (yeniden yazılabilir; kaynak Mağaza > Site bilgileri ayarıdır). Başka tabloya dokunmaz.
-- ÖN KOŞUL: Ürün tarafı (apps/site) kolonu seçmiyor olmalı; seçerse okuma 42703 verir. Geri almadan önce URN-200 işinin durumuna bakılır.
-- Uygulama sonrası şema tabanı yeniden üretilir (INV-TABAN-TAZE-1): `sema-tabani-uret.yml`.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $on$
begin
  if to_regprocedure('public.katalog_tablo_kurali(text)') is null then raise exception 'katalog_tablo_kurali yok'; end if;
end
$on$;

alter table public.vitrin_ayari drop constraint if exists vitrin_ayari_sosyal_ck;
alter table public.vitrin_ayari drop constraint if exists vitrin_ayari_sosyal_https_ck;
alter table public.vitrin_ayari drop constraint if exists vitrin_ayari_sosyal_nesne_ck;
do $rv$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'vitrin_ayari' and column_name = 'sosyal') then
    revoke select (sosyal) on table public.vitrin_ayari from anon, authenticated;
  end if;
end
$rv$;
alter table public.vitrin_ayari drop column if exists sosyal;

do $geri$
declare
  v_def text := pg_get_functiondef(to_regprocedure('public.katalog_tablo_kurali(text)'));
  v_yeni constant text := '(''vitrin_ayari'', '''', '''', ''garanti_yil,stok_gosterimi,sirket,yasal_deger,durum'', ''kaynak,satis_kipi'')';
  v_eski constant text := '(''vitrin_ayari'', '''', '''', ''garanti_yil,stok_gosterimi,sirket,yasal_deger,durum,sosyal'', ''kaynak,satis_kipi'')';
begin
  if position(v_eski in v_def) = 0 then
    if position(v_yeni in v_def) > 0 then return; end if; -- zaten geri alınmış
    raise exception 'geri alma: vitrin_ayari satırı beklenen biçimde bulunamadı, kural değişmedi';
  end if;
  execute replace(v_def, v_eski, v_yeni);
end
$geri$;

do $guard$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'vitrin_ayari' and column_name = 'sosyal') then
    raise exception 'geri alma bekçisi: sosyal kolonu hâlâ var';
  end if;
  if public.katalog_tablo_kurali('vitrin_ayari') -> 'y' ? 'sosyal' then raise exception 'geri alma bekçisi: kural hâlâ sosyal içeriyor'; end if;
  if has_function_privilege('anon', 'public.katalog_tablo_kurali(text)', 'execute') then raise exception 'geri alma bekçisi: ACL kapalı olmalı'; end if;
end
$guard$;

commit;
