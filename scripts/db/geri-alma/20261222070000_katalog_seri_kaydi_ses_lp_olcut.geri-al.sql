-- ALT-356 geri alma — 20261222070000_katalog_seri_kaydi_ses_lp_olcut.sql. ELLE, tek işlem.
--
-- NE GERİ ALINIR: katalog_tablo_kurali P listelerinden dört kolon çıkar (katalog_aile.seri_kaydi, katalog_aile.olcu_cizimi, katalog_model_kademe.ses_lp_mesafe_m ve ses_lp_olcut);
-- dört CHECK kısıtı ve dört kolon DÜŞER (kolon grant'leri kolonla birlikte gider).
-- ⚠VERİ: kolonlarda DOLU veri varsa düşürme onu SİLER. Önce yedek al:
--   select id, tenant_id, kod, seri_kaydi, olcu_cizimi from public.katalog_aile where seri_kaydi is not null or olcu_cizimi is not null;
--   select id, tenant_id, model_id, kademe_no, ses_lp_mesafe_m, ses_lp_olcut from public.katalog_model_kademe where ses_lp_mesafe_m is not null or ses_lp_olcut is not null;
-- Seri sayfası bu kolonları okuyorsa (Ürün) önce o kod geri alınır; yoksa anon okuma 42703 verir.
-- Uygulama sonrası şema tabanı yeniden üretilir (INV-TABAN-TAZE-1): `sema-tabani-uret.yml`; tip dosyasından dört kolon çıkar.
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
    array['kapak_gorsel_yol,seri_kaydi,olcu_cizimi,kaynak,durum''', 'kapak_gorsel_yol,kaynak,durum'''],
    array['basinc_turu,kalite,ses_lp_mesafe_m,ses_lp_olcut,kaynak,durum''', 'basinc_turu,kalite,kaynak,durum''']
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

alter table public.katalog_aile drop constraint if exists katalog_aile_seri_kaydi_ck;
alter table public.katalog_aile drop constraint if exists katalog_aile_olcu_cizimi_ck;
alter table public.katalog_model_kademe drop constraint if exists katalog_model_kademe_ses_lp_mesafe_ck;
alter table public.katalog_model_kademe drop constraint if exists katalog_model_kademe_ses_lp_olcut_ck;
alter table public.katalog_aile drop column if exists seri_kaydi;
alter table public.katalog_aile drop column if exists olcu_cizimi;
alter table public.katalog_model_kademe drop column if exists ses_lp_mesafe_m;
alter table public.katalog_model_kademe drop column if exists ses_lp_olcut;

do $guard$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public'
              and ((table_name = 'katalog_aile' and column_name in ('seri_kaydi', 'olcu_cizimi'))
                or (table_name = 'katalog_model_kademe' and column_name in ('ses_lp_mesafe_m', 'ses_lp_olcut')))) then
    raise exception 'geri alma guard: kolon hâlâ duruyor';
  end if;
  if position('seri_kaydi' in pg_get_functiondef(to_regprocedure('public.katalog_tablo_kurali(text)'))) > 0
     or position('olcu_cizimi' in pg_get_functiondef(to_regprocedure('public.katalog_tablo_kurali(text)'))) > 0
     or position('ses_lp_mesafe_m' in pg_get_functiondef(to_regprocedure('public.katalog_tablo_kurali(text)'))) > 0 then
    raise exception 'geri alma guard: kural tablosunda yeni kolon adı kalmış';
  end if;
end
$guard$;

commit;
