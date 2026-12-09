-- ALT-245 M2 GERİ ALMA — katalog_yukle / katalog_onizle ve bağlı her şey kaldırılır; M1 durumu (tablolar, politikalar) geri gelir.
-- OTOMATİK UYGULANMAZ (supabase/migrations dışında). Elle, Recep sözüyle koşulur.
--
-- Ne zaman: M2 uygulandıktan sonra katalog yazımı beklenmedik biçimde reddediliyor ya da vitrin okuması bozuluyorsa (ör. çocuk görünürlüğü
-- politikası, iç kolon kilidi). Kolon kilidi geri alınınca iç kolonlar (kaynak, uygulama_kumesi.anahtar/onay/notu, uygulama_alani.onay,
-- vitrin_ayari.sirket/yasal_deger/satis_kipi) anon ve authenticated için YENİDEN AÇILIR (M1 durumu: tablo düzeyi SELECT): geri alma geçici olmalı.
-- İSTİSNA: M2'nin eklediği iki iç kolon (katalog_model.hiz_profili_kaynak, isi_egrisi_kaynak) M1'de yoktu; açılmazlar. Bunun için katalog_model'de
-- tablo düzeyi yerine kolon düzeyi SELECT verilir (iki iç kolon hariç hepsi); bedeli: anon/authenticated için o tabloda `select *` 42501 verir.
--
-- SIRA (önemli): (1) denetim_izi_yaz önce 20260929 gövdesine döner; (2) admin_audit_log'un sahte atıf kapısına dokunulmaz;
-- (3) tetikler, politika ve grant'ler (tablo listesi katalog_tablolar()'dan okunur, o yüzden fonksiyonlardan ÖNCE); (4) kısıtlar;
-- (5) fonksiyonlar.
--
-- DÜŞÜRÜLMEZ (veri taşıyabilir ya da kanıt taşır):
--   · admin_audit_log.cagiran_kaynak kolonu, admin_audit_log_cagiran_kaynak_ck kısıtı, admin_audit_log_cagiran_kapisi_tg tetiği ve
--     admin_audit_log_cagiran_kapisi() fonksiyonu: denetim kaydının atıf kanıtıdır, geri almayla silinmez (security-reviewer, 8 Aralık: kolonu
--     düşürmek M2 döneminde yazılmış atıf kayıtlarını yok eder). Eski denetim_izi_yaz kolona yazmaz, kolon yeni satırlarda NULL kalır. Kapı
--     tetiği YERİNDE KALIR: geri almadan sonra katalog.cagiran ayarını kimse yazmaz, bu yüzden kolona boş olmayan her değer 42501 ile reddedilir;
--     istemci geri alma sonrası da sahte atıf yazamaz (security-reviewer son fark, 3 düşük bulgudan biri).
--   · katalog_kategori_aile_baglanti tablosu (veri taşıyabilir) ve katalog_model.hiz_profili, hiz_profili_kaynak, isi_egrisi,
--     isi_egrisi_kaynak kolonları ile kısıtları. Bunlar yalnız bilerek, veri kaybı kabul edilerek elle düşürülür.
-- KAPALI KALIR: katalog_kategori_aile_baglanti M1'de yoktu; geri almada politikası ve select yetkisi kaldırılır, geri VERİLMEZ (tablo anon ve
-- authenticated için kapalı kalır; iç kolonu açığa çıkmaz).
-- Yenilenmeyen: uygulama_mahal tablo yorumundaki cümle (kozmetik).

begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- (1) denetim_izi_yaz: 20260929110000_fiyat_degisiklik_gunlugu.sql gövdesi (BAYT-AYNI; gölgede md5(prosrc) ile doğrulandı).
create or replace function public.denetim_izi_yaz()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_eski    jsonb;
  v_yeni    jsonb;
  v_pk      text;
  v_tenant  uuid;
  v_before  jsonb;
  v_after   jsonb;
  v_anahtar text;
  v_atla    text[] := array['updated_at'];
  v_iste    boolean := false;
  v_arg     text;
  v_hdr     text;
  v_yontem  text;
  v_oturum  text;
  v_ek      text;
begin
  -- TG_ARGV sözleşmesi: `atla:<kolon>` = diff'ten ele · `yontem:iste` = başlıksızda BILINMIYOR etiketi.
  if tg_nargs > 0 then
    foreach v_arg in array tg_argv loop
      if v_arg like 'atla:%' then
        v_atla := v_atla || substr(v_arg, 6);
      elsif v_arg = 'yontem:iste' then
        v_iste := true;
      end if;
    end loop;
  end if;

  -- Başlıklar (PostgREST `request.headers`, anahtarlar küçük harf). Boş dize / geçersiz JSON / dışı değer = NULL.
  v_hdr := nullif(current_setting('request.headers', true), '');
  if v_hdr is not null and pg_input_is_valid(v_hdr, 'jsonb') then
    v_yontem := (v_hdr::jsonb) ->> 'x-degisiklik-yontemi';
    v_oturum := (v_hdr::jsonb) ->> 'x-degisiklik-oturumu';
  end if;
  if v_yontem is not null
     and v_yontem not in ('panel', 'liste', 'csv', 'yeniden_hesap', 'maliyet_yenileme', 'sistem') then
    v_yontem := null;
  end if;
  if v_oturum is not null
     and v_oturum !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    v_oturum := null;
  end if;
  v_ek := case
            when v_yontem is not null then ' | yontem=' || v_yontem
            when v_iste then ' | yontem=BILINMIYOR'
            else ''
          end
       || case when v_oturum is not null then ' | oturum=' || v_oturum else '' end;

  v_eski := case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end;
  v_yeni := case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end;

  -- Satır kimliği ve tenant JSONB üzerinden okunur: olmayan alan hatası doğmaz (REC-292 notu).
  v_pk     := coalesce(v_yeni->>'id', v_eski->>'id');
  v_tenant := nullif(coalesce(v_yeni->>'tenant_id', v_eski->>'tenant_id'), '')::uuid;

  if tg_op = 'UPDATE' then
    -- NO-OP UPDATE ELEMESİ: `ON CONFLICT DO UPDATE` satır değişmese de tetiği ateşler; elenmezse tablo
    -- kendi gürültüsüyle dolar. `updated_at` her tabloda, ek elemeler `atla:` argümanıyla.
    v_before := '{}'::jsonb;
    v_after  := '{}'::jsonb;
    for v_anahtar in select jsonb_object_keys(v_yeni)
    loop
      if v_anahtar <> all (v_atla) and (v_yeni->v_anahtar) is distinct from (v_eski->v_anahtar) then
        v_before := v_before || jsonb_build_object(v_anahtar, v_eski->v_anahtar);
        v_after  := v_after  || jsonb_build_object(v_anahtar, v_yeni->v_anahtar);
      end if;
    end loop;

    -- Anlamlı değişiklik yoksa satır YAZILMAZ. Fail-open DEĞİL: yazılacak bir olgu yok.
    if v_after = '{}'::jsonb then
      return new;
    end if;
  else
    v_before := v_eski;
    v_after  := v_yeni;
  end if;

  -- ⛔Hata yakalayıcı YOK — fail-closed, kasıtlı (REC-292 OPS H1).
  if v_tenant is null then
    insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment)
    values (
      auth.uid(),
      tg_table_name,
      v_pk,
      tg_op,
      v_before,
      v_after,
      'REC-292 DML tetigi. actor NULL ise BILINMIYOR demektir, sistem DEMEZ. '
        || 'session_user=' || session_user
        || ' | tenant DAMGASI VARSAYILANDIR (tabloda tenant_id yok)'
        || v_ek
    );
  else
    insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
    values (
      auth.uid(),
      tg_table_name,
      v_pk,
      tg_op,
      v_before,
      v_after,
      'REC-292 DML tetigi. actor NULL ise BILINMIYOR demektir, sistem DEMEZ. '
        || 'session_user=' || session_user
        || v_ek,
      v_tenant
    );
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

comment on function public.denetim_izi_yaz() is
  'REC-292: DML denetim izi. FAIL-CLOSED (hata yakalayici YOK, kasitli). tenant ve id JSONB uzerinden okunur. '
  'REC-412 Faz 0.5: TG_ARGV atla:<kolon> / yontem:iste; istek basligi x-degisiklik-yontemi ve '
  'x-degisiklik-oturumu comment alanina yazilir (istemci beyani). TRUNCATE bu tetigi ATESLEMEZ.';

-- (2) admin_audit_log sahte atıf kapısı (admin_audit_log_cagiran_kapisi_tg + fonksiyonu) BİLEREK YERİNDE KALIR, bkz. başlık.
--     Geri almadan sonra katalog.cagiran hiçbir yerde yazılmaz; kapı boş olmayan her cagiran_kaynak değerini 42501 ile reddeder.

-- (3) tetikler (27 tablo x 3), politika ve grant: M1 durumuna döner (yeni tablo hariç, kapalı kalır; katalog_model'in iki yeni iç kolonu kapalı kalır)
do $f$
declare
  t text;
begin
  if to_regprocedure('public.katalog_tablolar()') is null then
    raise exception 'geri alma: katalog_tablolar() yok (M2 zaten geri alınmış olabilir)';
  end if;
  foreach t in array public.katalog_tablolar() loop
    execute format('drop trigger if exists %I on public.%I', 'zz_' || t || '_dogrula_tg', t);
    execute format('drop trigger if exists %I on public.%I', t || '_dogrula_tg', t);   -- eski ad (M2 ara sürümü)
    execute format('drop trigger if exists %I on public.%I', t || '_silme_engeli_tg', t);
    execute format('drop trigger if exists %I on public.%I', 'denetim_izi_' || t, t);
    if t = any (array['katalog_model_stok', 'katalog_fiyat_listesi', 'katalog_model_fiyat']) then
      continue;   -- kapalı tablolar M1'de de okuma politikası ve anon/authenticated yetkisi taşımaz
    end if;
    execute format('drop policy if exists %I on public.%I', t || '_okuma_yayinda', t);
    execute format('revoke select on table public.%I from anon, authenticated', t);   -- kolon düzeyi grant'leri de siler
    if t = 'katalog_kategori_aile_baglanti' then
      continue;   -- M1'de yoktu: politikasız ve yetkisiz (kapalı) kalır
    end if;
    execute format('create policy %I on public.%I for select to anon, authenticated using (tenant_id = (select public.jwt_tenant_id()) and durum = ''yayinda'')',
                   t || '_okuma_yayinda', t);
    if t = 'katalog_model' then
      -- M2'nin eklediği iç kolonlar (hiz_profili_kaynak, isi_egrisi_kaynak) M1'de yoktu: tablo düzeyi grant onları da açardı. Bu yüzden
      -- bu tabloda kolon düzeyi grant verilir (iki iç kolon hariç hepsi). Bedel: anon/authenticated için `select *` 42501 verir.
      execute format('grant select (%s) on table public.%I to anon, authenticated',
        (select string_agg(quote_ident(a.attname), ', ' order by a.attnum)
           from pg_attribute a
          where a.attrelid = ('public.' || quote_ident(t))::regclass and a.attnum > 0 and not a.attisdropped
            and a.attname <> all (array['hiz_profili_kaynak', 'isi_egrisi_kaynak'])), t);
    else
      execute format('grant select on table public.%I to anon, authenticated', t);
    end if;
  end loop;
end
$f$;

-- (5) kısıtlar (M1 tablolarındaki M2 eklemeleri)
alter table public.katalog_kategori_sss drop constraint if exists katalog_kategori_sss_sira_uq;
alter table public.uygulama_mahal drop constraint if exists uygulama_mahal_hikaye_gorsel_medya_ck;
comment on column public.uygulama_mahal.hikaye_gorsel is null;

-- (6) fonksiyonlar (bağımlılığın tersi sırada)
drop function if exists public.katalog_onizle(uuid, text, jsonb);
drop function if exists public.katalog_yukle(uuid, text, jsonb, text, boolean);
drop function if exists public.katalog_isle(uuid, text, jsonb, text, boolean);
drop function if exists public.katalog_satir_dogrula(text, jsonb, jsonb);
drop function if exists public.katalog_yetki_coz(uuid, text);
drop function if exists public.katalog_dogrulama_tetik();
drop function if exists public.katalog_silme_engeli();
drop function if exists public.katalog_ic_kolon(text, text);
drop function if exists public.katalog_tablo_kurali(text);
drop function if exists public.katalog_tablolar();

commit;
