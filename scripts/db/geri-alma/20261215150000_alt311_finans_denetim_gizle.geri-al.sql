-- ALT-311 geri alma — 20261215150000_alt311_finans_denetim_gizle.sql. ELLE, tek işlem.
--
-- NE GERİ ALINIR: denetim_izi_yaz() ve denetim_izi_maskeli_yaz() gövdeleri önceki tanımlara BİREBİR döner (denetim_izi_yaz: baseline 2026-12-09 ve
-- 20261208120000_katalog_yukle_m2.sql tanımı, md5 b46118fdcbb66253848410facd94e394; denetim_izi_maskeli_yaz: 20261215130000_erp1b_cari_proje_yer.sql, md5
-- 026f192e67cdf747fe25c172dc33c7f9, \r silinmiş) ve üç tetik eski hâline döner: cari_finans ve cari_teminat denetim_izi_yaz(), cari_banka
-- denetim_izi_maskeli_yaz('maske:iban=ilk4_son4'). ACL, sahip ve search_path create or replace ile korunur.
-- NE KALIR: ERP-1b tabloları, veri ve ERP-1b migration'ları (bu dosya yalnız ALT-311'i geri alır; ERP-1b'yi tamamen geri almak geri2 sonra geri1'dir
-- ve bu dosyaya ihtiyaç duymaz: geri1 tabloları, tetikleri ve denetim_izi_maskeli_yaz'ı düşürür).
--
-- ⚠ GÜVENLİK GERİLEMESİDİR: geri aldıktan sonra cari_finans ve cari_teminat değerleri denetim izine yeniden AÇIK yazılır (admin_audit_log okuyucusu
-- finans değerini görür) ve denetim_izi_yaz tanımadığı bağımsız değişkeni yeniden sessizce yok sayar. Bu yüzden açık onay ister. Onay, dosyayı koşturan
-- OTURUMDA, dosyadan ÖNCE, OTURUM düzeyinde verilir (üçüncü bağımsız değişken false):
--   select set_config('alt311.geri_alma_onayi', 'evet', false);   -- sonra bu dosya aynı oturumda koşturulur
-- İşlem-yerel (true) onay İŞE YARAMAZ: dosya kendi begin;'iyle başlar ve onay ifadesi dosyanın İÇİNE, begin;'den sonraya konamaz (dosya değişirdi);
-- dosyadan önce verilen true onay işlem bitince kaybolur. Test aynı yöntemi kullanır (erp1b-cari-proje-pg.test.ts, geri3 kolu).
-- Onay yoksa ön-guard işlemi düşürür. Gövdeler bu dosyanın bildiği "yeni" tanım değilse (md5) işlem düşer: bilinmeyen bir gövdeyi ezmeyiz.
-- ledger satırı (public._migration_ledger) elle yönetilir: bu dosya dokunmaz.
-- SIRA: bu dosya ancak 20261215150000_alt311_finans_denetim_gizle.sql uygulanmışken anlamlıdır. scripts/db/rollback/20261208120000_katalog_yukle_m2_geri_al.sql
-- denetim_izi_yaz gövdesini eski tanıma yazar ve bu dosyanın tanımını ezer (bu dosya ondan ÖNCE geri alınır).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $geri_on$
declare
  v_md5 text;
begin
  if coalesce(current_setting('alt311.geri_alma_onayi', true), '') <> 'evet' then
    raise exception 'ALT-311 geri alma: guvenlik gerilemesi onayi yok (finans degerleri denetim izine yeniden acik yazilir); select set_config(''alt311.geri_alma_onayi'', ''evet'', true)'
      using errcode = 'P0001';
  end if;
  select md5(replace(p.prosrc, E'\r', '')) into v_md5 from pg_proc p where p.oid = to_regprocedure('public.denetim_izi_yaz()');
  if v_md5 is distinct from '751cba04882c31515056963973f89138' then
    raise exception 'ALT-311 geri alma: denetim_izi_yaz govdesi ALT-311 tanimi degil (md5 %); once 20261215150000_alt311_finans_denetim_gizle.sql uygulanmali', v_md5 using errcode = 'P0001';
  end if;
  select md5(replace(p.prosrc, E'\r', '')) into v_md5 from pg_proc p where p.oid = to_regprocedure('public.denetim_izi_maskeli_yaz()');
  if v_md5 is distinct from '523c4c829e1035ef9f5ee0c341de94e5' then
    raise exception 'ALT-311 geri alma: denetim_izi_maskeli_yaz govdesi ALT-311 tanimi degil (md5 %); once 20261215150000_alt311_finans_denetim_gizle.sql uygulanmali', v_md5 using errcode = 'P0001';
  end if;
  -- ALT-496: cari_yetkili tetiği gizli kipteyse (acik: taşır) bu dosya gövdeyi acik: tanımayan eski hâle çevirince cari_yetkili yazımı 22023 ile durur.
  if exists (
       select 1 from pg_trigger t
        where t.tgrelid = 'public.cari_yetkili'::regclass and not t.tgisinternal
          and t.tgfoid = to_regprocedure('public.denetim_izi_maskeli_yaz()')
     ) then
    raise exception 'ALT-311 geri alma: cari_yetkili denetim tetigi gizli kipte (ALT-496); once 20261231150000_denetim_izi_yetkili_eposta_gizli.geri-al.sql koşulmali' using errcode = 'P0001';
  end if;
end
$geri_on$;

create or replace function public.denetim_izi_yaz()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $f$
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
  v_cagiran text;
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

  -- ALT-245 M2: katalog_yukle işlem-yerel `katalog.cagiran` ayarını yazar; kapalı listedeki değer cagiran_kaynak kolonuna gider, başka her şey NULL.
  -- KANIT DEĞİL, ATIF YARDIMI: ham SQL oturumu ayarı taklit edebilir. Etiketsiz yazımı REDDETMEK bu fonksiyonun işi değil (kayıtçıdır; ret BEFORE tetikte).
  v_cagiran := nullif(current_setting('katalog.cagiran', true), '');
  if v_cagiran is not null and v_cagiran <> all (array['panel', 'katalog_betigi', 'unopim_paketi']) then
    v_cagiran := null;
  end if;

  v_eski := case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end;
  v_yeni := case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end;

  -- Satır kimliği ve tenant JSONB üzerinden okunur: olmayan alan hatası doğmaz (REC-292 notu).
  v_pk     := coalesce(v_yeni->>'id', v_eski->>'id',
                       case when tg_table_name = 'katalog_model_stok' then coalesce(v_yeni->>'model_id', v_eski->>'model_id') end);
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
    insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, cagiran_kaynak)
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
        || v_ek,
      v_cagiran
    );
  else
    insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id, cagiran_kaynak)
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
      v_tenant,
      v_cagiran
    );
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$f$;
comment on function public.denetim_izi_yaz() is
  'REC-292: DML denetim izi. FAIL-CLOSED (hata yakalayici YOK, kasitli). tenant ve id JSONB uzerinden okunur. REC-412 Faz 0.5: TG_ARGV atla:<kolon> / yontem:iste; istek basligi x-degisiklik-yontemi ve x-degisiklik-oturumu comment alanina yazilir (istemci beyani). TRUNCATE bu tetigi ATESLEMEZ. ALT-245 M2: katalog_yukle islem-yerel katalog.cagiran ayari (panel, katalog_betigi, unopim_paketi) admin_audit_log.cagiran_kaynak kolonuna yazilir; kanit degil atif yardimidir. katalog_model_stok satir kimligi model_id.';

create or replace function public.denetim_izi_maskeli_yaz()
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
  v_pk text;
  v_tenant uuid;
  v_before jsonb;
  v_after jsonb;
  v_anahtar text;
  v_atla text[] := array['updated_at'];
  v_maske jsonb := '{}'::jsonb;
  v_iste boolean := false;
  v_arg text;
  v_kolon text;
  v_bicim text;
  v_hdr text;
  v_yontem text;
  v_oturum text;
  v_ek text;
begin
  if tg_nargs > 0 then
    foreach v_arg in array tg_argv loop
      if v_arg like 'atla:%' then
        v_atla := v_atla || substr(v_arg, 6);
      elsif v_arg = 'yontem:iste' then
        v_iste := true;
      elsif v_arg like 'maske:%' and position('=' in v_arg) > 6 then
        v_kolon := substr(v_arg, 7, position('=' in v_arg) - 7);
        v_bicim := substr(v_arg, position('=' in v_arg) + 1);
        if v_kolon = '' or v_bicim not in ('ilk4_son4', 'son4') then
          raise exception 'denetim_izi_maskeli_yaz: bilinmeyen maske bicimi' using errcode = '22023';
        end if;
        v_maske := v_maske || jsonb_build_object(v_kolon, v_bicim);
      else
        raise exception 'denetim_izi_maskeli_yaz: bilinmeyen ya da bicimsiz bagimsiz degisken' using errcode = '22023';
      end if;
    end loop;
  end if;

  -- Başlıklar (PostgREST request.headers, anahtarlar küçük harf). Boş dize / geçersiz JSON / dışı değer = NULL.
  v_hdr := nullif(current_setting('request.headers', true), '');
  if v_hdr is not null and pg_catalog.pg_input_is_valid(v_hdr, 'jsonb') then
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

  v_eski := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_yeni := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;

  -- Her maske kolonu satırda bulunmalı (yazım hatası: değer açık yazılmasın ya da sessizce atlanmasın).
  for v_kolon in select jsonb_object_keys(v_maske)
  loop
    if not (coalesce(v_yeni, v_eski) ? v_kolon) then
      raise exception 'denetim_izi_maskeli_yaz: maske kolonu satirda yok' using errcode = '22023';
    end if;
  end loop;

  -- Maskeli kopyalar: ham JSON ile aynı, yalnız maske kolonları maskeli. jsonb_set katıdır: to_jsonb(NULL::text) SQL NULL verir ve
  -- tüm nesneyi NULL yapardı; bu yüzden NULL kolon açıkça JSON null olur.
  v_eski_m := v_eski;
  v_yeni_m := v_yeni;
  for v_kolon, v_bicim in select m.key, m.value from jsonb_each_text(v_maske) m
  loop
    if v_eski is not null then
      v_eski_m := jsonb_set(v_eski_m, array[v_kolon],
        coalesce(to_jsonb(case v_bicim
                            when 'ilk4_son4' then public.erp_maske_ilk4_son4(v_eski ->> v_kolon)
                            else public.erp_maske_son4(v_eski ->> v_kolon)
                          end), 'null'::jsonb));
    end if;
    if v_yeni is not null then
      v_yeni_m := jsonb_set(v_yeni_m, array[v_kolon],
        coalesce(to_jsonb(case v_bicim
                            when 'ilk4_son4' then public.erp_maske_ilk4_son4(v_yeni ->> v_kolon)
                            else public.erp_maske_son4(v_yeni ->> v_kolon)
                          end), 'null'::jsonb));
    end if;
  end loop;

  -- Satır kimliği ve tenant JSONB üzerinden okunur.
  v_pk := coalesce(v_yeni ->> 'id', v_eski ->> 'id');
  v_tenant := nullif(coalesce(v_yeni ->> 'tenant_id', v_eski ->> 'tenant_id'), '')::uuid;

  if tg_op = 'UPDATE' then
    -- Fark HAM değerlerde hesaplanır; yazılan değer maskelidir. Anlamlı değişiklik yoksa satır YAZILMAZ (no-op UPDATE elemesi).
    v_before := '{}'::jsonb;
    v_after := '{}'::jsonb;
    for v_anahtar in select jsonb_object_keys(v_yeni)
    loop
      if v_anahtar <> all (v_atla) and (v_yeni -> v_anahtar) is distinct from (v_eski -> v_anahtar) then
        v_before := v_before || jsonb_build_object(v_anahtar, v_eski_m -> v_anahtar);
        v_after := v_after || jsonb_build_object(v_anahtar, v_yeni_m -> v_anahtar);
        if v_maske ? v_anahtar and (v_eski_m -> v_anahtar) is not distinct from (v_yeni_m -> v_anahtar) then
          v_after := v_after || jsonb_build_object(v_anahtar || '_degisti', true);
        end if;
      end if;
    end loop;
    if v_after = '{}'::jsonb then
      return new;
    end if;
  else
    v_before := v_eski_m;
    v_after := v_yeni_m;
  end if;

  -- Hata yakalayıcı YOK: fail-closed, kasıtlı (denetim yazılamazsa asıl yazım da düşer).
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

  return case when tg_op = 'DELETE' then old else new end;
end;
$f$;
comment on function public.denetim_izi_maskeli_yaz() is
  'ALT-307 ERP-1b: denetim_izi_yaz ile aynı sözleşme + maske:<kolon>=<biçim> (ilk4_son4: IBAN, son4: TCKN/VKN). Fark ham değerde, yazılan maskeli; <kolon>_degisti işareti; NULL kolon JSON null; bilinmeyen argüman 22023. FAIL-CLOSED.';
revoke all on function public.denetim_izi_maskeli_yaz() from public, anon, authenticated, service_role;

drop trigger if exists denetim_izi_cari_finans on public.cari_finans;
create trigger denetim_izi_cari_finans after insert or update or delete on public.cari_finans
  for each row execute function public.denetim_izi_yaz();
drop trigger if exists denetim_izi_cari_teminat on public.cari_teminat;
create trigger denetim_izi_cari_teminat after insert or update or delete on public.cari_teminat
  for each row execute function public.denetim_izi_yaz();
drop trigger if exists denetim_izi_cari_banka on public.cari_banka;
create trigger denetim_izi_cari_banka after insert or update or delete on public.cari_banka
  for each row execute function public.denetim_izi_maskeli_yaz('maske:iban=ilk4_son4');

do $geri_son$
declare
  v_say integer;
begin
  if (select md5(replace(p.prosrc, E'\r', '')) from pg_proc p where p.oid = to_regprocedure('public.denetim_izi_yaz()')) <> 'b46118fdcbb66253848410facd94e394' then
    raise exception 'ALT-311 geri alma: denetim_izi_yaz govdesi onceki tanima donmedi' using errcode = 'P0001';
  end if;
  if (select md5(replace(p.prosrc, E'\r', '')) from pg_proc p where p.oid = to_regprocedure('public.denetim_izi_maskeli_yaz()')) <> '026f192e67cdf747fe25c172dc33c7f9' then
    raise exception 'ALT-311 geri alma: denetim_izi_maskeli_yaz govdesi onceki tanima donmedi' using errcode = 'P0001';
  end if;
  if has_function_privilege('anon', 'public.denetim_izi_maskeli_yaz()', 'execute') or has_function_privilege('authenticated', 'public.denetim_izi_maskeli_yaz()', 'execute')
     or has_function_privilege('service_role', 'public.denetim_izi_maskeli_yaz()', 'execute') then
    raise exception 'ALT-311 geri alma: denetim_izi_maskeli_yaz istemci ya da service_role icin acik' using errcode = '42501';
  end if;
  select count(*) into v_say
    from pg_trigger t
   where not t.tgisinternal
     and ((t.tgrelid = 'public.cari_finans'::regclass and t.tgname = 'denetim_izi_cari_finans' and t.tgfoid = 'public.denetim_izi_yaz()'::regprocedure)
       or (t.tgrelid = 'public.cari_teminat'::regclass and t.tgname = 'denetim_izi_cari_teminat' and t.tgfoid = 'public.denetim_izi_yaz()'::regprocedure)
       or (t.tgrelid = 'public.cari_banka'::regclass and t.tgname = 'denetim_izi_cari_banka' and t.tgfoid = 'public.denetim_izi_maskeli_yaz()'::regprocedure));
  if v_say <> 3 then
    raise exception 'ALT-311 geri alma: uc finans tetigi eski tanima donmedi (% / 3)', v_say using errcode = 'P0001';
  end if;
end
$geri_son$;

commit;
