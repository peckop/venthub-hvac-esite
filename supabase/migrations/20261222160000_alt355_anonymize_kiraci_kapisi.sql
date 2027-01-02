-- ALT-355 — KVKK anonymize_user_personal_data: KİRACI KAPISI + talep eşleşme kapısı + satır süzgeçleri + data_subject_requests.tenant_id varsayılanı
--
-- NİÇİN: fonksiyon SECURITY DEFINER'dır ve kiracıya bakmaz; ikinci kiracı açıldığında bir kiracının yöneticisi (ya da service_role çağrısı) başka kiracının
-- kullanıcısını SİLEBİLİRDİ (rls-yetki-karari-standard.md "Faz 2 işi" boşluğu). Bugün tek kiracı ve yalnız service_role çağırıyor: davranış farkı beklenmez.
-- Plan-challenger (22 Aralık) iki engelleyici buldu ve bu dosya ikisini de kapatır: (1) başlık canlı imzayla (varsayılanlı) yazılır; (2) data_subject_requests.tenant_id
-- kolonunun varsayılanı yoktu ve uygulama yazmıyordu (kolon NULL kalıyordu): kapı her müşteri talebini "başka kiracı" sayardı → varsayılan jwt_tenant_id() olur,
-- mevcut NULL satırlar varsayılan kiracıya bağlanır (tablo canlıda 0 satır; yine de yazılı). NOT NULL EKLENMEZ: tip dosyası ve şema tabanı değişmesin (varsayılan eki yetiyor).
--
-- DEĞİŞENLER (canlı gövde md5 c87867bde03e7f963318fbeea0e89ca0, 5932 karakter; yalnız EKLER: mevcut satırların sonuna kiracı süzgeci, yeni bloklar; hiçbir koşul gevşemez):
--   1) kiracı kapısı: profil kiracısı çağıranınkinden farklıysa; profilsizse ve user_projects varsa; venthub_orders, data_subject_requests, user_addresses,
--      user_invoice_profiles, shopping_carts, wizard_selections, cari, kullanici_tercih tablolarında başka kiracı satırı varsa → 'forbidden'
--   2) p_request_id doluysa talep bu kullanıcıya ve bu kiracıya ait olmalı
--   3) contact_messages sayımı/güncellemesi, silmeler, profil/sipariş/talep güncellemeleri ve sayımlar çağıran kiracıyla sınırlı (kapı ile yazım arası yarış için ikinci katman)
--   4) denetim satırı çağıran kiracının tenant_id'siyle yazılır; profil satırı kapıda kilitlenir (for update)
-- SINIR (yazılı): service_role çağrısında jwt_tenant_id() hep varsayılan kiracıdır (claim yok); çok kiracılı service_role için çağıran sunucu kodu kiracıyı açıkça
-- doğrulamalıdır (Faz 2, ayrı kayıt). user_projects'te tenant_id kolonu yok (ayrı şema işi). erp_kvkk_temizle gövdesi değişmez.
-- ACL, sahip ve açıklama create or replace ile korunur; bu dosya GRANT/REVOKE yazmaz (bekçi blokları denetler).
-- GERİ ALMA: scripts/db/geri-alma/20261222160000_alt355_anonymize_kiraci_kapisi.geri-al.sql (canlı gövde md5 ile geri yazılır; kolon varsayılanı kaldırılır).
-- ⛔ Kural 13: migration'lı PR yalnız Recep onayıyla birleşir (master'a girince prod'a otomatik uygulanır).
-- Dosya adı "_kvkk_" İÇERMEZ (kvkk-request-ledger.test.ts glob'u).

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

alter table public.data_subject_requests alter column tenant_id set default public.jwt_tenant_id();
update public.data_subject_requests set tenant_id = 'd3b07384-d113-495f-a558-8c38634e0000'::uuid where tenant_id is null;

-- Güvenlik incelemesi (22 Aralık, iki bağımsız tarama): tabloda GRANT ALL authenticated'a açık (tablo düzeyi grant kolon grant'ini geçersiz kılar), yani veri sahibi kendi
-- talebine İSTEDİĞİ tenant_id'yi yazabilirdi ve kapı bu kolonu okuyor. Veri sahibi kolu tenant_id'yi çağıranın kiracısına PİNLER (yönetici kolu aynı kalır:
-- yöneticiler güvenilir, kiracı kapsamlı yönetici politikaları Faz 2). Çıkan sonuç: kendi silmesini kendi engelleyemez; başka kiracıya talep yazamaz.
-- Anlam geri kalan her koşulda ALT-146 (20261103180000) ifadesiyle AYNIDIR; yalnız son satır eklenir.
alter policy p_dsr_insert on public.data_subject_requests
  with check (
    (select public.is_admin_user())
    or (
      user_id = (select auth.uid())
      and applicant_email = ((select auth.jwt()) ->> 'email')
      and status = 'received'::text
      and due_at = (received_at + '30 days'::interval)
      and outcome is null
      and completed_at is null
      and identity_verified_at is null
      and handled_by is null
      and retained_data_note is null
      and tenant_id = (select public.jwt_tenant_id())
    )
  );

create or replace function public.anonymize_user_personal_data(
  p_user_id uuid,
  p_request_id uuid default null,
  p_dry_run boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_retention_years int := 10;   -- VUK/TTK · legal.ts retentionOrders ile aynı olmalı
  v_cutoff timestamptz := now() - make_interval(years => v_retention_years);
  v_email text;
  v_rapor jsonb;
  v_saklanan int;
  v_anonim_siparis int;
  v_adres int; v_fatura_profil int; v_sepet int; v_proje int; v_sihirbaz int; v_iletisim int;
  v_erp jsonb;                   -- ALT-307 ERP-1b: erp_kvkk_temizle sayıları
  v_hedef_kiraci uuid;           -- ALT-355: hedef kullanıcının profil kiracısı (profil yoksa null)
  v_cagiran_kiraci uuid := public.jwt_tenant_id();   -- ALT-355: çağıranın kiracısı (service_role ve claim yoksa varsayılan kiracı)
begin
  if p_user_id is null then
    raise exception 'p_user_id zorunlu';
  end if;

  -- Yetki: bu fonksiyon SECURITY DEFINER'dır, kapı gövdededir.
  if not public.is_admin_user() then
    raise exception 'forbidden: yalnız yönetici anonimleştirebilir';
  end if;

  -- ALT-355 (1) KİRACI KAPISI: hedef kullanıcı başka kiracıya aitse ya da başka kiracıda verisi varsa DUR (silme geri alınamaz).
  -- Profil satırı kilitlenir (for update): kapıdan silmeye kadar profil kiracısı değişemez, cari/kullanici_tercih için yeni bağ eklenemez.
  -- Profil yoksa (v_hedef_kiraci null) kapı geçmez: tenant_id taşıyan tablolarda başka kiracıdaki satır aranır.
  -- user_projects'te tenant_id YOK: kiracısı yalnız profilden bilinir; profilsiz kullanıcının projesi varsa kiracısı bilinemez, DUR.
  select tenant_id into v_hedef_kiraci from public.user_profiles where id = p_user_id for update;
  if (v_hedef_kiraci is not null and v_hedef_kiraci is distinct from v_cagiran_kiraci)
     or (v_hedef_kiraci is null and exists (select 1 from public.user_projects where user_id = p_user_id))
     or exists (select 1 from public.venthub_orders        where user_id = p_user_id and tenant_id is distinct from v_cagiran_kiraci)
     or exists (select 1 from public.data_subject_requests where user_id = p_user_id and tenant_id is distinct from v_cagiran_kiraci)
     or exists (select 1 from public.user_addresses        where user_id = p_user_id and tenant_id is distinct from v_cagiran_kiraci)
     or exists (select 1 from public.user_invoice_profiles where user_id = p_user_id and tenant_id is distinct from v_cagiran_kiraci)
     or exists (select 1 from public.shopping_carts        where user_id = p_user_id and tenant_id is distinct from v_cagiran_kiraci)
     or exists (select 1 from public.wizard_selections     where user_id = p_user_id and tenant_id is distinct from v_cagiran_kiraci)
     or exists (select 1 from public.cari                  where kullanici_id = p_user_id and tenant_id is distinct from v_cagiran_kiraci)
     or exists (select 1 from public.kullanici_tercih      where kullanici_id = p_user_id and tenant_id is distinct from v_cagiran_kiraci)
  then
    raise exception 'forbidden: hedef kullanıcı başka kiracıya ait, başka kiracıda verisi var ya da kiracısı bilinemiyor';
  end if;

  -- ALT-355 (2) TALEP EŞLEŞME KAPISI: p_request_id doluysa o talep bu kullanıcıya ve bu kiracıya ait olmalı.
  if p_request_id is not null and not exists (
    select 1 from public.data_subject_requests r
     where r.id = p_request_id and r.user_id = p_user_id and r.tenant_id = v_cagiran_kiraci
  ) then
    raise exception 'forbidden: p_request_id bu kullanıcıya/kiracıya ait değil';
  end if;

  select email into v_email from auth.users where id = p_user_id;

  -- Saklama yükümlülüğü ALTINDAKİ siparişler: ELLENMEZ.
  select count(*) into v_saklanan
  from public.venthub_orders
  where user_id = p_user_id and created_at >= v_cutoff and tenant_id = v_cagiran_kiraci;

  -- Saklama süresi DOLMUŞ siparişler: kişisel alanlar anonimleştirilir; tutar, tarih ve
  -- kalemler KORUNUR — muhasebe gerçeği silinmez, yalnız kişiyle bağı koparılır.
  select count(*) into v_anonim_siparis
  from public.venthub_orders
  where user_id = p_user_id and created_at < v_cutoff and tenant_id = v_cagiran_kiraci;

  select count(*) into v_adres from public.user_addresses where user_id = p_user_id and tenant_id = v_cagiran_kiraci;
  select count(*) into v_fatura_profil from public.user_invoice_profiles where user_id = p_user_id and tenant_id = v_cagiran_kiraci;
  select count(*) into v_sepet from public.shopping_carts where user_id = p_user_id and tenant_id = v_cagiran_kiraci;
  select count(*) into v_proje from public.user_projects where user_id = p_user_id;
  select count(*) into v_sihirbaz from public.wizard_selections where user_id = p_user_id and tenant_id = v_cagiran_kiraci;
  select count(*) into v_iletisim from public.contact_messages
   where v_email is not null and lower(email) = lower(v_email)
     and tenant_id = v_cagiran_kiraci;   -- ALT-355 (3): yalnız çağıran kiracının iletişim mesajları
  -- ALT-307 ERP-1b: ERP kullanıcı bağları (cari.kullanici_id, kullanici_tercih). Yalnız sayar, yazmaz.
  v_erp := public.erp_kvkk_temizle(p_user_id, true);

  v_rapor := jsonb_build_object(
    'user_id', p_user_id,
    'dry_run', p_dry_run,
    'silinen', jsonb_build_object(
      'user_addresses', v_adres,
      'user_invoice_profiles', v_fatura_profil,
      'shopping_carts', v_sepet,
      'user_projects', v_proje,
      'wizard_selections', v_sihirbaz
    ),
    'anonimlestirilen', jsonb_build_object(
      'user_profiles', 1,
      'contact_messages', v_iletisim,
      'venthub_orders', v_anonim_siparis
    ),
    'saklanan', jsonb_build_object(
      'venthub_orders', v_saklanan,
      'sebep', format('VUK/TTK saklama yükümlülüğü — %s yıl', v_retention_years),
      'cutoff', v_cutoff
    )
  );
  -- ALT-307 ERP-1b: rapor eki. cari ticari kayıttır (silinmez): kullanici_id bağı koparılır, anonimleştirme değil.
  v_rapor := jsonb_set(v_rapor, '{silinen,kullanici_tercih}', to_jsonb((v_erp ->> 'kullanici_tercih')::int));
  v_rapor := v_rapor || jsonb_build_object('bag_koparilan', jsonb_build_object('cari_kullanici_id', (v_erp ->> 'cari_kullanici_id')::int));

  if p_dry_run then
    return v_rapor || jsonb_build_object('uygulandi', false);
  end if;

  -- ── Saklama yükümlülüğü OLMAYAN veri: silinir ────────────────────────────
  delete from public.user_addresses where user_id = p_user_id and tenant_id = v_cagiran_kiraci;
  delete from public.user_invoice_profiles where user_id = p_user_id and tenant_id = v_cagiran_kiraci;
  delete from public.shopping_carts where user_id = p_user_id and tenant_id = v_cagiran_kiraci;  -- cart_items CASCADE
  delete from public.user_projects where user_id = p_user_id;
  delete from public.wizard_selections where user_id = p_user_id and tenant_id = v_cagiran_kiraci;
  -- ALT-307 ERP-1b: ERP kullanıcı bağları (aynı işlem; bir ifade düşerse hepsi geri alınır).
  perform public.erp_kvkk_temizle(p_user_id, false);

  -- ── Kalması gereken kayıtlarda kişisel alanlar ────────────────────────────
  update public.user_profiles
     set full_name = null, phone = null, updated_at = now()
   where id = p_user_id and tenant_id = v_cagiran_kiraci;

  if v_email is not null then
    -- `email` ve `name` NOT NULL (2026-08-16'da prod şemasından doğrulandı) — NULL'a
    -- ÇEKİLEMEZ. İlk yazımı `email = null` idi ve migration temiz uygulanırdı; hata
    -- ancak ilk gerçek KVKK talebinde ortaya çıkardı. Bu yüzden kimliksizleştirici
    -- sabit bir değer yazılıyor; satır kimliği ekleniyor ki farklı kişilerin mesajları
    -- aynı adreste birleşip "tek kişi" gibi görünmesin.
    update public.contact_messages
       set name = '[ANONİMLEŞTİRİLDİ]',
           email = 'anonim+' || id::text || '@kvkk.local',
           phone = null,
           ip_address = null
     where lower(email) = lower(v_email)
       and tenant_id = v_cagiran_kiraci;   -- ALT-355 (3)
  end if;

  -- ── Saklama süresi DOLMUŞ siparişler ──────────────────────────────────────
  update public.venthub_orders
     set customer_name  = '[ANONİMLEŞTİRİLDİ]',
         customer_email = null,
         customer_phone = null,
         shipping_address = jsonb_build_object('anonim', true),
         billing_address  = jsonb_build_object('anonim', true),
         invoice_info     = jsonb_build_object('anonim', true),
         updated_at = now()
   where user_id = p_user_id and created_at < v_cutoff and tenant_id = v_cagiran_kiraci;

  insert into public.admin_audit_log (actor, table_name, row_pk, action, after, comment, tenant_id)
  values (
    auth.uid(), 'data_subject_requests', coalesce(p_request_id::text, p_user_id::text),
    'anonymize', v_rapor,
    'KVKK anonimleştirme — saklama yükümlülüğü altındaki siparişler korundu',
    v_cagiran_kiraci   -- ALT-355: denetim izi çağıran kiracının
  );

  if p_request_id is not null then
    update public.data_subject_requests
       set status = 'completed',
           completed_at = now(),
           handled_by = auth.uid(),
           retained_data_note = case
             when v_saklanan > 0 then format(
               '%s adet sipariş/fatura kaydı, VUK/TTK %s yıllık saklama yükümlülüğü nedeniyle '
               || 'silinmemiştir. Süre dolduğunda anonimleştirilir.', v_saklanan, v_retention_years)
             else null end,
           updated_at = now()
     where id = p_request_id and user_id = p_user_id and tenant_id = v_cagiran_kiraci;
  end if;

  return v_rapor || jsonb_build_object('uygulandi', true);
end;
$$;

-- Bekçiler: yetki kapalı kaldı, imza varsayılanlı kaldı, kolon varsayılanı yerinde.
do $$
begin
  if has_function_privilege('anon', 'public.anonymize_user_personal_data(uuid, uuid, boolean)', 'execute')
     or has_function_privilege('authenticated', 'public.anonymize_user_personal_data(uuid, uuid, boolean)', 'execute') then
    raise exception 'anon/authenticated execute edebiliyor';
  end if;
  if (select pronargdefaults from pg_proc where oid = 'public.anonymize_user_personal_data(uuid, uuid, boolean)'::regprocedure) <> 2 then
    raise exception 'anonymize imzası varsayılanlarını yitirdi';
  end if;
  if (select column_default from information_schema.columns
       where table_schema = 'public' and table_name = 'data_subject_requests' and column_name = 'tenant_id') is null then
    raise exception 'data_subject_requests.tenant_id varsayılanı yok';
  end if;
  if position('jwt_tenant_id' in coalesce((select with_check from pg_policies
       where schemaname = 'public' and tablename = 'data_subject_requests' and policyname = 'p_dsr_insert'), '')) = 0 then
    raise exception 'p_dsr_insert veri sahibi kolunda tenant_id pini yok';
  end if;
end $$;

commit;
