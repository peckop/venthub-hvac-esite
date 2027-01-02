-- ALT-307 ERP-1b geri alma — 20261215130000_erp1b_cari_proje_yer.sql. ELLE, tek işlem, CASCADE YOK.
--
-- NE GERİ ALINIR: dokuz tablo (proje_yer, proje, yer, cari_teminat, cari_banka, cari_adres, cari_yetkili, cari_finans, cari; politikaları, indeksleri,
-- kısıtları ve tetikleri tablolarla birlikte düşer) ve 21 fonksiyon (12 RPC, 6 tetik fonksiyonu, 2 maske yardımcısı, erp_kvkk_temizle).
-- NE KALIR: ERP-1a nesneleri (erp_sayac satırları dahil: cari/proje/yer sayaçları kiracıda kalır; yeniden uygulamada kodlar kaldığı yerden devam eder) ve
-- admin_audit_log geçmişi (cari, cari_banka vb. tablolarının eski denetim satırları silinmez).
--
-- ⚠ VERİ KAYBI VAR: tablolarda satır varsa bu dosya işlemi DURDURUR (ön-guard). Geri almadan önce veri yedeklenir (ya da yeniden üretilebilir olduğu
-- doğrulanır) ve bilinçli onay verilir: `set local erp1b.geri_alma_veri_silme_onayi = 'evet';` (bu dosya işlem içinde `begin;` ile açılır, onay
-- satırı `begin;`ten SONRA, ön-guard'dan ÖNCE aynı oturumda yazılır; ya da psql -v ile `select set_config('erp1b.geri_alma_veri_silme_onayi', 'evet', true);`).
-- ⚠ SIRA: ÖNCE 20261215130100_erp1b_anonimlestirme_govde.geri-al.sql (anonymize gövdesi erp_kvkk_temizle'yi çağırır), SONRA bu dosya. Ön-guard sırayı
-- ölçer: gövde hâlâ erp_kvkk_temizle'yi çağırıyorsa işlem düşer.
-- ⚠ ERP-2a (satış projesi, teklif bağı) ya da başka bir tablo bu dokuz tabloya FK ile bağlanmışsa ön-guard işlemi düşürür; önce o geri alınır.
-- Geri alma sonrası: şema tabanı yeniden üretilir (INV-TABAN-TAZE-1, sema-tabani-uret.yml) ve src/types/database.types.ts güncellenir (URUN).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $geri_on$
declare
  v_tablolar regclass[] := array[
    'public.cari'::regclass, 'public.cari_finans'::regclass, 'public.cari_yetkili'::regclass, 'public.cari_adres'::regclass,
    'public.cari_banka'::regclass, 'public.cari_teminat'::regclass, 'public.yer'::regclass, 'public.proje'::regclass, 'public.proje_yer'::regclass];
  v_t regclass;
  v_say bigint;
  v_toplam bigint := 0;
begin
  -- 1) Anonimleştirme gövdesi önce geri alınmış olmalı.
  if exists (
    select 1 from pg_proc p
     where p.oid = to_regprocedure('public.anonymize_user_personal_data(uuid,uuid,boolean)')
       and position('erp_kvkk_temizle' in p.prosrc) > 0
  ) then
    raise exception 'ALT-307 ERP-1b geri alma: anonymize_user_personal_data hala erp_kvkk_temizle cagiriyor; once 20261215130100_erp1b_anonimlestirme_govde.geri-al.sql';
  end if;

  -- 2) Bu dokuz tabloya dışarıdan FK ile bağlanan nesne varsa (ERP-2a ve sonrası) düşürme reddedilir.
  select count(*) into v_say
    from pg_constraint c
   where c.contype = 'f' and c.confrelid = any (v_tablolar) and not (c.conrelid = any (v_tablolar));
  if v_say <> 0 then
    raise exception 'ALT-307 ERP-1b geri alma: % dis FK bu tablolara bagli (ERP-2a+); once o nesneler geri alinmali', v_say;
  end if;

  -- 3) Veri varsa bilinçli onay ister.
  foreach v_t in array v_tablolar loop
    execute format('select count(*) from %s', v_t) into v_say;
    v_toplam := v_toplam + v_say;
  end loop;
  if v_toplam > 0 and coalesce(current_setting('erp1b.geri_alma_veri_silme_onayi', true), '') <> 'evet' then
    raise exception 'ALT-307 ERP-1b geri alma: tablolarda % satir var; veri silme onayi yok (erp1b.geri_alma_veri_silme_onayi = evet)', v_toplam;
  end if;
end
$geri_on$;

-- 1) Tablolar: bağımlılık sırasının tersi (proje_yer → proje/yer; cari çocukları → cari). CASCADE YOK.
drop table public.proje_yer;
drop table public.proje;
drop table public.yer;
drop table public.cari_teminat;
drop table public.cari_banka;
drop table public.cari_adres;
drop table public.cari_yetkili;
drop table public.cari_finans;
drop table public.cari;

-- 2) Fonksiyonlar (21): tetik fonksiyonları tablolarla birlikte tetiklerinden kurtuldu.
drop function public.cari_finans_oku(uuid[]);
drop function public.cari_finans_liste(integer, text);
drop function public.cari_finans_yaz(uuid, timestamptz, integer, text, numeric, boolean, text, text, text);
drop function public.cari_blokaj_mi(uuid);
drop function public.cari_risk_ozet_oku(uuid[]);
drop function public.cari_kimlik_oku(uuid[]);
drop function public.cari_banka_oku(uuid);
drop function public.cari_banka_yaz(uuid, uuid, timestamptz, text, text, text, text, boolean);
drop function public.cari_banka_sil(uuid);
drop function public.cari_teminat_oku(uuid);
drop function public.cari_teminat_yaz(uuid, uuid, timestamptz, text, numeric, text, date, text);
drop function public.cari_teminat_sil(uuid);
drop function public.erp_kvkk_temizle(uuid, boolean);
drop function public.erp_cari_finans_tohumu();
drop function public.erp_kullanici_kiraci_kapisi();
drop function public.erp_proje_durum_tetigi();
drop function public.erp_agac_dongu_kapisi();
drop function public.erp_kod_tetigi();
drop function public.denetim_izi_maskeli_yaz();
drop function public.erp_maske_son4(text);
drop function public.erp_maske_ilk4_son4(text);

-- 3) Doğrulama: dokuz tablo ve 21 fonksiyon yok; ERP-1a nesneleri ve denetim_izi_yaz yerinde.
do $geri_son$
declare
  v_say bigint;
begin
  select count(*) into v_say
    from pg_class c
   where c.relnamespace = 'public'::regnamespace
     and c.relname in ('cari', 'cari_finans', 'cari_yetkili', 'cari_adres', 'cari_banka', 'cari_teminat', 'yer', 'proje', 'proje_yer');
  if v_say <> 0 then
    raise exception 'ALT-307 ERP-1b geri alma: % tablo kaldi', v_say;
  end if;
  select count(*) into v_say
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('erp_kod_tetigi', 'erp_agac_dongu_kapisi', 'erp_proje_durum_tetigi', 'erp_kullanici_kiraci_kapisi',
                       'erp_cari_finans_tohumu', 'denetim_izi_maskeli_yaz', 'erp_maske_ilk4_son4', 'erp_maske_son4',
                       'cari_finans_oku', 'cari_finans_liste', 'cari_finans_yaz', 'cari_blokaj_mi', 'cari_risk_ozet_oku', 'cari_kimlik_oku',
                       'cari_banka_oku', 'cari_banka_yaz', 'cari_banka_sil', 'cari_teminat_oku', 'cari_teminat_yaz', 'cari_teminat_sil',
                       'erp_kvkk_temizle');
  if v_say <> 0 then
    raise exception 'ALT-307 ERP-1b geri alma: % fonksiyon kaldi', v_say;
  end if;
  if to_regclass('public.erp_sayac') is null or to_regprocedure('public.erp_yetki_k(text,text)') is null then
    raise exception 'ALT-307 ERP-1b geri alma: ERP-1a nesneleri eksik (beklenmeyen)';
  end if;
end
$geri_son$;

commit;
