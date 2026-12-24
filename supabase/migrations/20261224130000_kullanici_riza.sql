-- ALT-399 · Hesabım "İletişim izinleri": kullanici_riza (yalnız-ekleme rıza defteri) + riza_ver() + riza_geri_al() + riza_durumum()
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NİÇİN (cetvel: docs/standards/migration-safety-standard.md; plan hesap-veri-istekleri-plan-2026-12-24 §2(f) ve §7.1)
-- ═════════════════════════════════════════════════════════════════════════════
-- Hesabım > Bilgilerim > "İletişim izinleri" (prototip HB-41) sepet hatırlatma e-postası için açık rıza ister ve rızanın KANITINI (kim, ne zaman, hangi metin sürümü,
-- nereden) saklamayı gerektirir. Plan §7.1 (prod'da ölçüldü): mevcut `kullanici_tercih` tablosu müşteri için KULLANILAMAZ: politikası `tenant_id = erp_kiracim()`
-- ister ve erp_kiracim() rolü `user` olan müşteri için NULL döner, yani politika hiç eşleşmez. Bu yüzden yeni, dar bir defter kurulur.
--
-- TASARIM KARARLARI
--   1) YALNIZ-EKLEME (append-only). Satır güncellenmez, silinmez: UPDATE/DELETE için grant ve politika YOKTUR. Geri çekme, `geri_alindi_at` dolu YENİ bir satırdır
--      (plan §7.1: "geri çekme ayrı kayıt"). Her satırda `verildi_at` ile `geri_alindi_at` alanlarından TAM BİRİ doludur (olay CHECK'i). Bir (kullanıcı, kiracı, tür)
--      üçlüsünün GÜNCEL durumu en büyük `id`'li satırdır. Böylece "verdi, geri çekti, yine verdi" geçmişi, kanıt değeri korunarak tam görünür.
--   2) MÜŞTERİYE TABLODA HİÇBİR YETKİ YOK: anon ve authenticated için tüm grant'ler kaldırılır; RLS AÇIK ve politika YOK (varsayılan ret). service_role (Edge, e-posta
--      gönderimi) RLS'i atlar ama YALNIZ OKUR: INSERT/UPDATE/DELETE/TRUNCATE service_role'den de kaldırılır (yalnız-ekleme tablo düzeyinde zorlanır; service_role'e
--      INSERT VERİLMEZ, yazım yalnız DEFINER RPC); müşteri yalnız aşağıdaki üç DEFINER işlevden geçer. Yönetici okuma politikası EKLENMEDİ (gerek yok: hatırlatma gönderen uç service_role'dür;
--      panel ekranı yok). Gerekirse ayrı kayıtla yalnız erp_yetki_alan_k(...) ile eklenir.
--   3) KİMLİK YALNIZ auth.uid(): üç işlev de kullanıcı kimliği PARAMETRESİ ALMAZ. auth.uid() NULL ise YAZAN iki işlev (riza_ver, riza_geri_al) 42501 ile
--      reddeder; okuyan riza_durumum ise BOŞ KÜME döner (hata vermez: NULL kimlik hiçbir satırla eşleşmez). Kiracı koşulu
--      jwt_tenant_id() ikinci katmandır (⚠fail-open: claim yoksa sabit varsayılan kiracıya düşer, plan §7.5; Faz 2 PARK olduğundan bugün zarar yok).
--   4) ZAMAN SUNUCUDA: verildi_at/geri_alindi_at `clock_timestamp()`'tir ve danışma kilidi ALINDIKTAN SONRA okunur (now() işlem başlangıcıdır: kilit beklemiş bir çağrı,
--      kendinden önce işlenmiş kaydın zamanından ESKİ damga alabilirdi). İstemci zaman gönderemez (kanıt değeri). Sıra gerçeği yine id'dir.
--   5) METİN KANITI: `metin_surumu` ve `metin_hash` (SHA-256 onaltılık, 64 karakter) çağıran sunucu katmanından gelir (apps/site/lib/hesap/izin.ts: sürüm sabit,
--      hash gösterilen metnin sözlükten hesabı).
--      ⚠DÜRÜST SINIR: bu yalnız sunucu eylemi yolu için doğrudur. RPC oturum çerezi (httpOnly DEĞİL) ile doğrudan çağrılırsa kullanıcı KENDİ kaydına
--      sahte sürüm/özet yazabilir; DB (tür, kaynak, sürüm, özet) için onaylı bir liste tutmaz (biçim denetimi dışında). Zarar kapsamı: kullanıcının kendi kaydı. Geri çekme satırı, geri çekilen rıza satırının sürüm ve hash'ini TAŞIR (hangi metne verilen rıza geri alındı).
--   6) İDEMPOTENT YAZIM: zaten verilmiş rızayı yeniden vermek ya da verilmemiş/zaten geri çekilmiş rızayı geri çekmek YENİ SATIR EKLEMEZ (aynı kullanıcı ve tür için
--      işlem düzeyinde danışma kilidi; çift tıklama ve yarış ikinci satır üretmez). Dönen satır güncel durumdur.
--   7) TÜR ve KAYNAK kapalı listedir (CHECK): tür YALNIZ sepet_hatirlatma; kaynak hesap | odeme. Ödeme adımı AYRI TÜR DEĞİLDİR: aynı sepet_hatirlatma rızasını
--      kaynak='odeme' ile yazar (prototip metni hs.izin-sepet, Hesabım izniyle aynı); izin zaten varsa kutu çizilmez (ck.rz-var). Bu migration ödeme ekranına
--      BAĞLAMAZ; yalnız aynı tablo + kaynak alanı hazırdır. Liste genişlemesi CHECK'i değiştiren yeni migration ister (bilinçli: sessiz tür/kaynak girmez).
--      Rıza metni TASLAK sürümle durur: MEVZUAT onayı satış açılışı şartıdır; taslak sürümle gönderim yapılmaz.
--   8) FK YOK (user_id): hesap silme/anonimleştirmede kanıt kaydının akıbeti AÇIK KALEMDİR (aşağıda ve PR notunda). FK `cascade` olsa rıza kanıtı hesapla birlikte
--      sessizce silinirdi; `restrict` olsa hesap silme engellenirdi; ikisi de karar ister (KVKK/MEVZUAT). Boşta kalan uuid yalnız auth.uid() ile karşılaştırılır.
--
-- AÇIK KALEMLER (bu migration'da ÇÖZÜLMEDİ; her biri ayrı kayıt):
--   a) Onaylı (tür, kaynak, sürüm, özet) listesi DB'de DEĞİL (madde 5 sınırı). Rıza metnini kullanan gönderen uç, özeti bilinen onaylı listeye karşı DENETLEMELİ;
--      listede olmayan özetle verilmiş rıza geçerli sayılmaz.
--   b) Rıza metni sürümü değişince (taslak sürüm onaylı metne geçerken) mevcut "verildi" kayıtları YENİDEN ONAY İSTEMEZ (bilinçli: idempotent yazım güncel durumu korur).
--      Taslak sürüm onaylı metne geçerken yeniden onay akışı TANIMLANMALI (MEVZUAT kararı).
--   c) Kayıt şişirme: bir kullanıcı ver/geri al döngüsüyle sınırsız satır üretebilir; zaman pencereli tavan KONMADI (bilinçli; ölçülü bir kötüye kullanım yok, tavan
--      meşru tekrarları da keser). Gerekirse hız sınırı ayrı kayıt.
--   d) Saklama/imha süresi ve hesap silme/anonimleştirme (aşağıdaki KVKK kalemi).
-- AÇIK KALEM (KVKK): public.anonymize_user_personal_data (ALT-355) bu tabloyu BİLMEZ; hesap anonimleştirilince kullanici_riza satırları (user_id, zaman, metin sürümü)
-- kalır. Karar gerekir: ispat yükümlülüğü için saklama süresi, sonra anonimleştirme/silme. Bu migration'da çözülmedi; ayrı kayıt (rapor).
--
-- BU MIGRATION PROD'A OTOMATİK UYGULANIR (kural 13). Yalnız Recep onayıyla birleşir.
-- TİP DOSYASI: src/types/database.types.ts bu PR'da AYNI dalda güncellendi; birleşme sonrası şema tabanı aynı gün yenilenir (sema-tabani-uret.yml, INV-TABAN-TAZE-1).
--
-- GERİ ALMA (veri kaybı: TÜM rıza kayıtları; kanıt defteri silinir, önce yedek):
--   scripts/db/geri-alma/20261224130000_kullanici_riza.geri-al.sql
--
-- YAPI: yeni tablo, boş; CONCURRENTLY gerekmez (tablo bu işlemde doğar, kilit rekabeti yok). Tek işlem.
-- DOĞRULAMA (merge sonrası, salt okuma; aynı denetimler dosyanın sonunda işlem içinde de koşar):
--   has_function_privilege('anon', 'public.riza_ver(text,text,text,text)', 'EXECUTE') → false (üç işlev için de)
--   has_table_privilege('authenticated', 'public.kullanici_riza', 'SELECT') → false

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

create table if not exists public.kullanici_riza (
  id             bigint generated always as identity primary key,
  tenant_id      uuid not null default public.jwt_tenant_id() references public.tenants (id),
  user_id        uuid not null,
  tur            text not null,
  verildi_at     timestamptz,
  geri_alindi_at timestamptz,
  metin_surumu   text,
  metin_hash     text,
  kaynak         text not null,

  constraint kullanici_riza_tur_ck     check (tur = 'sepet_hatirlatma'),
  constraint kullanici_riza_kaynak_ck  check (kaynak in ('hesap', 'odeme')),
  -- her satır tek olay: verildi_at ile geri_alindi_at'tan TAM BİRİ dolu
  constraint kullanici_riza_olay_ck    check (num_nonnulls(verildi_at, geri_alindi_at) = 1),
  -- rıza veren satırda metin kanıtı zorunlu; geri çekme satırı geri çekilen rızanın kanıtını taşıyabilir
  constraint kullanici_riza_metin_ck   check (verildi_at is null or (metin_surumu is not null and metin_hash is not null)),
  constraint kullanici_riza_surum_ck   check (metin_surumu is null or char_length(metin_surumu) between 1 and 60),
  constraint kullanici_riza_hash_ck    check (metin_hash is null or metin_hash ~ '^[0-9a-f]{64}$')
);

comment on table public.kullanici_riza is
  'Hesabım iletişim izni (açık rıza) KANIT defteri, yalnız-ekleme: satır güncellenmez/silinmez; geri çekme geri_alindi_at dolu yeni satırdır; güncel durum = (user_id, tenant_id, tur) için en büyük id. İstemci rolleri tabloya doğrudan erişemez; yazım yalnız riza_ver/riza_geri_al, okuma riza_durumum (DEFINER, auth.uid()). ALT-399.';
comment on column public.kullanici_riza.user_id is 'Rızayı veren oturumun kullanıcısı (auth.uid()); FK yok (migration başlığı madde 8, KVKK açık kalem).';
comment on column public.kullanici_riza.metin_surumu is 'Gösterilen rıza metninin sürümü (sunucu katmanı sabiti); rıza veren satırda zorunlu.';
comment on column public.kullanici_riza.metin_hash is 'Gösterilen rıza metninin SHA-256 özeti (onaltılık, 64 karakter); rıza veren satırda zorunlu.';

create index if not exists kullanici_riza_kullanici_tur_idx on public.kullanici_riza (user_id, tur, id desc);

-- Tablo: istemci rollerine HİÇBİR yetki, RLS açık, politika yok (varsayılan ret). service_role RLS'i atlar.
alter table public.kullanici_riza enable row level security;
revoke all on table public.kullanici_riza from public, anon, authenticated;
revoke all on sequence public.kullanici_riza_id_seq from public, anon, authenticated;
-- service_role: yalnız OKUR (gönderen uç). Yazım yalnız DEFINER RPC'dir: yalnız-ekleme tablo düzeyinde de zorlanır, service_role'e INSERT verilmez.
revoke insert, update, delete, truncate on table public.kullanici_riza from service_role;

-- ── riza_ver ──────────────────────────────────────────────────────────────────────────────────
create or replace function public.riza_ver(p_tur text, p_metin_surumu text, p_metin_hash text, p_kaynak text)
returns table (tur text, verildi boolean, zaman timestamptz, metin_surumu text, kaynak text)
language plpgsql
volatile
security definer
set search_path = pg_catalog, public
as $f$
#variable_conflict use_column
declare
  v_uid    uuid := (select auth.uid());
  v_kiraci uuid := public.jwt_tenant_id();
  v_verili boolean;
begin
  if v_uid is null then
    raise exception 'oturum yok' using errcode = '42501';
  end if;
  -- Tür tek: sepet_hatirlatma. Kaynak: hesap (Hesabım) ya da odeme (ödeme adımı aynı rızayı yazar; ekrana bağlanmadı).
  if p_tur is distinct from 'sepet_hatirlatma' then
    raise exception 'gecersiz riza turu' using errcode = '22023';
  end if;
  if p_kaynak is null or p_kaynak not in ('hesap', 'odeme') then
    raise exception 'gecersiz riza kaynagi' using errcode = '22023';
  end if;
  if p_metin_surumu is null or char_length(p_metin_surumu) not between 1 and 60 then
    raise exception 'gecersiz metin surumu' using errcode = '22023';
  end if;
  if p_metin_hash is null or p_metin_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'gecersiz metin ozeti' using errcode = '22023';
  end if;

  -- aynı kullanıcı ve tür için yazımlar sıraya girer (çift tıklama ve yarış ikinci satır üretmez)
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':' || p_tur, 0));

  select (k.verildi_at is not null)
    into v_verili
    from public.kullanici_riza k
   where k.user_id = v_uid and k.tenant_id = v_kiraci and k.tur = p_tur
   order by k.id desc
   limit 1;

  if v_verili is distinct from true then
    insert into public.kullanici_riza (tenant_id, user_id, tur, verildi_at, metin_surumu, metin_hash, kaynak)
    values (v_kiraci, v_uid, p_tur, clock_timestamp(), p_metin_surumu, p_metin_hash, p_kaynak);
  end if;

  return query
    select k.tur, (k.verildi_at is not null), coalesce(k.verildi_at, k.geri_alindi_at), k.metin_surumu, k.kaynak
      from public.kullanici_riza k
     where k.user_id = v_uid and k.tenant_id = v_kiraci and k.tur = p_tur
     order by k.id desc
     limit 1;
end
$f$;

comment on function public.riza_ver(text, text, text, text) is
  'Çağıranın (auth.uid()) rızasını SUNUCU zamanıyla ekler; güncel durum zaten "verildi" ise satır EKLEMEZ (idempotent). Kimlik parametresi yoktur. Dönüş: güncel durum satırı. anon ve PUBLIC kapalı. ALT-399.';

-- ── riza_geri_al ──────────────────────────────────────────────────────────────────────────────
create or replace function public.riza_geri_al(p_tur text)
returns table (tur text, verildi boolean, zaman timestamptz, metin_surumu text, kaynak text)
language plpgsql
volatile
security definer
set search_path = pg_catalog, public
as $f$
#variable_conflict use_column
declare
  v_uid    uuid := (select auth.uid());
  v_kiraci uuid := public.jwt_tenant_id();
  v_son    public.kullanici_riza%rowtype;
begin
  if v_uid is null then
    raise exception 'oturum yok' using errcode = '42501';
  end if;
  if p_tur is null or p_tur <> 'sepet_hatirlatma' then
    raise exception 'gecersiz riza turu' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':' || p_tur, 0));

  select k.*
    into v_son
    from public.kullanici_riza k
   where k.user_id = v_uid and k.tenant_id = v_kiraci and k.tur = p_tur
   order by k.id desc
   limit 1;

  -- yalnız güncel durum "verildi" iken geri çekme satırı eklenir; hiç kayıt yok ya da zaten geri çekilmişse bir şey yazılmaz
  if found and v_son.verildi_at is not null then
    insert into public.kullanici_riza (tenant_id, user_id, tur, geri_alindi_at, metin_surumu, metin_hash, kaynak)
    values (v_kiraci, v_uid, p_tur, clock_timestamp(), v_son.metin_surumu, v_son.metin_hash, 'hesap');
  end if;

  return query
    select k.tur, (k.verildi_at is not null), coalesce(k.verildi_at, k.geri_alindi_at), k.metin_surumu, k.kaynak
      from public.kullanici_riza k
     where k.user_id = v_uid and k.tenant_id = v_kiraci and k.tur = p_tur
     order by k.id desc
     limit 1;
end
$f$;

comment on function public.riza_geri_al(text) is
  'Çağıranın (auth.uid()) rızasını geri çeker: geri_alindi_at = sunucu clock_timestamp() (kilit sonrası) olan YENİ satır (geri çekilen rızanın metin sürümü ve özetiyle). Güncel durum "verildi" değilse satır eklemez (idempotent); hiç kaydı yoksa boş döner. Kimlik parametresi yoktur. anon ve PUBLIC kapalı. ALT-399.';

-- ── riza_durumum ──────────────────────────────────────────────────────────────────────────────
create or replace function public.riza_durumum()
returns table (tur text, verildi boolean, zaman timestamptz, metin_surumu text, kaynak text)
language sql
stable
security definer
set search_path = pg_catalog, public
as $f$
  select distinct on (k.tur)
         k.tur,
         (k.verildi_at is not null),
         coalesce(k.verildi_at, k.geri_alindi_at),
         k.metin_surumu,
         k.kaynak
    from public.kullanici_riza k
   where k.user_id = (select auth.uid())
     and k.tenant_id = public.jwt_tenant_id()
   order by k.tur, k.id desc
$f$;

comment on function public.riza_durumum() is
  'Hesabım > İletişim izinleri: çağıranın KENDİ rızalarının güncel durumu, tür başına tek satır (kayıt yoksa o tür satırı yoktur). Parametresizdir: kimlik gövdeden gelmez. Kolonlar sabit ve dardır (metin_hash ve tenant_id YOK). anon ve PUBLIC kapalı, yalnız authenticated. ALT-399.';

-- Her yeni fonksiyonda açık REVOKE (varsayılan ACL anon dahil EXECUTE verir) ve açık GRANT.
revoke all on function public.riza_ver(text, text, text, text) from public, anon;
revoke all on function public.riza_geri_al(text) from public, anon;
revoke all on function public.riza_durumum() from public, anon;
grant execute on function public.riza_ver(text, text, text, text) to authenticated;
grant execute on function public.riza_geri_al(text) to authenticated;
grant execute on function public.riza_durumum() to authenticated;

-- Son doğrulama: tabloda istemci yetkisi ve politika yok, RLS açık; üç işlev DEFINER, sabit search_path'li, anon ve PUBLIC kapalı, authenticated açık.
do $$
declare
  v_imza text;
  v_oid oid;
begin
  if not (select relrowsecurity from pg_class where oid = 'public.kullanici_riza'::regclass) then
    raise exception 'kullanici_riza: RLS kapali';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'kullanici_riza') then
    raise exception 'kullanici_riza: politika olmamali';
  end if;
  if has_table_privilege('anon', 'public.kullanici_riza', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     or has_table_privilege('authenticated', 'public.kullanici_riza', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     or exists (select 1 from pg_class c, aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a where c.oid = 'public.kullanici_riza'::regclass and a.grantee = 0) then
    raise exception 'kullanici_riza: istemci rolunde tablo yetkisi var';
  end if;
  if has_table_privilege('service_role', 'public.kullanici_riza', 'INSERT, UPDATE, DELETE, TRUNCATE') then
    raise exception 'kullanici_riza: service_role yazabiliyor (yalniz-ekleme DEFINER RPC ile)';
  end if;
  if not has_table_privilege('service_role', 'public.kullanici_riza', 'SELECT') then
    raise exception 'kullanici_riza: service_role okuyamiyor (gonderen uc okuyacak)';
  end if;
  foreach v_imza in array array['public.riza_ver(text,text,text,text)', 'public.riza_geri_al(text)', 'public.riza_durumum()'] loop
    v_oid := to_regprocedure(v_imza);
    if v_oid is null then
      raise exception '% yok', v_imza;
    end if;
    if exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.oid = v_oid and a.grantee = 0) then
      raise exception '% PUBLIC icin acik', v_imza;
    end if;
    if has_function_privilege('anon', v_oid, 'EXECUTE') then
      raise exception '% anon icin acik', v_imza;
    end if;
    if not has_function_privilege('authenticated', v_oid, 'EXECUTE') then
      raise exception '% authenticated icin kapali', v_imza;
    end if;
    if not exists (select 1 from pg_proc where oid = v_oid and prosecdef and 'search_path=pg_catalog, public' = any (proconfig)) then
      raise exception '% DEFINER degil ya da search_path sabit degil', v_imza;
    end if;
  end loop;
end $$;

commit;
