-- STS-46 PR-A — SİTEDEN GELEN TALEP KAYDI: public.satis_talep + alan düzeyi yetki kararı erp_yetki_alan_k + saklama süresi ayarı
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NİÇİN (plan docs/plans/teklif-misafir-uc-genisletme-sts46-2026-12-22.md v4; OPS kararı 22 Aralık 2026)
-- ═════════════════════════════════════════════════════════════════════════════
-- Prototip kararı (7 Kasım): siteden gelen talep TEKLİF DEĞİL, ayrı kayıttır; teklif ondan türetilir (vh-talepler → B.talep).
-- Yeni sitenin "Teklif iste" formu (STS-45) A yolunda ürünlü, B yolunda yalnız ihtiyaç metniyle gelir; telefon isteğe bağlıdır.
-- venthub_quotes (§2.5 kimlik üçlüsü, NOT NULL telefon, ≥1 kalem) bunları taşıyamaz ve DEĞİŞTİRİLMEZ.
--
-- Şemada talep karşılığı yok (22 Aralık 2026, şema tabanı 2026-12-17 okundu): contact_messages genel iletişim formudur
-- (kalem ve yapılandırılmış alan yok), data_subject_requests KVKK haklarıdır.
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NE YAPAR (yalnız bunlar; mevcut hiçbir fonksiyon, tablo ya da cron DEĞİŞMEZ)
-- ═════════════════════════════════════════════════════════════════════════════
--  1) public.satis_talep: tenant kapsamlı talep kaydı. Telefon isteğe bağlı; "telefonla/WhatsApp ile dönün" seçilirse telefon
--     ZORUNLU (CHECK). B yolu ihtiyaç metni zorunlu. Her metin alanında uzunluk CHECK'i (service_role RLS'i atladığı için tek koruma
--     Edge olmasın; ERP-0 contact_messages_uzunluk_ck kalıbı).
--  2) RLS: anon ve authenticated için INSERT/UPDATE/DELETE RESTRICTIVE false (yazım yalnız service_role = uç). SELECT: kiracı ve
--     erp_yetki_alan_k('teklif','gor'). anon hiçbir yetki almaz; authenticated yalnız SELECT.
--  3) public.erp_yetki_alan_k(p_alan, p_eylem): ALAN düzeyi karar. erp_yetki_k yalnız MODÜL kararı verir ve 'satis' modülünü
--     siparis/lojistik/iade/teklif alanlarının herhangi birinde 'gör' yetkisi olan firma rolüne açar (depo ve servis de girer).
--     Talep tablosu ad, telefon ve e-posta taşıdığı için okuma yalnız TEKLİF alanında gör yetkisi olana ve sistem yöneticisine açılır.
--     Fail-closed: oturum yok, panelsiz (user) profil, kiracı yok, 'satis' paketi yok, rol çözülemedi, kayıt yok → false.
--  4) firma_ayar('teklif').talep_saklama_ay = 24 (ÖNERİ; resmi dayanak YOK, süre veri sorumlusunun politikasında gerekçeyle
--     belirlenir: KVKK m.4/2-d). Edge bu ayardan saklama_bitis'i hesaplar; ayar yoksa uç fail-closed (503). Sabit yazılmaz.
--
-- Bu migration TEK BAŞINA davranış değiştirmez: tabloyu yazan uç (PR-B) ve okuyan panel (STS-47) henüz yok.
--
-- GERİ ALMA: scripts/db/geri-alma/20261222100000_sts46_satis_talep.geri-al.sql (tablo doluysa onaysız reddeder).
--
-- DOĞRULAMA (merge sonrası, salt okuma):
--   select relrowsecurity from pg_class where oid = 'public.satis_talep'::regclass;                                  → true
--   has_function_privilege('anon', 'public.erp_yetki_alan_k(text,text)', 'EXECUTE')                                   → false
--   has_function_privilege('authenticated', 'public.erp_yetki_alan_k(text,text)', 'EXECUTE')                          → true
--   has_table_privilege('anon', 'public.satis_talep', 'SELECT')                                                       → false

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- ───────── 1) tablo ─────────
create table if not exists public.satis_talep (
  id                       uuid primary key default gen_random_uuid(),
  tenant_id                uuid not null references public.tenants (id),
  tur                      text not null default 'teklif',
  kaynak                   text not null default 'site',
  durum                    text not null default 'alindi',
  red_nedeni               text,
  yol                      text,
  ad                       text not null,
  eposta                   text,
  telefon                  text,
  firma                    text,
  rol                      text,
  donus_kanallari          text[] not null default '{}',
  il                       text,
  sektorler                text[] not null default '{}',
  proje_durumu             text,
  zaman                    text,
  proje_adi                text,
  ek_not                   text,
  muadil                   text,
  montaj                   text,
  siklik                   text,
  ihtiyac                  text,
  teknik                   jsonb,
  urunler                  jsonb not null default '[]'::jsonb,
  kvkk_aydinlatma_surumu   text not null,
  kvkk_onay_zamani         timestamptz not null,
  saklama_bitis            timestamptz not null,
  bildirim_durumu          text not null default 'beklemede',
  created_at               timestamptz not null default now(),

  constraint satis_talep_tur_ck             check (tur in ('teklif', 'geri-arama')),
  constraint satis_talep_kaynak_ck          check (kaynak in ('site', 'eposta', 'telefon', 'whatsapp', 'fuar')),
  constraint satis_talep_durum_ck           check (durum in ('alindi', 'teklif_hazirlaniyor', 'teklif_gonderildi', 'reddedildi', 'kapandi')),
  constraint satis_talep_red_nedeni_ck      check (red_nedeni is null or red_nedeni in ('stok-yok', 'kapsam-disi', 'fiyat', 'mukerrer', 'cevap-yok', 'diger')),
  constraint satis_talep_yol_ck             check (yol is null or yol in ('a', 'b')),
  constraint satis_talep_bildirim_ck        check (bildirim_durumu in ('beklemede', 'gitti', 'hata')),
  -- teklif talebinde yol zorunlu; A yolunda 1..50 ürün satırı; B yolunda ihtiyaç metni
  constraint satis_talep_teklif_yol_ck      check (tur <> 'teklif' or yol is not null),
  constraint satis_talep_a_urun_ck          check (yol is distinct from 'a' or jsonb_array_length(urunler) between 1 and 50),
  constraint satis_talep_b_ihtiyac_ck       check (yol is distinct from 'b' or (ihtiyac is not null and btrim(ihtiyac) <> '')),
  -- iletişim: e-posta ya da telefon; geri aramada ve telefon/WhatsApp dönüşünde telefon ZORUNLU (OPS kararı 22 Aralık)
  constraint satis_talep_iletisim_ck        check ((eposta is not null and btrim(eposta) <> '') or (telefon is not null and btrim(telefon) <> '')),
  constraint satis_talep_geri_arama_tel_ck  check (tur <> 'geri-arama' or (telefon is not null and btrim(telefon) <> '')),
  constraint satis_talep_kanal_tel_ck       check (not (donus_kanallari && array['telefon', 'whatsapp']::text[]) or (telefon is not null and btrim(telefon) <> '')),
  constraint satis_talep_kanal_kume_ck      check (donus_kanallari <@ array['eposta', 'telefon', 'whatsapp']::text[] and cardinality(donus_kanallari) <= 3),
  -- boyut sınırları (service_role RLS'i atlar; sınır tabloda da durur)
  constraint satis_talep_uzunluk_ck         check (
    char_length(ad) between 1 and 120
    and char_length(eposta) <= 200
    and char_length(telefon) <= 40
    and char_length(firma) <= 200
    and char_length(rol) <= 60
    and char_length(il) <= 60
    and char_length(proje_durumu) <= 30
    and char_length(zaman) <= 30
    and char_length(proje_adi) <= 200
    and char_length(ek_not) <= 4000
    and char_length(muadil) <= 10
    and char_length(montaj) <= 10
    and char_length(siklik) <= 20
    and char_length(ihtiyac) <= 4000
    and char_length(kvkk_aydinlatma_surumu) between 1 and 40
  ),
  constraint satis_talep_sektor_ck          check (cardinality(sektorler) <= 15 and octet_length(array_to_string(sektorler, ',')) <= 600),
  constraint satis_talep_urunler_ck         check (jsonb_typeof(urunler) = 'array' and octet_length(urunler::text) <= 65536),
  constraint satis_talep_teknik_ck          check (teknik is null or (jsonb_typeof(teknik) = 'object' and octet_length(teknik::text) <= 1024)),
  constraint satis_talep_saklama_ck         check (saklama_bitis > kvkk_onay_zamani and saklama_bitis <= kvkk_onay_zamani + interval '120 months'),
  -- ad yalnız boşluk olamaz; telefon biçimli olmalı ('telefonla dönün' kuralı anlamsız değerle geçmesin)
  constraint satis_talep_ad_dolu_ck         check (btrim(ad) <> ''),
  constraint satis_talep_telefon_bicim_ck   check (telefon is null or telefon ~ '^[+0-9 ()-]{7,40}$'),
  -- red nedeni yalnız 'reddedildi' durumunda bulunur ve reddedilen kayıtta zorunludur
  constraint satis_talep_red_durum_ck       check ((durum = 'reddedildi') = (red_nedeni is not null))
);

comment on table public.satis_talep is
  'Siteden gelen talep kaydı (STS-46; prototip vh-talepler). TEKLİF DEĞİL: teklif ondan türetilir. Yazım yalnız service_role (uç satis-talep-guest); okuma yalnız sistem yöneticisi (admin, super_admin, sales; OPS kabulü) ve teklif alanında gör yetkisi olan firma rolü (erp_yetki_alan_k). Kişisel veri içerir: saklama_bitis ayardan (firma_ayar teklif.talep_saklama_ay).';
comment on column public.satis_talep.kvkk_aydinlatma_surumu is 'Müşterinin onayladığı aydınlatma metninin sürümü; uç yazar.';
comment on column public.satis_talep.kvkk_onay_zamani is 'Aydınlatma onayının zamanı; uç now() ile yazar.';

create index if not exists satis_talep_kiraci_zaman_idx on public.satis_talep (tenant_id, created_at desc);

-- ───────── 2) alan düzeyi yetki kararı ─────────
-- erp_yetki_ic'in rol çözümüyle aynı kural, ama karar ALAN düzeyindedir: firma rolünde role_permissions.alan = p_alan ve bayrak;
-- sistem rolünde 'satis' modülü ve eylem rolün listesinde. Mevcut erp_* fonksiyonlarına DOKUNULMAZ.
create or replace function public.erp_yetki_alan_k(p_alan text, p_eylem text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $f$
declare
  v_uid uuid := auth.uid();
  v_kiraci uuid;
  v_profil_rol text;
  v_atanan uuid;
  v_rol_id uuid;
  v_sistem boolean;
  v_moduller text[];
  v_eylemler text[];
begin
  if v_uid is null or p_alan is null or p_eylem is null or p_eylem not in ('gor', 'ekle', 'degistir', 'sil') then
    return false;
  end if;

  select up.tenant_id, up.role::text
    into v_kiraci, v_profil_rol
    from public.user_profiles up
   where up.id = v_uid;

  if v_kiraci is null or v_profil_rol is null or v_profil_rol = 'user' then
    return false;
  end if;

  -- alan satış modülünün alanı olmalı; paket kapısı: satis modülü kiracının aboneliğinde olmalı
  if not public.erp_alan_modul_mu(p_alan, 'satis') then
    return false;
  end if;
  if not exists (select 1 from public.tenant_modules tm where tm.tenant_id = v_kiraci and tm.modul = 'satis') then
    return false;
  end if;

  select kr.rol_id into v_atanan
    from public.kullanici_rol kr
   where kr.tenant_id = v_kiraci and kr.kullanici_id = v_uid;

  if v_atanan is not null then
    select tr.id, tr.sistem, tr.moduller, tr.eylemler
      into v_rol_id, v_sistem, v_moduller, v_eylemler
      from public.tenant_roles tr
     where tr.tenant_id = v_kiraci and tr.id = v_atanan;
  else
    select tr.id, tr.sistem, tr.moduller, tr.eylemler
      into v_rol_id, v_sistem, v_moduller, v_eylemler
      from public.tenant_roles tr
     where tr.tenant_id = v_kiraci and tr.sistem and tr.kod = v_profil_rol;
  end if;

  if v_rol_id is null then
    return false;
  end if;

  if v_sistem then
    return coalesce('satis' = any (v_moduller) and p_eylem = any (v_eylemler), false);
  end if;

  return exists (
    select 1
      from public.role_permissions rp
     where rp.tenant_id = v_kiraci
       and rp.rol_id = v_rol_id
       and rp.alan = p_alan
       and (case p_eylem when 'gor' then rp.g when 'ekle' then rp.e when 'degistir' then rp.d else rp.s end)
  );
end
$f$;
comment on function public.erp_yetki_alan_k(text, text) is
  'Çağıran için ALAN + eylem kararı (erp_yetki_k modül düzeyindedir, bu alan düzeyindedir). FAIL-CLOSED: oturum yok, panelsiz profil, kiracı yok, satis paketi yok, rol çözülemedi, kayıt yok → false. Politikalarda (select public.erp_yetki_alan_k(...)) kalıbıyla çağrılır. STS-46.';
revoke all on function public.erp_yetki_alan_k(text, text) from public, anon, authenticated;
grant execute on function public.erp_yetki_alan_k(text, text) to authenticated;

-- ───────── 3) RLS ve yetkiler ─────────
alter table public.satis_talep enable row level security;

revoke all on table public.satis_talep from public, anon, authenticated;
grant select on table public.satis_talep to authenticated;
grant all on table public.satis_talep to service_role;

drop policy if exists satis_talep_yonetici_okur on public.satis_talep;
create policy satis_talep_yonetici_okur on public.satis_talep
  for select to authenticated
  using (
    tenant_id = (select public.erp_kiracim())
    and (select public.erp_yetki_alan_k('teklif', 'gor'))
  );

drop policy if exists satis_talep_yazma_yasak_ekle on public.satis_talep;
create policy satis_talep_yazma_yasak_ekle on public.satis_talep
  as restrictive for insert to anon, authenticated
  with check (false);

drop policy if exists satis_talep_yazma_yasak_guncelle on public.satis_talep;
create policy satis_talep_yazma_yasak_guncelle on public.satis_talep
  as restrictive for update to anon, authenticated
  using (false) with check (false);

drop policy if exists satis_talep_yazma_yasak_sil on public.satis_talep;
create policy satis_talep_yazma_yasak_sil on public.satis_talep
  as restrictive for delete to anon, authenticated
  using (false);

-- ───────── 4) saklama süresi ayarı (öneri; Edge buradan okur) ─────────
insert into public.firma_ayar (tenant_id, alan, deger)
select t.id, 'teklif', '{}'::jsonb from public.tenants t
on conflict (tenant_id, alan) do nothing;

update public.firma_ayar fa
   set deger = fa.deger || jsonb_build_object('talep_saklama_ay', 24)
 where fa.alan = 'teklif'
   and not (fa.deger ? 'talep_saklama_ay');

commit;
