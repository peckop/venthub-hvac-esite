-- ALT-307 ERP-1b — KVKK: anonymize_user_personal_data gövdesi ERP kullanıcı bağlarını kapsar (cari.kullanici_id, kullanici_tercih)
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NİÇİN (plan docs/plans/erp-1b-sema-plani-2026-12-15.md v3 §8.2; ERP-1a 20261214083243_erp1a_yetki_ayar.sql :635 "ERP-1b'de kapsar" ertelemesi)
-- ═════════════════════════════════════════════════════════════════════════════
-- Değişen TEK mevcut nesne: public.anonymize_user_personal_data(uuid, uuid, boolean). Önceki tek gövde tanımı
-- 20260816120000_kvkk_data_subject_requests.sql:82-217 (prosrc md5 e78aa5b47c1e2b1a57ce44fd2bfe8413, 5184 karakter; \r\n → \n normalize).
-- Bu dosya AYNI gövdeyi, yalnız EKLEMELERLE yeniden yazar (hiçbir eski satır silinmez ya da değişmez):
--   A) declare:  v_erp jsonb;
--   B) sayım:    v_erp := public.erp_kvkk_temizle(p_user_id, true);       (dry-run dahil her çağrıda; yazmaz)
--   C) rapor:    silinen.kullanici_tercih ve yeni bag_koparilan.cari_kullanici_id (mevcut anonimlestirilen bloğu DEĞİŞMEZ)
--   D) gerçek:   perform public.erp_kvkk_temizle(p_user_id, false);      (silmelerin yanında, aynı işlem)
-- Başlık BYTE-AYNIDIR (KVKK bekçisi legal-promise-backing.test.ts `p_dry_run boolean default true` arar). ACL, sahip ve açıklama
-- `create or replace` ile korunur: bu dosya GRANT/REVOKE yazmaz.
-- cari ticari kayıttır (saklama yükümlülüğü): silinmez; kullanici_id bağı koparılır ve raporda bag_koparilan olarak görünür. cari_yetkili ve
-- cari_adres üçüncü kişi verisidir ve kalır: saklama kararı OPS-748 (Mevzuat) bekliyor.
-- Dosya adı `_kvkk_` İÇERMEZ: kvkk-request-ledger.test.ts glob'u *_kvkk_*.sql toplar ve ilk eşleşmeyi request_type CHECK'iyle karşılaştırır.
--
-- ═════════════════════════════════════════════════════════════════════════════
-- GERİ ALMA (scripts/db/geri-alma/20261215130100_erp1b_anonimlestirme_govde.geri-al.sql; elle, tek işlem)
-- ═════════════════════════════════════════════════════════════════════════════
-- Gövde önceki tanıma (20260816120000_kvkk_data_subject_requests.sql:82-217) BİREBİR döndürülür ve md5 doğrulanır. Bu dosya ÖNCE geri alınır,
-- sonra 20261215130000_erp1b_cari_proje_yer.sql (anonymize gövdesi erp_kvkk_temizle'yi çağırır). Veri değişikliği yoktur.

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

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
begin
  if p_user_id is null then
    raise exception 'p_user_id zorunlu';
  end if;

  -- Yetki: bu fonksiyon SECURITY DEFINER'dır, kapı gövdededir.
  if not public.is_admin_user() then
    raise exception 'forbidden: yalnız yönetici anonimleştirebilir';
  end if;

  select email into v_email from auth.users where id = p_user_id;

  -- Saklama yükümlülüğü ALTINDAKİ siparişler: ELLENMEZ.
  select count(*) into v_saklanan
  from public.venthub_orders
  where user_id = p_user_id and created_at >= v_cutoff;

  -- Saklama süresi DOLMUŞ siparişler: kişisel alanlar anonimleştirilir; tutar, tarih ve
  -- kalemler KORUNUR — muhasebe gerçeği silinmez, yalnız kişiyle bağı koparılır.
  select count(*) into v_anonim_siparis
  from public.venthub_orders
  where user_id = p_user_id and created_at < v_cutoff;

  select count(*) into v_adres from public.user_addresses where user_id = p_user_id;
  select count(*) into v_fatura_profil from public.user_invoice_profiles where user_id = p_user_id;
  select count(*) into v_sepet from public.shopping_carts where user_id = p_user_id;
  select count(*) into v_proje from public.user_projects where user_id = p_user_id;
  select count(*) into v_sihirbaz from public.wizard_selections where user_id = p_user_id;
  select count(*) into v_iletisim from public.contact_messages
   where v_email is not null and lower(email) = lower(v_email);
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
  delete from public.user_addresses where user_id = p_user_id;
  delete from public.user_invoice_profiles where user_id = p_user_id;
  delete from public.shopping_carts where user_id = p_user_id;  -- cart_items CASCADE
  delete from public.user_projects where user_id = p_user_id;
  delete from public.wizard_selections where user_id = p_user_id;
  -- ALT-307 ERP-1b: ERP kullanıcı bağları (aynı işlem; bir ifade düşerse hepsi geri alınır).
  perform public.erp_kvkk_temizle(p_user_id, false);

  -- ── Kalması gereken kayıtlarda kişisel alanlar ────────────────────────────
  update public.user_profiles
     set full_name = null, phone = null, updated_at = now()
   where id = p_user_id;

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
     where lower(email) = lower(v_email);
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
   where user_id = p_user_id and created_at < v_cutoff;

  insert into public.admin_audit_log (actor, table_name, row_pk, action, after, comment)
  values (
    auth.uid(), 'data_subject_requests', coalesce(p_request_id::text, p_user_id::text),
    'anonymize', v_rapor,
    'KVKK anonimleştirme — saklama yükümlülüğü altındaki siparişler korundu'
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
     where id = p_request_id;
  end if;

  return v_rapor || jsonb_build_object('uygulandi', true);
end;
$$;

-- ═════════════════════════════════════════════════════════════════════════════
-- UYGULAMA SONRASI NÖBETÇİSİ (do $guard$): gövde üç ekleme noktasını taşımalı, ziyaretçi çağıramamalı. Mantık kapısı DEĞİL (o CI testidir).
-- ═════════════════════════════════════════════════════════════════════════════
do $guard$
declare
  v_oid oid := to_regprocedure('public.anonymize_user_personal_data(uuid,uuid,boolean)');
  v_src text;
begin
  if v_oid is null then
    raise exception 'erp1b kvkk guard: anonymize_user_personal_data yok' using errcode = 'P0001';
  end if;
  select p.prosrc into v_src from pg_proc p where p.oid = v_oid;
  if position('public.erp_kvkk_temizle(p_user_id, true)' in v_src) = 0
     or position('public.erp_kvkk_temizle(p_user_id, false)' in v_src) = 0
     or position('bag_koparilan' in v_src) = 0 then
    raise exception 'erp1b kvkk guard: govde uc ekleme noktasini tasimiyor' using errcode = 'P0001';
  end if;
  if has_function_privilege('anon', v_oid, 'execute') then
    raise exception 'erp1b kvkk guard: anon anonymize_user_personal_data cagirabiliyor' using errcode = '42501';
  end if;
end
$guard$;

commit;

-- Merge sonrası canlı doğrulama (salt-okuma):
--   select position('erp_kvkk_temizle' in prosrc) > 0 from pg_proc where oid = 'public.anonymize_user_personal_data(uuid,uuid,boolean)'::regprocedure;   -- true
--   select has_function_privilege('anon', 'public.anonymize_user_personal_data(uuid,uuid,boolean)', 'execute');                                       -- false
