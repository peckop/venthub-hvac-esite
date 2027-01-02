-- ALT-289 / STS-25: fatura profilinde tür ile ad alanlarının tutarlılığı + ülke varsayılanı ISO kodu.
--
-- Kural (Satış, STS-25; Recep onayı 14 Aralık 2026):
--   bireysel (individual): company_name boş; first_name ve last_name dolu.
--   kurumsal (corporate) : company_name dolu; first_name ve last_name boş.
-- "Boş" = NULL ya da yalnız boşluk (nullif(trim(x), '')). Boş dizge ('') dolu sayılmaz; yeni servis
-- boş adı zaten reddediyor, eski sitenin formunun da boş dizge yazması böylece engellenir.
--
-- Ölçüm (14 Aralık 2026, canlı, salt okuma): public.user_invoice_profiles 0 satır; country text NOT NULL
-- default 'Turkey'; mevcut tek CHECK user_invoice_profiles_profile_type_check. Tablo boş olduğu için
-- VALIDATE hiçbir satıra takılmaz ve aynı migration işleminde kilit kazancı yoktur; NOT VALID + ayrı
-- VALIDATE kalıbı yalnız squawk kapısı (INV-MIGRATION-3) içindir.
--
-- Tip dosyası değişmez: CHECK kısıtı ve sütun varsayılanı Row/Insert/Update tiplerini değiştirmez.
--
-- GERİ ALMA:
--   alter table public.user_invoice_profiles drop constraint if exists user_invoice_profiles_tur_ad_tutarliligi_check;
--   alter table public.user_invoice_profiles alter column country set default 'Turkey';

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'user_invoice_profiles_tur_ad_tutarliligi_check'
      and conrelid = 'public.user_invoice_profiles'::regclass
  ) then
    alter table public.user_invoice_profiles
      add constraint user_invoice_profiles_tur_ad_tutarliligi_check check (
        (
          profile_type = 'individual'
          and nullif(trim(company_name), '') is null
          and nullif(trim(first_name), '') is not null
          and nullif(trim(last_name), '') is not null
        )
        or (
          profile_type = 'corporate'
          and nullif(trim(company_name), '') is not null
          and nullif(trim(first_name), '') is null
          and nullif(trim(last_name), '') is null
        )
      ) not valid;
  end if;
end $$;

alter table public.user_invoice_profiles validate constraint user_invoice_profiles_tur_ad_tutarliligi_check;

alter table public.user_invoice_profiles alter column country set default 'TR';

commit;
