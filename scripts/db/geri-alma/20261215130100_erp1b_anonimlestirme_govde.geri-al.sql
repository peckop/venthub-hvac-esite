-- ALT-307 ERP-1b geri alma — 20261215130100_erp1b_anonimlestirme_govde.sql. ELLE, tek işlem.
--
-- NE GERİ ALINIR: public.anonymize_user_personal_data(uuid, uuid, boolean) gövdesi önceki tanıma BİREBİR döner (20260816120000_kvkk_data_subject_requests.sql
-- satır 82-217). Doğrulama: prosrc md5 (\r silinmiş) e78aa5b47c1e2b1a57ce44fd2bfe8413, 5184 karakter. ACL, sahip ve açıklama `create or replace` ile korunur.
-- GERİ ALMA SONRASI: silme talebi cari.kullanici_id bağını koparmaz ve kullanici_tercih satırlarını silmez (KVKK kapsamı daralır); rapor bag_koparilan
-- anahtarını ve silinen.kullanici_tercih alanını üretmez. Veri değişikliği yoktur (hiçbir satır okunmaz, yazılmaz).
-- SIRA: ÖNCE bu dosya, SONRA 20261215130000_erp1b_cari_proje_yer.geri-al.sql (o dosyanın ön-guard'ı gövdenin erp_kvkk_temizle'yi çağırmadığını ölçer).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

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

  if p_dry_run then
    return v_rapor || jsonb_build_object('uygulandi', false);
  end if;

  -- ── Saklama yükümlülüğü OLMAYAN veri: silinir ────────────────────────────
  delete from public.user_addresses where user_id = p_user_id;
  delete from public.user_invoice_profiles where user_id = p_user_id;
  delete from public.shopping_carts where user_id = p_user_id;  -- cart_items CASCADE
  delete from public.user_projects where user_id = p_user_id;
  delete from public.wizard_selections where user_id = p_user_id;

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
do $geri_son$
declare
  v_src text;
begin
  select replace(p.prosrc, E'\r', '') into v_src
    from pg_proc p
   where p.oid = to_regprocedure('public.anonymize_user_personal_data(uuid,uuid,boolean)');
  if v_src is null then
    raise exception 'ALT-307 ERP-1b geri alma: anonymize_user_personal_data yok';
  end if;
  if md5(v_src) <> 'e78aa5b47c1e2b1a57ce44fd2bfe8413' then
    raise exception 'ALT-307 ERP-1b geri alma: govde onceki tanima donmedi (md5 %)', md5(v_src);
  end if;
  if has_function_privilege('anon', 'public.anonymize_user_personal_data(uuid,uuid,boolean)', 'execute') then
    raise exception 'ALT-307 ERP-1b geri alma: anon anonymize_user_personal_data cagirabiliyor';
  end if;
end
$geri_son$;

commit;
