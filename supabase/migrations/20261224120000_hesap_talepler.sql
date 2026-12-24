-- ALT-392 · Hesabım "Gönderdiğim talepler": satis_talep.kullanici_id + hesap_taleplerim() (müşterinin KENDİ taleplerini okuyan DEFINER RPC)
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NİÇİN (cetvel: docs/standards/migration-safety-standard.md; plan hesap-veri-istekleri-plan-2026-12-24 §2(b) ve §7 çürütme düzeltmeleri)
-- ═════════════════════════════════════════════════════════════════════════════
-- Hesabım > Gönderdiğim talepler sekmesi bugün her zaman boş durum çiziyor: `satis_talep` (STS-46) hangi müşteriye ait olduğunu TUTMUYOR
-- (user_id/kullanici_id kolonu yok) ve tablonun okuma politikası yalnız panel rollerine açık (teklif alanında gör yetkisi). Bu migration iki şey ekler:
--   1) `satis_talep.kullanici_id uuid null`: talebi GÖNDEREN oturumun kullanıcısı. Bu kolonu YAZAN uç (Edge, PR-B) bu depoda henüz YOK;
--      PR-B kullanıcıyı JWT'den (auth.getUser) almalı, istek gövdesinden DEĞİL (aksi hâlde başkasına talep atanabilir). Geçmiş kayıtlar NULL kalır;
--      e-posta ile geriye dönük EŞLEŞTİRME YOK (e-posta değişebilir ya da başkasına ait olabilir).
--   2) `public.hesap_taleplerim()`: SECURITY DEFINER, parametresiz RPC. Çağıranın kimliği YALNIZ `auth.uid()`'dir (gövdeden gelen bir kimlik yoktur,
--      parametre yoktur). Sonuç kolonları SABİT ve dardır: id, tur, durum, created_at, urun_sayisi, urun_adedi, toplam. e-posta, telefon, ad, firma,
--      ek_not, ihtiyaç metni, ürün satırlarının ayrıntısı (ad, sku, not), red_nedeni, bildirim_durumu, saklama_bitis ve kvkk_* alanları ÇIKTIDA YOKTUR.
--
-- NEDEN POLİTİKA / KOLON GRANT DEĞİL (plan §7.2, prod'da ölçüldü): `satis_talep` üzerinde authenticated için TABLO düzeyi SELECT var (panel bu yoldan okur);
-- tablo SELECT varken kolon grant'i kısıtlamaz ve REVOKE paneli kırar. Müşteri okuması bu yüzden tabloya ikinci bir SELECT politikası değil, kolon listesi
-- gövdede sabit bir DEFINER RPC'dir (emsal cari_kimlik_oku). TABLO POLİTİKASI VE GRANT'LERİ BU MİGRATION'DA DEĞİŞMEZ.
--
-- KİRACI (kural 12): `where tenant_id = public.jwt_tenant_id()`. ⚠jwt_tenant_id() claim yoksa sabit varsayılan kiracıya düşer (fail-open; plan §7.5,
-- Faz 2 PARK olduğundan bugün zarar yok); asıl kapı `kullanici_id = auth.uid()`dir, kiracı koşulu ikinci katmandır.
--
-- FK KARARI: kullanici_id için yabancı anahtar YOK. (a) PR-B'nin yazacağı uç, profil satırı eksik bir kullanıcı için FK ihlaliyle (23503) talebi KAYBEDERDİ;
-- talep kaybı, boşta kalan bir uuid'den kötüdür. (b) Boşta kalan uuid zararsızdır: yalnız `auth.uid()` ile karşılaştırılır, kimse o kimlikle oturum açamaz.
-- (c) Hesap silme/anonimleştirmede bu kolonun NULL'lanması KVKK işidir (emsal erp_kvkk_temizle); AÇIK KALEM, ayrı kayıt (raporda).
--
-- İNDEKS: tablo küçüktür (24 ay saklama; canlıda satır sayısı salt okuma ile ölçülmedi, PR notunda), ama liste her Hesabım açılışında okunur:
-- kısmi indeks (kullanici_id, created_at desc) where kullanici_id is not null; geçmiş NULL kayıtlar indekse girmez.
--
-- ═════════════════════════════════════════════════════════════════════════════
-- YAPI (INV-MIGRATION-3: squawk `require-concurrent-index-creation`; emsal 20261214092050_user_addresses_user_id_indeks.sql)
-- ═════════════════════════════════════════════════════════════════════════════
--   A) kolon ekleme: boş (NULL varsayılanlı) kolon, meta-veri değişikliği; kilit milisaniyedir (lock_timeout 5 sn).
--   B) işlem DIŞI: yarıda kalmış geçersiz indeks varsa düşür, sonra CREATE INDEX CONCURRENTLY.
--   C) işlem: açıklamalar + fonksiyon + yetki + son doğrulama.
-- Dosya kendi `begin;`'ini yazdığı için supabase-migrate.yml onu --single-transaction ile SARMAZ (CONCURRENTLY işlem içinde koşamaz).
--
-- BU MIGRATION PROD'A OTOMATİK UYGULANIR (kural 13). Yalnız Recep onayıyla birleşir.
-- TİP DOSYASI: src/types/database.types.ts bu PR'da AYNI dalda güncellendi (satis_talep.kullanici_id ve hesap_taleplerim); birleşme sonrası şema tabanı aynı gün
-- yenilenir (sema-tabani-uret.yml, INV-TABAN-TAZE-1).
--
-- GERİ ALMA (veri kaybı: yalnız kullanici_id değerleri; PR-B yazıcısı canlıdaysa önce o geri alınır, yoksa talep-kullanıcı bağı silinir):
--   scripts/db/geri-alma/20261224120000_hesap_talepler.geri-al.sql
--
-- DOĞRULAMA (merge sonrası, salt okuma; aynı denetimler dosyanın sonunda işlem içinde de koşar):
--   has_function_privilege('anon',          'public.hesap_taleplerim()', 'EXECUTE') → false
--   has_function_privilege('authenticated', 'public.hesap_taleplerim()', 'EXECUTE') → true
--   select indisvalid from pg_index where indexrelid = 'public.satis_talep_kullanici_zaman_idx'::regclass → true

set lock_timeout = '5s';
set statement_timeout = '60s';

-- A) KOLON
alter table public.satis_talep add column if not exists kullanici_id uuid;

-- B) İNDEKS — CONCURRENTLY, işlem DIŞINDA.
do $$
begin
  if exists (select 1 from pg_index x join pg_class c on c.oid = x.indexrelid
              join pg_namespace n on n.oid = c.relnamespace
             where n.nspname = 'public' and c.relname = 'satis_talep_kullanici_zaman_idx' and not x.indisvalid) then
    drop index public.satis_talep_kullanici_zaman_idx;
    raise notice 'GEÇERSİZ indeks düşürüldü, yeniden kurulacak: satis_talep_kullanici_zaman_idx';
  end if;
end $$;

create index concurrently if not exists satis_talep_kullanici_zaman_idx
  on public.satis_talep (kullanici_id, created_at desc)
  where kullanici_id is not null;

-- C) AÇIKLAMA + FONKSİYON + YETKİ + SON DOĞRULAMA
begin;

comment on column public.satis_talep.kullanici_id is
  'Talebi gönderen oturumun kullanıcısı (auth.uid()); anonim ve geçmiş kayıtlar NULL. Yazan uç kullanıcıyı JWT''den almalıdır, istek gövdesinden DEĞİL. FK yok (migration başlığındaki gerekçe). Müşteri okuması yalnız hesap_taleplerim(); teklif alanında gör yetkisi olan panel kullanıcısı tabloyu kendi politikasıyla okur. ALT-398.';

create or replace function public.hesap_taleplerim()
returns table (
  id            uuid,
  tur           text,
  durum         text,
  created_at    timestamptz,
  urun_sayisi   integer,
  urun_adedi    integer,
  toplam        integer
)
language sql
stable
security definer
set search_path = pg_catalog, public
as $f$
  select st.id,
         st.tur,
         st.durum,
         st.created_at,
         jsonb_array_length(st.urunler),
         (select coalesce(sum(case when (e.v ->> 'adet') ~ '^[0-9]{1,6}$' then (e.v ->> 'adet')::integer else 0 end), 0)::integer
            from jsonb_array_elements(st.urunler) as e(v)),
         (count(*) over ())::integer
    from public.satis_talep st
   where st.kullanici_id = (select auth.uid())
     and st.tenant_id = public.jwt_tenant_id()
   order by st.created_at desc, st.id desc
   limit 100
$f$;

comment on function public.hesap_taleplerim() is
  'Hesabım > Gönderdiğim talepler: çağıranın KENDİ talepleri (kullanici_id = auth.uid(), kiracı jwt_tenant_id()), en yeni önce, en çok 100 satır; toplam gerçek sayıdır. Parametresizdir: kimlik gövdeden gelmez. Kolonlar sabit ve dardır (e-posta, telefon, ad, ek_not, ihtiyaç metni, ürün ayrıntısı, red_nedeni, bildirim_durumu, saklama_bitis, kvkk_* YOK). anon ve PUBLIC kapalı, yalnız authenticated. ALT-392.';

revoke all on function public.hesap_taleplerim() from public, anon;
grant execute on function public.hesap_taleplerim() to authenticated;

-- Son doğrulama: indeks geçerli, ACL beklenen biçimde (anon ve PUBLIC kapalı, authenticated açık), fonksiyon DEFINER ve sabit search_path'li.
do $$
declare
  v_oid oid := to_regprocedure('public.hesap_taleplerim()');
  v_public_acik boolean;
begin
  if v_oid is null then
    raise exception 'hesap_taleplerim() yok';
  end if;
  if not exists (select 1 from pg_index where indexrelid = 'public.satis_talep_kullanici_zaman_idx'::regclass and indisvalid) then
    raise exception 'satis_talep_kullanici_zaman_idx geçersiz ya da yok';
  end if;
  select exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.oid = v_oid and a.grantee = 0)
    into v_public_acik;
  if v_public_acik then
    raise exception 'hesap_taleplerim() PUBLIC için açık';
  end if;
  if has_function_privilege('anon', v_oid, 'EXECUTE') then
    raise exception 'hesap_taleplerim() anon için açık';
  end if;
  if not has_function_privilege('authenticated', v_oid, 'EXECUTE') then
    raise exception 'hesap_taleplerim() authenticated için kapalı';
  end if;
  if not exists (select 1 from pg_proc where oid = v_oid and prosecdef and 'search_path=pg_catalog, public' = any (proconfig)) then
    raise exception 'hesap_taleplerim() DEFINER değil ya da search_path sabit değil';
  end if;
end $$;

commit;
