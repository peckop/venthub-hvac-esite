-- ALT-441: firma_ayar için denetim izi tetiği (TCKN, VKN, IBAN ve banka hesapları maskeli; tanınmayan alanlarda değerler gizli).
-- KAYNAK/CETVEL: docs/standards/migration-safety-standard.md, rls-yetki-karari-standard.md; emsal 20261215130000 denetim_izi_maskeli_yaz (sütun maskesi),
-- ALT-418/REC-292 denetim izi sözleşmesi. Tasarım bulgusu (TASARIM-PR-firma-yazma-govde): firma ayarı yazımında denetim izi yok.
-- GERİ ALMA: scripts/db/geri-alma/20261225100000_firma_ayar_denetim_izi.geri-al.sql (bir tetik ve iki işlev; denetim satırları SİLİNMEZ).
-- ⚠ GERİ ALMA SIRASI: 20261215130000'ün geri almasını (erp_maske_* işlevlerini düşürür) çalıştırmadan ÖNCE bu dosyanın geri alması koşulur;
-- aksi hâlde tckn/iban/banka listesi içeren her firma_ayar yazımı 42883 ile düşer (plpgsql gövdesi bağımlılık kaydetmez).
--
-- ⚠ MIGRATION İÇERİR: bu dosya prod'a otomatik uygulanır. Yalnız Recep onayıyla birleştirilir.
--
-- NİÇİN YENİ İŞLEV: denetim_izi_maskeli_yaz() KOLON maskeler; firma_ayar'da kişisel/finans değer deger jsonb'nin ANAHTARLARI içindedir
-- (firma.tckn, firma.belge_banka_hesaplari[], magaza.iban). Ortak işlevi jsonb anahtarı bilecek şekilde genişletmek cari tablolarının
-- tetiklerini riske atardı; bu yüzden aynı sözleşmeyle (fail-closed, search_path boş, hata yakalayıcı yok) küçük, ayrı bir işlev yazıldı.
-- SÖZLEŞME: satır kimliği = alan (firma_ayar birincil anahtarı (tenant_id, alan)); tenant_id satırdan; UPDATE'te yalnız deger (ya da satır kimliği)
-- değiştiyse yazılır (updated_at tek başına yazılmaz); önce/sonra maskeli; maske eşit ama ham değer farklıysa after.<anahtar>_degisti = true.
-- MASKE KAPSAMI (alan bazlı):
--   firma, magaza, bayi: tckn (son 4), vkn (son 4), iban (ilk 4 + son 4), belge_banka_hesaplari (her öğe ilk 4 + son 4; 15 karakterden kısa öğe "***").
--     Bu alanlarda CHECK (firma_ayar_bicim_gecerli) başka anahtarı reddeder; kalan künye anahtarları (adres, telefon, eposta...) YAYIMLANAN künyedir,
--     bilerek açık yazılır. Beklenmeyen tür (metin değil) "***".
--   gorunum, genel: CHECK anahtar kümesini sabitler (tema, renk, dil), hassas değer yok; olduğu gibi yazılır.
--   cari, donem, teklif, stok, bildirim (ve ileride eklenecek her alan): CHECK yok (else true); anahtar adı bilinmediği için HER DEĞER "***" yazılır,
--     anahtarlar görünür kalır; değer değiştiyse <anahtar>_degisti = true. Böylece "bildirim" alanına konacak SMTP parolası ya da kişisel veri kayda ham düşmez.
-- ÖLÇÜLDÜ (kod): apps/site içinde x-degisiklik-yontemi başlığını gönderen kod yok; başlık gönderilmezse comment'te yontem yok. Başlık istemci beyanıdır,
-- kanıt değildir (actor auth.uid()'den gelir, yöntem/oturum yalnız bilgi).
set lock_timeout = '5s';
set statement_timeout = '60s';

create or replace function public.firma_ayar_denetim_maskele(p_alan text, p_deger jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $f$
declare
  v jsonb := p_deger;
  k text;
begin
  if v is null or jsonb_typeof(v) <> 'object' then
    return v;
  end if;
  if p_alan in ('gorunum', 'genel') then
    return v;
  end if;
  if p_alan not in ('firma', 'magaza', 'bayi') then
    -- Tanınmayan/denetimsiz alan: değerler gizli, anahtarlar görünür.
    for k in select jsonb_object_keys(v) loop
      v := jsonb_set(v, array[k], '"***"'::jsonb);
    end loop;
    return v;
  end if;
  if v ? 'tckn' then
    v := jsonb_set(v, '{tckn}', case when jsonb_typeof(v -> 'tckn') = 'string'
      then to_jsonb(public.erp_maske_son4(v ->> 'tckn')) else '"***"'::jsonb end);
  end if;
  if v ? 'vkn' then
    v := jsonb_set(v, '{vkn}', case when jsonb_typeof(v -> 'vkn') = 'string'
      then to_jsonb(public.erp_maske_son4(v ->> 'vkn')) else '"***"'::jsonb end);
  end if;
  if v ? 'iban' then
    v := jsonb_set(v, '{iban}', case when jsonb_typeof(v -> 'iban') = 'string'
      then to_jsonb(public.erp_maske_ilk4_son4(v ->> 'iban')) else '"***"'::jsonb end);
  end if;
  if v ? 'belge_banka_hesaplari' then
    v := jsonb_set(v, '{belge_banka_hesaplari}', case when jsonb_typeof(v -> 'belge_banka_hesaplari') = 'array'
      then coalesce((
        select jsonb_agg(case when jsonb_typeof(e.value) = 'string' and char_length(e.value #>> '{}') >= 15
                              then to_jsonb(public.erp_maske_ilk4_son4(e.value #>> '{}')) else '"***"'::jsonb end order by e.ord)
          from jsonb_array_elements(v -> 'belge_banka_hesaplari') with ordinality as e(value, ord)
      ), '[]'::jsonb)
      else '"***"'::jsonb end);
  end if;
  return v;
end
$f$;
comment on function public.firma_ayar_denetim_maskele(text, jsonb) is
  'Saf yardımcı (denetim izi için): firma/magaza/bayi alanında tckn, vkn (son 4), iban ve belge_banka_hesaplari (ilk 4 + son 4; kısa öğe "***") maskelenir; gorunum/genel olduğu gibi; diğer her alanda bütün değerler "***". Yalnız firma_ayar_denetim_yaz çağırır. ALT-441.';
revoke all on function public.firma_ayar_denetim_maskele(text, jsonb) from public, anon, authenticated, service_role;

create or replace function public.firma_ayar_denetim_yaz()
returns trigger
language plpgsql
security definer
set search_path = ''
as $f$
declare
  v_eski jsonb;
  v_yeni jsonb;
  v_eski_m jsonb;
  v_yeni_m jsonb;
  v_before jsonb;
  v_after jsonb;
  v_a text;
  v_hdr text;
  v_yontem text;
  v_oturum text;
  v_ek text;
  v_tenant uuid;
  v_pk text;
begin
  v_hdr := nullif(current_setting('request.headers', true), '');
  if v_hdr is not null and pg_catalog.pg_input_is_valid(v_hdr, 'jsonb') then
    v_yontem := (v_hdr::jsonb) ->> 'x-degisiklik-yontemi';
    v_oturum := (v_hdr::jsonb) ->> 'x-degisiklik-oturumu';
  end if;
  if v_yontem is not null and v_yontem not in ('panel', 'liste', 'csv', 'yeniden_hesap', 'maliyet_yenileme', 'sistem') then
    v_yontem := null;
  end if;
  if v_oturum is not null and v_oturum !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    v_oturum := null;
  end if;
  -- yontem ve oturum İSTEMCİ BEYANIDIR, kanıt değildir (actor auth.uid()'den gelir).
  v_ek := case when v_yontem is not null then ' | yontem=' || v_yontem else '' end
       || case when v_oturum is not null then ' | oturum=' || v_oturum else '' end;

  v_eski := case when tg_op in ('UPDATE', 'DELETE') then old.deger end;
  v_yeni := case when tg_op in ('INSERT', 'UPDATE') then new.deger end;
  v_pk := coalesce(case when tg_op = 'DELETE' then old.alan else new.alan end, '');
  v_tenant := case when tg_op = 'DELETE' then old.tenant_id else new.tenant_id end;
  v_eski_m := public.firma_ayar_denetim_maskele(case when tg_op in ('UPDATE', 'DELETE') then old.alan end, v_eski);
  v_yeni_m := public.firma_ayar_denetim_maskele(case when tg_op in ('INSERT', 'UPDATE') then new.alan end, v_yeni);

  if tg_op = 'UPDATE' then
    -- Yalnız deger ya da satır kimliği (tenant_id, alan) değiştiyse yaz (updated_at tek başına yazılmaz); fark ham değerde, yazılan maskeli.
    if v_eski is not distinct from v_yeni and old.tenant_id = new.tenant_id and old.alan = new.alan then
      return new;
    end if;
    v_before := '{}'::jsonb;
    v_after := '{}'::jsonb;
    if old.tenant_id <> new.tenant_id or old.alan <> new.alan then
      v_before := jsonb_build_object('_satir_kimligi', jsonb_build_object('tenant_id', old.tenant_id, 'alan', old.alan));
      v_after := jsonb_build_object('_satir_kimligi', jsonb_build_object('tenant_id', new.tenant_id, 'alan', new.alan));
    end if;
    for v_a in select k from (select jsonb_object_keys(v_yeni) as k union select jsonb_object_keys(v_eski)) s
    loop
      if (v_yeni -> v_a) is distinct from (v_eski -> v_a) then
        v_before := v_before || jsonb_build_object(v_a, coalesce(v_eski_m -> v_a, 'null'::jsonb));
        v_after := v_after || jsonb_build_object(v_a, coalesce(v_yeni_m -> v_a, 'null'::jsonb));
        if (v_eski_m -> v_a) is not distinct from (v_yeni_m -> v_a) then
          v_after := v_after || jsonb_build_object(v_a || '_degisti', true);
        end if;
      end if;
    end loop;
  else
    v_before := v_eski_m;
    v_after := v_yeni_m;
  end if;

  -- Hata yakalayıcı YOK: fail-closed, kasıtlı (denetim yazılamazsa asıl yazım da düşer).
  insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
  values (
    auth.uid(), tg_table_name, v_pk, tg_op, v_before, v_after,
    'ALT-441 firma_ayar denetim izi. actor NULL ise BILINMIYOR demektir, sistem DEMEZ. session_user=' || session_user || v_ek,
    v_tenant
  );

  return case when tg_op = 'DELETE' then old else new end;
end;
$f$;
comment on function public.firma_ayar_denetim_yaz() is
  'ALT-441: firma_ayar denetim izi tetiği. row_pk = alan; deger alan bazlı maskeli (firma_ayar_denetim_maskele); UPDATE yalnız deger ya da satır kimliği değişince; maske eşit ama ham farklıysa <anahtar>_degisti. FAIL-CLOSED (denetim yazılamazsa yazım düşer).';
revoke all on function public.firma_ayar_denetim_yaz() from public, anon, authenticated, service_role;

drop trigger if exists denetim_izi_firma_ayar on public.firma_ayar;
create trigger denetim_izi_firma_ayar after insert or update or delete on public.firma_ayar
  for each row execute function public.firma_ayar_denetim_yaz();
