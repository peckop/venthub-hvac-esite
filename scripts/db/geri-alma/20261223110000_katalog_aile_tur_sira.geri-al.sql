-- KTL-225 geri alma — 20261223110000_katalog_aile_tur_sira.sql. ELLE, tek işlem.
--
-- NE GERİ ALINIR: katalog_tablo_kurali P listesinden `sira,tur_sira` çıkar (katalog_aile); CHECK kısıtı ve `tur_sira` kolonu DÜŞER (kolon grant'i kolonla birlikte gider).
-- `sira` kolonu ve değerleri YERİNDE kalır (yalnız paket yazıcısı hakkı geri alınır; panel hakkı Y'de sürer).
-- ⚠VERİ: tur_sira dolu satır varsa düşürme onu SİLER. Önce yedek al:
--   select id, tenant_id, kod, tur_sira, sira from public.katalog_aile where tur_sira <> 0;
-- Tür sayfası bu kolonu okuyorsa (Ürün) önce o kod geri alınır; yoksa anon okuma 42703 verir.
-- Uygulama sonrası şema tabanı yeniden üretilir (INV-TABAN-TAZE-1): `sema-tabani-uret.yml`; tip dosyasından `tur_sira` çıkar.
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
    array['seri_kaydi,olcu_cizimi,kaynak,durum,sira,tur_sira''', 'seri_kaydi,olcu_cizimi,kaynak,durum''']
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

alter table public.katalog_aile drop constraint if exists katalog_aile_tur_sira_ck;
alter table public.katalog_aile drop column if exists tur_sira;

do $guard$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'katalog_aile' and column_name = 'tur_sira') then
    raise exception 'geri alma guard: kolon hâlâ duruyor';
  end if;
  if position('olcu_cizimi,kaynak,durum,sira,tur_sira' in pg_get_functiondef(to_regprocedure('public.katalog_tablo_kurali(text)'))) > 0 then
    raise exception 'geri alma guard: kural tablosunda yeni kolon adı kalmış';
  end if;
end
$guard$;

commit;
