-- ALT-417 geri alma — 20261224170000_firma_ayar_firma_magaza_bayi.sql. ELLE, tek işlem.
--
-- NE GERİ ALINIR: firma_ayar_alan_ck yedi alana döner; firma_ayar_deger_bicim_ck yalnız gorunum ve genel dallarına döner; üç politika yedi alana döner;
-- public.firma_ayar_bicim_gecerli(text, jsonb) DÜŞER.
-- ⚠VERİ: firma, magaza ya da bayi alanında satır varsa geri alma DURUR (kısıt eski alan listesiyle eklenemez, veriyi sessizce silmek yok). Önce yedek al, sonra sil:
--   select * from public.firma_ayar where alan in ('firma', 'magaza', 'bayi');
--   delete from public.firma_ayar where alan in ('firma', 'magaza', 'bayi');
-- Okuyucu (Ürün, Satış: künye, kargo, bayi koşulu) bu alanları okuyorsa önce o kod geri alınır; yoksa okuyucu boş kayıt görür (hata vermez, varsayılana düşer).
-- Uygulama sonrası şema tabanı yeniden üretilir (INV-TABAN-TAZE-1): `sema-tabani-uret.yml`; tip dosyasından firma_ayar_bicim_gecerli çıkar.
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

do $on$
begin
  if exists (select 1 from public.firma_ayar where alan in ('firma', 'magaza', 'bayi')) then
    raise exception 'geri alma: firma, magaza ya da bayi alanında satır var; önce yedekleyip sil (dosya başındaki not)';
  end if;
end
$on$;

alter table public.firma_ayar drop constraint if exists firma_ayar_alan_ck;
alter table public.firma_ayar drop constraint if exists firma_ayar_deger_bicim_ck;

do $k$
begin
  alter table public.firma_ayar
    add constraint firma_ayar_alan_ck check (alan in ('cari', 'donem', 'teklif', 'stok', 'bildirim', 'gorunum', 'genel')) not valid;
  alter table public.firma_ayar
    add constraint firma_ayar_deger_bicim_ck check (
      case alan
        when 'gorunum' then
          (deger - array['tema', 'logo_yolu', 'birincil_renk', 'ikincil_renk']) = '{}'::jsonb
          and (not (deger ? 'tema') or (jsonb_typeof(deger -> 'tema') = 'string' and char_length(deger ->> 'tema') between 1 and 64))
          and (not (deger ? 'logo_yolu') or (jsonb_typeof(deger -> 'logo_yolu') = 'string' and char_length(deger ->> 'logo_yolu') between 1 and 1000))
          and (not (deger ? 'birincil_renk') or (jsonb_typeof(deger -> 'birincil_renk') = 'string' and char_length(deger ->> 'birincil_renk') between 1 and 64))
          and (not (deger ? 'ikincil_renk') or (jsonb_typeof(deger -> 'ikincil_renk') = 'string' and char_length(deger ->> 'ikincil_renk') between 1 and 64))
        when 'genel' then
          (deger - array['varsayilan_dil', 'para_birimi']) = '{}'::jsonb
          and (not (deger ? 'varsayilan_dil') or (jsonb_typeof(deger -> 'varsayilan_dil') = 'string' and (deger ->> 'varsayilan_dil') in ('tr', 'en')))
          and (not (deger ? 'para_birimi') or (jsonb_typeof(deger -> 'para_birimi') = 'string' and (deger ->> 'para_birimi') in ('TRY', 'USD', 'EUR')))
        else true
      end
    ) not valid;
end
$k$;

drop policy if exists firma_ayar_okuma on public.firma_ayar;
create policy firma_ayar_okuma on public.firma_ayar
  for select to authenticated
  using (
    tenant_id = (select public.erp_kiracim())
    and case alan
      when 'cari' then (select public.erp_yetki_k('cari', 'gor'))
      when 'teklif' then (select public.erp_yetki_k('satis', 'gor'))
      when 'stok' then (select public.erp_yetki_k('stok', 'gor'))
      when 'donem' then (select public.erp_yetki_k('muhasebe', 'gor'))
      when 'bildirim' then (select public.erp_eylem_k('gor'))
      when 'gorunum' then true
      when 'genel' then true
      else false
    end
  );

drop policy if exists firma_ayar_ekle on public.firma_ayar;
create policy firma_ayar_ekle on public.firma_ayar
  for insert to authenticated
  with check (
    tenant_id = (select public.erp_kiracim())
    and case alan
      when 'cari' then (select public.erp_yetki_k('cari', 'ayar'))
      when 'teklif' then (select public.erp_yetki_k('satis', 'ayar'))
      when 'stok' then (select public.erp_yetki_k('stok', 'ayar'))
      when 'donem' then (select public.erp_yetki_k('muhasebe', 'ayar'))
      when 'bildirim' then (select public.erp_eylem_k('firma_ayar'))
      when 'gorunum' then (select public.erp_eylem_k('firma_ayar'))
      when 'genel' then (select public.erp_eylem_k('firma_ayar'))
      else false
    end
  );

drop policy if exists firma_ayar_degistir on public.firma_ayar;
create policy firma_ayar_degistir on public.firma_ayar
  for update to authenticated
  using (
    tenant_id = (select public.erp_kiracim())
    and case alan
      when 'cari' then (select public.erp_yetki_k('cari', 'ayar'))
      when 'teklif' then (select public.erp_yetki_k('satis', 'ayar'))
      when 'stok' then (select public.erp_yetki_k('stok', 'ayar'))
      when 'donem' then (select public.erp_yetki_k('muhasebe', 'ayar'))
      when 'bildirim' then (select public.erp_eylem_k('firma_ayar'))
      when 'gorunum' then (select public.erp_eylem_k('firma_ayar'))
      when 'genel' then (select public.erp_eylem_k('firma_ayar'))
      else false
    end
  )
  with check (
    tenant_id = (select public.erp_kiracim())
    and case alan
      when 'cari' then (select public.erp_yetki_k('cari', 'ayar'))
      when 'teklif' then (select public.erp_yetki_k('satis', 'ayar'))
      when 'stok' then (select public.erp_yetki_k('stok', 'ayar'))
      when 'donem' then (select public.erp_yetki_k('muhasebe', 'ayar'))
      when 'bildirim' then (select public.erp_eylem_k('firma_ayar'))
      when 'gorunum' then (select public.erp_eylem_k('firma_ayar'))
      when 'genel' then (select public.erp_eylem_k('firma_ayar'))
      else false
    end
  );

drop function if exists public.firma_ayar_bicim_gecerli(text, jsonb);

do $guard$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'firma_ayar_bicim_gecerli') then
    raise exception 'geri alma guard: firma_ayar_bicim_gecerli düşmedi';
  end if;
  if pg_get_constraintdef((select oid from pg_constraint where conname = 'firma_ayar_alan_ck' and conrelid = 'public.firma_ayar'::regclass)) like '%magaza%' then
    raise exception 'geri alma guard: alan kısıtı eski listeye dönmedi';
  end if;
end
$guard$;

commit;

alter table public.firma_ayar validate constraint firma_ayar_alan_ck;
alter table public.firma_ayar validate constraint firma_ayar_deger_bicim_ck;
