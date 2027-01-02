-- ALT-415 geri alma — 20261224160000_katalog_model_sira.sql. ELLE, tek işlem.
--
-- NE GERİ ALINIR: katalog_tablo_kurali P listesinden `sira` çıkar (katalog_model); CHECK kısıtı ve `sira` kolonu DÜŞER (kolon grant'i kolonla birlikte gider).
-- ⚠VERİ: sira dolu satır varsa düşürme onu SİLER. Önce yedek al:
--   select tenant_id, sku, sira from public.katalog_model where sira is not null;
-- Okuyucu (Ürün) bu kolonu sıralamada kullanıyorsa önce o kod geri alınır; yoksa anon okuma 42703 verir.
-- Uygulama sonrası şema tabanı yeniden üretilir (INV-TABAN-TAZE-1): `sema-tabani-uret.yml`; tip dosyasından `sira` (katalog_model) çıkar.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $geri$
declare
  v_oid oid := to_regprocedure('public.katalog_tablo_kurali(text)');
  v_def text;
  v_eski text;
  v_yeni text;
  v_cift text[][] := array[
    array['hiz_profili_kaynak,isi_egrisi,isi_egrisi_kaynak,kaynak,durum,sira''', 'hiz_profili_kaynak,isi_egrisi,isi_egrisi_kaynak,kaynak,durum''']
  ];
  i int;
begin
  if v_oid is null then raise exception 'geri alma: katalog_tablo_kurali yok'; end if;
  v_def := pg_get_functiondef(v_oid);
  for i in 1 .. array_length(v_cift, 1) loop
    v_eski := v_cift[i][1];
    v_yeni := v_cift[i][2];
    if position(v_eski in v_def) = 0 then
      if position(v_yeni in v_def) > 0 then continue; end if; -- zaten geri alınmış
      raise exception 'geri alma: paket listesi beklenen biçimde bulunamadı (%), kural değişmedi', v_eski;
    end if;
    v_def := replace(v_def, v_eski, v_yeni);
  end loop;
  execute v_def;
end
$geri$;

revoke all on function public.katalog_tablo_kurali(text) from public, anon, authenticated, service_role;

alter table public.katalog_model drop constraint if exists katalog_model_sira_ck;
alter table public.katalog_model drop column if exists sira;

do $guard$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'katalog_model' and column_name = 'sira') then
    raise exception 'geri alma guard: katalog_model.sira düşmedi';
  end if;
  if public.katalog_tablo_kurali('katalog_model') -> 'p' ? 'sira' then
    raise exception 'geri alma guard: katalog_model paket listesinde sira kaldı';
  end if;
end
$guard$;

commit;
