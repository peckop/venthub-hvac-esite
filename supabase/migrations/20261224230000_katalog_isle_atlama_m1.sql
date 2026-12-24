-- ALT-434 · M1: katalog_isle atlama sınıfı + satır-bağımlı katalog_tablo_kurali (panel yazım kapısı; paket yüklemesinin tek kapısı = EN YÜKSEK RİSK)
--
-- NİÇİN (plan: docs/plans/admin-panel-ortak-altyapi-2026-12-24.md §2.2-§2.3; cetvel: migration-safety-standard.md, rls-yetki-karari-standard.md)
--   Panel ürün ekleyip düzenleyecek (karar 12: tek kapı katalog_yukle korunur). UnoPIM paketi her yüklemede aynı SKU'ları kaynak='unopim' ile yeniden gönderir;
--   bugünkü motor kaynak ayrımı yapmaz, panelin elle eklediği satırı ezerdi. Doğrulayıcıda "atla" yapılamaz (çağıranı bilmez, tek hata partiyi 23514 ile düşürür),
--   bu yüzden atlama katalog_isle'de.
-- NE DEĞİŞİR (hepsi create or replace, imza aynı; ACL korunur)
--   1) katalog_isle: paket sınıfı (p) ve eski satırın kaynağı 'panel' ise satır ATLANIR: iş kurallarıyla doğrulanmaz, yazılmaz, partiyi bloklamaz (kolon ve anahtar
--      denetimleri atlamadan ÖNCE koşar: bilinmeyen kolonlu satır atlanmaz, hata olur). Rapor: ozet.atlandi sayacı, üst düzey 'atlanan' listesi
--      ("elle eklenmiş, atlandı"), satır işlemi 'atlandi'. Karar eski satırın kaynağına göre; gelen değere göre DEĞİL.
--      Alt satırlar sahibini izler: katalog_model_gorsel ve katalog_model_kademe'de ebeveyn model kaynak='panel' ise paket satırı da atlanır (yeni ya da var olan).
--      Paket, var olmayan SKU'yu kaynak='panel' ile ekleyemez (satır hatası; kuru koşu ile yazım ayrışmaz).
--      Panel sınıfı (y) katalog_model'de yazıcı kümeyi satıra göre alır (madde 2).
--   2) katalog_tablo_kurali(text, jsonb) YENİ aşırı yükleme: yeni satırda panel p ∪ y, eski kaynak 'panel' ise (p - kaynak) ∪ y, aksi hâlde yalnız y.
--      Tek parametreli sürüm DEĞİŞMEZ (tetik ve sayım bekçileri onu kullanır).
--   3) katalog_satir_dogrula: kaynak sahipliği değişmez (panel↔paket sahiplenme reddedilir).
--   4) katalog_dogrulama_tetik: paket etiketleri panel kaynaklı katalog_model satırına ve onun görsel/kademe satırlarına yazamaz (atlamayı dolanan doğrudan yazıma karşı savunma).
-- CANLI ÖLÇÜM (24 Aralık): katalog_model 1306 satır, hepsi kaynak='unopim' (1301 yayında, 5 taslak); kaynak NULL izinli, varsayılansız, CHECK yok → NULL = paket sahipli.
-- ETKİ: bugünkü paket yüklemeleri (panel satırı yok) davranışta DEĞİŞMEZ; rapor şemasına yalnız yeni anahtarlar eklenir (ozet.atlandi, atlanan).
-- GERİ ALMA: scripts/db/geri-alma/20261224230000_katalog_isle_atlama_m1.geri-al.sql (eski gövdeler; panel kaynaklı satır varsa önce DURUR).
-- ⛔ Kural 13: migration'lı PR yalnız Recep onayıyla birleşir. security-reviewer okuması zorunlu.

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- ─── 1) Tetik: paket etiketi panel satırına yazamaz ───
create or replace function "public"."katalog_dogrulama_tetik"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_tag text := nullif(current_setting('katalog.cagiran', true), '');
  v_h text[];
  v_t uuid := nullif(to_jsonb(new) ->> 'tenant_id', '')::uuid;
begin
  -- Etiket kapısı (KAZA KORUMASI, kanıt değil): RPC kapsamındaki tablolarda etiketsiz ya da kapalı liste dışı yazım reddedilir; service_role dahil.
  -- K19 (ALT-301): dördüncü etiket `stok_hareket` listeye eklendi; yalnız Adım B'nin stok_hareket tetiği kurar. Kapsamı aşağıdaki blokla dardır.
  if public.katalog_tablo_kurali(tg_table_name::text) is not null then
    if v_tag is null or v_tag <> all (array['panel', 'katalog_betigi', 'unopim_paketi', 'stok_hareket']) then
      raise exception 'katalog: % tablosuna doğrudan yazım yasak; tek yol katalog_yukle (karar 413)', tg_table_name using errcode = '42501';
    end if;
  end if;
  -- M1 (ALT-434) savunma katmanı: panel kaynaklı katalog_model satırını paket etiketleri (katalog_betigi, unopim_paketi) ne ekleyebilir ne değiştirebilir.
  -- Asıl kapı katalog_isle'deki atlamadır; bu, atlamayı dolanan doğrudan yazımı düşürür.
  if tg_table_name = 'katalog_model' and v_tag in ('katalog_betigi', 'unopim_paketi')
     and ((to_jsonb(new) ->> 'kaynak') = 'panel' or (tg_op = 'UPDATE' and (to_jsonb(old) ->> 'kaynak') = 'panel')) then
    raise exception 'katalog: panel kaynaklı model satırını paket yazamaz (M1)' using errcode = '42501';
  end if;
  -- Alt satırlar da aynı sahibi izler: panel kaynaklı modelin görsel ve kademe satırlarını paket yazamaz (güvenlik okuması Ö2).
  if tg_table_name in ('katalog_model_gorsel', 'katalog_model_kademe') and v_tag in ('katalog_betigi', 'unopim_paketi')
     and exists (select 1 from public.katalog_model m
                  where m.tenant_id = v_t and m.id = nullif(to_jsonb(new) ->> 'model_id', '')::uuid and m.kaynak = 'panel') then
    raise exception 'katalog: panel kaynaklı modelin alt satırını paket yazamaz (M1)' using errcode = '42501';
  end if;
  -- K19 (ALT-301): `stok_hareket` etiketi YALNIZ katalog_model_stok.stok_adedi içindir. Her tabloda (kural kapsamı dışındakiler dahil) başka tablo ya da
  -- başka kolon 42501. UPDATE: stok_adedi ve updated_at (updated_at BEFORE tetiğiyle kendiliğinden değişir) dışındaki her kolon eskisiyle aynı kalmalı.
  -- INSERT: özet satırının anahtarı (model_id, tenant_id), stok_adedi ve varsayılan zaman damgaları dışındaki her kolon NULL olmalı (yeni kolonlar da
  -- varsayılan olarak kapalı: eklenen kolon NULL dışı gelirse reddedilir).
  if v_tag = 'stok_hareket' then
    if tg_table_name <> 'katalog_model_stok' then
      raise exception 'katalog: stok_hareket etiketi yalnız katalog_model_stok tablosunda geçerli (% için kullanıldı)', tg_table_name using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' then
      if (to_jsonb(new) - 'stok_adedi' - 'updated_at') is distinct from (to_jsonb(old) - 'stok_adedi' - 'updated_at') then
        raise exception 'katalog: stok_hareket etiketiyle yalnız stok_adedi yazılabilir (katalog_model_stok)' using errcode = '42501';
      end if;
    elsif exists (select 1 from jsonb_each(to_jsonb(new) - 'model_id' - 'tenant_id' - 'stok_adedi' - 'created_at' - 'updated_at') e where e.value <> 'null'::jsonb) then
      raise exception 'katalog: stok_hareket etiketiyle yalnız stok_adedi yazılabilir (katalog_model_stok yeni satır)' using errcode = '42501';
    end if;
  end if;
  -- Kiracı başına TEK kilit: bütün katalog yazımları serileşir (ters yön kuralları yarışmaz, satır kilidi sırası kilitlenme doğurmaz).
  perform pg_advisory_xact_lock(hashtextextended('katalog:' || coalesce(v_t::text, ''), 0));
  v_h := public.katalog_satir_dogrula(tg_table_name::text, to_jsonb(new), case when tg_op = 'UPDATE' then to_jsonb(old) end);
  if cardinality(v_h) > 0 then
    raise exception 'katalog: % doğrulaması reddetti: %', tg_table_name, array_to_string(v_h, '; ') using errcode = '23514';
  end if;
  return new;
end
$$;

-- ─── 2) Doğrulayıcı: kaynak sahipliği değişmez ───
CREATE OR REPLACE FUNCTION "public"."katalog_satir_dogrula"("p_tablo" "text", "p_satir" "jsonb", "p_eski" "jsonb" DEFAULT NULL::"jsonb") RETURNS "text"[]
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $_$
declare
  v_h text[] := '{}'::text[];
  v_t uuid := nullif(p_satir ->> 'tenant_id', '')::uuid;
  v_id uuid := nullif(p_satir ->> 'id', '')::uuid;
  v_rel regclass := to_regclass('public.' || quote_ident(p_tablo));
  v_yayin boolean := coalesce(p_satir ->> 'durum' = 'yayinda', false);
  v_eski_yayin boolean := coalesce(p_eski ->> 'durum' = 'yayinda', false);
  v_gecis boolean;
  k record;
  v_n int;
  v_dd text;
  v_where text;
  v_degisti boolean;
  v_kol text;
  v_en text;
  v_liste text[];
  v_pt jsonb;
  v_x numeric;
  v_prev numeric;
  v_ust uuid;
  v_kd int;
  v_ukd int;
begin
  if v_rel is null or v_t is null then
    return array['doğrulama: tablo ya da tenant_id yok'];
  end if;
  v_gecis := v_yayin and not v_eski_yayin;

  -- (A) FK kenarları pg_constraint'ten: ebeveyn VAR mı (kiracı bağlı) ve yayına geçişte ebeveyn YAYINDA mı. MATCH SIMPLE: FK kolonlarından biri
  -- boşsa denetlenmez (ust_aile_id, kume_id gibi isteğe bağlılar).
  for k in
    select c.conname,
           c.confrelid = c.conrelid as kendine,
           c.confrelid::regclass::text as ebeveyn,
           (select array_agg(a.attname::text order by u.ord) from unnest(c.conkey) with ordinality u(n, ord)
              join pg_attribute a on a.attrelid = c.conrelid and a.attnum = u.n) as cks,
           (select array_agg(a.attname::text order by u.ord) from unnest(c.confkey) with ordinality u(n, ord)
              join pg_attribute a on a.attrelid = c.confrelid and a.attnum = u.n) as pks
      from pg_constraint c
     where c.contype = 'f' and c.conrelid = v_rel and c.confrelid <> 'public.tenants'::regclass
     order by c.conname
  loop
    -- Kendine referans (kategori.ust_id): politikada kendine başvuru özyineleme verir, bu yüzden görünürlük kuralı YAZMA tarafındadır: satır yayından
    -- çekilirken yayında çocuğu varsa reddedilir. Satırın kendi FK kolonları boş olsa da (kademe-1 kategori) çocukları olabilir: MATCH SIMPLE atlamasından ÖNCE.
    if k.kendine and v_eski_yayin and not v_yayin and p_eski is not null then
      v_where := (select string_agg(format('c.%I = (jsonb_populate_record(null::%s, $1)).%I', ck, v_rel::text, pk), ' and ')
                    from unnest(k.pks, k.cks) u(pk, ck));
      execute format('select count(*) from %s c where %s and c.durum = ''yayinda''', v_rel::text, v_where) into v_n using p_eski;
      if v_n > 0 then
        v_h := v_h || 'yayında çocuk satırı olan satır yayından çekilemez (önce çocuklar)'::text;
      end if;
    end if;
    -- MATCH SIMPLE: herhangi bir FK kolonu boşsa atla
    if exists (select 1 from unnest(k.cks) ck where p_satir -> ck is null or jsonb_typeof(p_satir -> ck) = 'null') then
      continue;
    end if;
    v_where := (select string_agg(format('p.%I = (jsonb_populate_record(null::%s, $1)).%I', pk, v_rel::text, ck), ' and ')
                  from unnest(k.pks, k.cks) u(pk, ck));
    execute format('select count(*), max(p.durum) from %s p where %s', k.ebeveyn, v_where) into v_n, v_dd using p_satir;
    if v_n = 0 then
      v_h := v_h || ('ebeveyn kaydı yok: ' || array_to_string(array(select ck from unnest(k.cks) ck where ck <> 'tenant_id'), ', '));
      continue;
    end if;
    if p_tablo <> 'katalog_model_fiyat' and v_yayin then
      v_degisti := p_eski is not null and exists (
        select 1 from unnest(k.cks) ck where (p_eski ->> ck) is distinct from (p_satir ->> ck));
      if (v_gecis or v_degisti) and v_dd is distinct from 'yayinda' then
        v_h := v_h || ('yayındaki satırın ebeveyni yayında değil: ' || array_to_string(array(select ck from unnest(k.cks) ck where ck <> 'tenant_id'), ', '));
      end if;
    end if;
  end loop;

  -- (B) Yayında EN etiket ve ad zorunlu (karar 413; taslakta boş kalabilir).
  v_en := case p_tablo
            when 'katalog_kategori' then 'ad_en' when 'katalog_aile' then 'ad_en' when 'katalog_model' then 'ad_en'
            when 'uygulama_alani' then 'ad_en' when 'uygulama_bolumu' then 'ad_en' when 'uygulama_mahal' then 'ad_en'
            when 'katalog_ozellik_grup' then 'etiket_en' when 'katalog_ozellik' then 'etiket_en' when 'katalog_ozellik_deger' then 'etiket_en'
            else null end;
  if v_yayin and v_en is not null and btrim(coalesce(p_satir ->> v_en, '')) = '' then
    v_h := v_h || ('yayında ' || v_en || ' zorunlu');
  end if;

  -- (C) Adres dondurma (cetvel §4): yayındaki satırın slug'ı değiştirilemez (boştan dolduruma izin).
  if v_eski_yayin and p_eski is not null then
    foreach v_kol in array case p_tablo
        when 'icerik_yazi' then array['slug_tr', 'slug_en'] when 'katalog_marka' then array['slug']
        when 'katalog_kategori' then array['slug_tr', 'slug_en'] when 'katalog_ust_aile' then array['slug_tr', 'slug_en']
        when 'katalog_aile' then array['slug_tr', 'slug_en'] when 'katalog_model' then array['slug_tr', 'slug_en']
        else '{}'::text[] end
    loop
      if (p_eski ->> v_kol) is not null and (p_satir ->> v_kol) is distinct from (p_eski ->> v_kol) then
        v_h := v_h || ('yayındaki satırın adresi (slug) değiştirilemez: ' || v_kol);
      end if;
    end loop;
  end if;

  -- (D) Tabloya özgü kurallar
  if p_tablo = 'katalog_kategori' then
    v_ust := nullif(p_satir ->> 'ust_id', '')::uuid;
    if v_ust is not null then
      select c.kademe into v_ukd from public.katalog_kategori c where c.tenant_id = v_t and c.id = v_ust;
      if v_ukd is not null and (p_satir ->> 'kademe')::int <> v_ukd + 1 then
        v_h := v_h || 'kademe, üst kategorinin kademesi + 1 olmalı'::text;
      end if;
      if exists (select 1 from public.katalog_aile a where a.tenant_id = v_t and a.kategori_id = v_ust)
         or exists (select 1 from public.katalog_kategori_aile_baglanti b where b.tenant_id = v_t and b.kategori_id = v_ust) then
        v_h := v_h || 'üst kategoride seri var: yaprak kategorinin altına kategori eklenemez'::text;
      end if;
    end if;
    if p_eski is not null and v_id is not null
       and ((p_eski ->> 'kademe') is distinct from (p_satir ->> 'kademe') or (p_eski ->> 'ust_id') is distinct from (p_satir ->> 'ust_id'))
       and (exists (select 1 from public.katalog_kategori c where c.tenant_id = v_t and c.ust_id = v_id)
            or exists (select 1 from public.katalog_kategori_baglanti b where b.tenant_id = v_t and (b.ebeveyn_id = v_id or b.kategori_id = v_id))) then
      v_h := v_h || 'altında ya da bağlantısında kategori olan kategorinin kademesi ve üstü değiştirilemez'::text;
    end if;

  elsif p_tablo = 'katalog_kategori_baglanti' then
    select c.kademe, c.ust_id into v_kd, v_ust from public.katalog_kategori c
     where c.tenant_id = v_t and c.id = nullif(p_satir ->> 'kategori_id', '')::uuid;
    select c.kademe into v_ukd from public.katalog_kategori c
     where c.tenant_id = v_t and c.id = nullif(p_satir ->> 'ebeveyn_id', '')::uuid;
    if v_kd is not null and v_ukd is not null and v_kd <> v_ukd + 1 then
      v_h := v_h || 'bağlantı: kategorinin kademesi ebeveynin kademesi + 1 olmalı'::text;
    end if;
    if v_ust is not null and v_ust = nullif(p_satir ->> 'ebeveyn_id', '')::uuid then
      v_h := v_h || 'bağlantı: ebeveyn zaten birincil ebeveyn (ust_id)'::text;
    end if;
    if exists (select 1 from public.katalog_aile a where a.tenant_id = v_t and a.kategori_id = nullif(p_satir ->> 'ebeveyn_id', '')::uuid) then
      v_h := v_h || 'bağlantı: ebeveyn kategoride seri var'::text;
    end if;

  elsif p_tablo = 'katalog_aile' then
    if exists (select 1 from public.katalog_kategori c where c.tenant_id = v_t and c.ust_id = nullif(p_satir ->> 'kategori_id', '')::uuid)
       or exists (select 1 from public.katalog_kategori_baglanti b where b.tenant_id = v_t and b.ebeveyn_id = nullif(p_satir ->> 'kategori_id', '')::uuid) then
      v_h := v_h || 'kategori yaprak değil: seri yalnız yaprak kategoriye bağlanır'::text;
    end if;


  elsif p_tablo = 'katalog_kategori_aile_baglanti' then
    if exists (select 1 from public.katalog_kategori c where c.tenant_id = v_t and c.ust_id = nullif(p_satir ->> 'kategori_id', '')::uuid)
       or exists (select 1 from public.katalog_kategori_baglanti b where b.tenant_id = v_t and b.ebeveyn_id = nullif(p_satir ->> 'kategori_id', '')::uuid) then
      v_h := v_h || 'kategori yaprak değil: seri yalnız yaprak kategoriye bağlanır'::text;
    end if;
    if exists (select 1 from public.katalog_aile a where a.tenant_id = v_t and a.id = nullif(p_satir ->> 'aile_id', '')::uuid
                  and a.kategori_id = nullif(p_satir ->> 'kategori_id', '')::uuid) then
      v_h := v_h || 'seri zaten bu kategoride (birincil kategori)'::text;
    end if;

  elsif p_tablo = 'katalog_model' then
    -- M1 (ALT-434): kaynak sahipliği değişmez. Panel satırı paketle, paket (ya da NULL kaynaklı) satır panelle sahiplenilemez.
    if p_eski is not null
       and coalesce((p_eski ->> 'kaynak') = 'panel', false) is distinct from coalesce((p_satir ->> 'kaynak') = 'panel', false) then
      v_h := v_h || 'kaynak değiştirilemez: panel kaynaklı satır paketle, paket kaynaklı satır panelle sahiplenilemez'::text;
    end if;
    select array_agg(x order by x) into v_liste
      from jsonb_object_keys(coalesce(p_satir -> 'teknik', '{}'::jsonb)) x
     where not exists (select 1 from public.katalog_ozellik o where o.tenant_id = v_t and o.anahtar = x);
    if v_liste is not null then
      v_h := v_h || ('katalog_ozellik sözlüğünde olmayan teknik anahtar: ' || array_to_string(v_liste[1:5], ', '));
    end if;
    if v_gecis and not exists (select 1 from public.katalog_model_gorsel g where g.tenant_id = v_t and g.model_id = v_id and g.durum <> 'arsiv') then
      v_h := v_h || 'yayına geçen modelin görseli yok (katalog_model_gorsel)'::text;
    end if;
    -- Satıştaki model (yayında ve teklif modu kapalı): geçerli standart fiyat şart. Geçiş anında denetlenir; fiyatın sonradan sona ermesi okuma tarafıdır.
    if v_yayin and coalesce((p_satir ->> 'teklif_modu')::boolean, true) = false
       and (v_gecis or (p_eski ->> 'teklif_modu') is distinct from (p_satir ->> 'teklif_modu'))
       and not exists (
         select 1 from public.katalog_model_fiyat f
           join public.katalog_fiyat_listesi l on l.tenant_id = f.tenant_id and l.id = f.liste_id
          where f.tenant_id = v_t and f.model_id = v_id and l.kod = 'standart' and l.aktif and l.durum <> 'arsiv'
            and f.durum <> 'arsiv' and f.net > 0 and f.gecerli_bas <= now() and (f.gecerli_bit is null or f.gecerli_bit > now())) then
      v_h := v_h || 'satıştaki modelin geçerli standart fiyatı yok'::text;
    end if;

  elsif p_tablo = 'katalog_model_gorsel' then
    -- Medya host kısıtı M1'de CHECK olarak durur (katalog_model_gorsel_yol_medya_ck); motor onu pg_constraint'ten türetir, burada yinelenmez.
    -- Yayındaki modelin son görseli arşive çekilemez.
    if p_eski is not null and (p_eski ->> 'durum') <> 'arsiv' and (p_satir ->> 'durum') = 'arsiv'
       and exists (select 1 from public.katalog_model m where m.tenant_id = v_t and m.id = nullif(p_satir ->> 'model_id', '')::uuid and m.durum = 'yayinda')
       and not exists (select 1 from public.katalog_model_gorsel g
                        where g.tenant_id = v_t and g.model_id = nullif(p_satir ->> 'model_id', '')::uuid and g.id <> v_id and g.durum <> 'arsiv') then
      v_h := v_h || 'yayındaki modelin son görseli arşive çekilemez'::text;
    end if;

  elsif p_tablo = 'katalog_aile_uygulama' then
    if p_eski is not null and (p_eski ->> 'durum') <> 'arsiv' and (p_satir ->> 'durum') = 'arsiv'
       and exists (select 1 from public.katalog_aile a where a.tenant_id = v_t and a.id = nullif(p_satir ->> 'aile_id', '')::uuid and a.durum = 'yayinda')
       and not exists (select 1 from public.katalog_aile_uygulama u
                        where u.tenant_id = v_t and u.aile_id = nullif(p_satir ->> 'aile_id', '')::uuid and u.id <> v_id and u.durum <> 'arsiv') then
      v_h := v_h || 'yayındaki serinin son uygulama etiketi arşive çekilemez'::text;
    end if;

  elsif p_tablo = 'katalog_model_kademe' then
    foreach v_kol in array array['egri_pq', 'egri_pw'] loop
      if jsonb_typeof(p_satir -> v_kol) = 'array' then
        v_prev := null;
        for v_pt in select e from jsonb_array_elements(p_satir -> v_kol) e loop
          -- (plpgsql IF ... THEN gövdesinde CASE'in kendi THEN'i ayrıştırmayı bozar; koşul parantez içinde)
          if not (case when jsonb_typeof(v_pt) = 'array'
                       then jsonb_array_length(v_pt) = 2 and jsonb_typeof(v_pt -> 0) = 'number' and jsonb_typeof(v_pt -> 1) = 'number'
                       else false end) then
            v_h := v_h || (v_kol || ': her nokta [x, y] sayı çifti olmalı');
            exit;
          end if;
          v_x := (v_pt ->> 0)::numeric;
          if v_prev is not null and v_x <= v_prev then
            v_h := v_h || (v_kol || ': x değerleri artan olmalı');
            exit;
          end if;
          v_prev := v_x;
        end loop;
      end if;
    end loop;

  elsif p_tablo in ('uygulama_alani', 'uygulama_mahal') then
    -- A12 (adres-semasi-standard): (dil, yol) benzersizliği uygulama-alanlari/ önekinde mekân (mahal) ve bina (alan) birlikte.
    foreach v_kol in array array['adres_tr', 'adres_en'] loop
      if btrim(coalesce(p_satir ->> v_kol, '')) <> '' then
        execute format(
          'select (select count(*) from public.uygulama_alani a where a.tenant_id = $1 and a.%1$I = $2 and not ($3 = ''uygulama_alani'' and a.id is not distinct from $4))'
          ' + (select count(*) from public.uygulama_mahal m where m.tenant_id = $1 and m.%1$I = $2 and not ($3 = ''uygulama_mahal'' and m.id is not distinct from $4))', v_kol)
          into v_n using v_t, p_satir ->> v_kol, p_tablo, v_id;
        if v_n > 0 then
          v_h := v_h || ('adres çakışması (A12, dil ve yol benzersiz): ' || v_kol);
        end if;
      end if;
    end loop;
  end if;

  return v_h;
end
$_$;

-- ─── 3) Satıra bağlı yazıcı küme ───
create or replace function public.katalog_tablo_kurali(p_tablo text, p_eski jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  -- M1 (ALT-434): satıra bağlı yazıcı kümesi. Yalnız katalog_model'de değişir:
  --   p_eski NULL (yeni satır)        → panel hem p hem y kolonlarını yazar (kaynak='panel' çağıranda zorunlu kılınır);
  --   p_eski.kaynak = 'panel'         → panel p'nin kaynak HARİÇ tamamını ve y'yi yazar (elle eklenen ürün düzenlenir);
  --   diğer (unopim, NULL, ...)       → yalnız y (bugünkü kural).
  select case
           when p_tablo = 'katalog_model' and (p_eski is null or (p_eski ->> 'kaynak') = 'panel') then
             jsonb_set(k.kural, '{y}', to_jsonb(array(
               select distinct x from jsonb_array_elements_text((k.kural -> 'p') || (k.kural -> 'y')) x
                where p_eski is null or x <> 'kaynak')))
           else k.kural
         end
    from (select public.katalog_tablo_kurali(p_tablo) as kural) k
$$;

-- ─── 4) Motor: atlama + satır-bağımlı yazıcı küme ───
CREATE OR REPLACE FUNCTION "public"."katalog_isle"("p_tenant_id" "uuid", "p_tablo" "text", "p_satirlar" "jsonb", "p_sinif" "text", "p_yaz" boolean) RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $_$
declare
  v_kural jsonb := public.katalog_tablo_kurali(p_tablo);
  v_rel regclass := to_regclass('public.' || quote_ident(p_tablo));
  v_p text[]; v_y text[]; v_k text[]; v_w text[];
  v_sistem constant text[] := array['id', 'tenant_id', 'created_at', 'updated_at'];
  v_kolonlar text[]; v_notnull text[];
  v_pk text;
  v_varsayilan jsonb := '{}'::jsonb;
  v_check_sql text;
  v_uniq jsonb;
  v_toplam int; v_i int; v_j int;
  v_satir jsonb; v_h text[]; v_u text[]; v_islem text; v_fark jsonb; v_anahtar jsonb; v_eski jsonb; v_aday jsonb; v_norm jsonb; v_payload jsonb;
  v_arr jsonb; v_where text; v_kolon text; v_ihlal text[]; v_vals text[]; v_key text; v_ifadeler text[]; v_dup boolean;
  v_satirlar jsonb := '[]'::jsonb; v_yazilacak jsonb := '[]'::jsonb; v_gorulen jsonb := '{}'::jsonb;
  v_ekle int := 0; v_guncelle int := 0; v_degismez int := 0; v_hata int := 0; v_uyari int := 0;
  r record; u jsonb; w jsonb; v_cols text; v_db text[]; v_gelen text[];
  v_tavan int;
  v_atlandi int := 0; v_atlanan jsonb := '[]'::jsonb; v_w_orj text[]; v_w_gen text[]; v_ks jsonb; v_w_satir text[];
  v_sil uuid[] := '{}'::uuid[]; v_silinecek jsonb := '[]'::jsonb; v_silinen int := 0; v_haric text := '';
begin
  if v_kural is null or v_rel is null then
    raise exception 'katalog: % tablosu bu RPC kapsamında değil', p_tablo using errcode = '22023';
  end if;
  if p_satirlar is null or jsonb_typeof(p_satirlar) <> 'array' then
    raise exception 'katalog: p_satirlar bir JSON dizisi olmalı' using errcode = '22023';
  end if;
  v_toplam := jsonb_array_length(p_satirlar);
  -- Satır tavanı çağrı süresine göre: PostgREST bağlantısında statement_timeout 8 sn (gölge imajı: authenticator 8s, anon 3s, authenticated 8s).
  -- Gölgede ölçülen hız (satır başına): paket yazımı 5-8 ms, panel yayına alma 5-13 ms, değişmeyen satır 2 ms → tavanlar ~2x pay bırakır.
  -- Daha büyük yükleme çağıran tarafta parçalanır (her parça kendi işlemidir; parçalar arası bütünlük çağıranın işidir).
  v_tavan := case p_sinif when 'y' then 200 else 500 end;
  if v_toplam > v_tavan then
    raise exception 'katalog: en çok % satır (verilen %)', v_tavan, v_toplam using errcode = '54000';
  end if;
  -- Bayt tavanı: satır sayısı küçük kalıp tek satıra dev yük bindirmeyi (teknik içinde binlerce anahtar) kesin sınırlar.
  if octet_length(p_satirlar::text) > 4194304 then
    raise exception 'katalog: p_satirlar en çok 4 MB' using errcode = '54000';
  end if;
  v_p := array(select jsonb_array_elements_text(v_kural -> 'p'));
  v_y := array(select jsonb_array_elements_text(v_kural -> 'y'));
  v_k := array(select jsonb_array_elements_text(v_kural -> 'anahtar'));
  v_w := case p_sinif when 'p' then v_p else v_y end;
  v_w_orj := v_w;
  -- M1: panel + katalog_model'de yazılabilir küme SATIRA bağlıdır (eski satırın kaynağı). Satır bulunana dek kolon denetimi üst kümeyle (p ∪ y) yapılır,
  -- sonra satır bulununca katalog_tablo_kurali(p_tablo, p_eski) kümesine daraltılır (aşağıda).
  v_w_gen := case when p_tablo = 'katalog_model' and p_sinif = 'y' then array(select distinct x from unnest(v_p || v_y) x) else v_w end;
  if cardinality(v_w) = 0 then
    raise exception 'katalog: % tablosu bu kaynağın yazabildiği bir tablo değil', p_tablo using errcode = '42501';
  end if;

  -- Kiracı kilidi YAZIM bloğunda alınır (doğrulama bitip hata kalmadıktan sonra): geçersiz çağrılar kilidi hiç tutmaz (security-reviewer, 8 Aralık).
  -- Doğrulama kilitsiz okur; yarış ya tetikte (aynı kilit altında yeniden doğrulama) ya da veritabanı kısıtlarında kapanır.

  -- SSS: kategori başına SİL-YAZ. Partideki kategorilerin mevcut satırlarının tümü silinir, parti satırları eklenir. Mevcut satırlar
  -- veritabanı çakışması denetiminden ve anahtar eşlemesinden hariç tutulur (silinecekler); kimlikler her yüklemede yenilenir.
  if p_tablo = 'katalog_kategori_sss' then
    v_sil := array(select distinct (e ->> 'kategori_id')::uuid from jsonb_array_elements(p_satirlar) e
                    where jsonb_typeof(e) = 'object' and pg_input_is_valid(e ->> 'kategori_id', 'uuid'));
    v_haric := ' and t.kategori_id <> all ($4)';
    select coalesce(jsonb_agg(jsonb_build_object('kategori_id', k.kategori_id, 'mevcut', k.n) order by k.kategori_id), '[]'::jsonb), coalesce(sum(k.n), 0)::int
      into v_silinecek, v_silinen
      from (select s.kategori_id, count(*) n from public.katalog_kategori_sss s
             where s.tenant_id = p_tenant_id and s.kategori_id = any (v_sil) group by s.kategori_id) k;
  end if;

  select array_agg(a.attname::text order by a.attnum) into v_kolonlar
    from pg_attribute a where a.attrelid = v_rel and a.attnum > 0 and not a.attisdropped and a.attgenerated = '';
  select array_agg(a.attname::text order by a.attnum) into v_notnull
    from pg_attribute a where a.attrelid = v_rel and a.attnum > 0 and not a.attisdropped and a.attgenerated = '' and a.attnotnull;
  v_pk := case when 'id' = any (v_kolonlar) then 'id' else 'model_id' end;

  for r in
    select a.attname::text as ad, pg_get_expr(d.adbin, d.adrelid) as ifade
      from pg_attribute a join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
     where a.attrelid = v_rel and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
  loop
    execute 'select to_jsonb(' || r.ifade || ')' into w;
    v_varsayilan := v_varsayilan || jsonb_build_object(r.ad, w);
  end loop;

  select 'select array_remove(array[' || string_agg(
           format('case when %s is false then %L end', substring(pg_get_constraintdef(c.oid) from '^CHECK (.*?)( NOT VALID)?$'), c.conname), ', ')
           || ']::text[], null) from jsonb_populate_record(null::' || v_rel::text || ', $1)'
    into v_check_sql
    from pg_constraint c where c.conrelid = v_rel and c.contype = 'c';

  -- UNIQUE: kısıt ve ifade indeksleri (pg_index). 'id' içerenler (kiracı+kimlik) ve birincil anahtar atlanır.
  select coalesce(jsonb_agg(jsonb_build_object('ad', ic.relname, 'ifadeler', x.ifadeler, 'nnd', coalesce(i.indnullsnotdistinct, false))), '[]'::jsonb)
    into v_uniq
    from pg_index i
    join pg_class ic on ic.oid = i.indexrelid
    cross join lateral (select jsonb_agg(pg_get_indexdef(i.indexrelid, kk, true) order by kk) as ifadeler from generate_series(1, i.indnkeyatts) kk) x
   where i.indrelid = v_rel and i.indisunique and not i.indisprimary and i.indisvalid
     and i.indpred is null
     and not (x.ifadeler ? 'id');

  for v_i in 0 .. v_toplam - 1 loop
    v_satir := p_satirlar -> v_i;
    v_h := '{}'::text[]; v_u := '{}'::text[]; v_islem := null; v_fark := '{}'::jsonb; v_anahtar := '{}'::jsonb; v_eski := null; v_norm := null; v_payload := '{}'::jsonb;
    v_w := v_w_orj;
    begin
      if jsonb_typeof(v_satir) <> 'object' then
        v_h := array['satır bir JSON nesnesi olmalı'];
      else
        if v_satir ? 'tenant_id' then
          v_h := v_h || 'tenant_id satırda olamaz: kiracı yalnız p_tenant_id parametresinden gelir'::text;
        end if;
        for v_kolon in select jsonb_object_keys(v_satir) loop
          if v_kolon = 'tenant_id' then
            continue;
          elsif v_kolon = 'seriler' and p_tablo = 'katalog_ust_aile' then
            continue;  -- aileSayfa.seriler: yalnız denetim içindir, saklanmaz
          elsif v_kolon = any (v_sistem) then
            v_h := v_h || ('sistem kolonu yazılamaz: ' || v_kolon);
          elsif v_kolon = 'satis_kipi' and p_tablo = 'vitrin_ayari' then
            v_h := v_h || 'satis_kipi hiçbir kaynaktan yazılamaz (OPS hükmü; tek kaynak satis-kipi-gecis-standard)'::text;
          elsif not (v_kolon = any (v_kolonlar)) then
            v_h := v_h || ('bilinmeyen ya da yazılamayan kolon: ' || v_kolon);
          elsif v_kolon = any (v_w_gen) or v_kolon = any (v_k) then
            null;  -- yazıcı kümesinde ya da arama anahtarı
          else
            v_h := v_h || ('kolon bu kaynağın yazıcı kümesinde değil: ' || v_kolon
                           || case when v_kolon = any (v_p) then ' (paket kolonu)' when v_kolon = any (v_y) then ' (panel kolonu)' else ' (hiçbir kaynak yazamaz)' end);
          end if;
        end loop;
        foreach v_kolon in array v_k loop
          -- Boş bırakılabilir anahtar kolonu (ör. fiyat listesi segment, NULLS NOT DISTINCT) gönderilmezse NULL sayılır; NOT NULL olanlar açıkça gelmeli.
          if not (v_satir ? v_kolon) and v_kolon = any (v_notnull) then
            v_h := v_h || ('anahtar kolon eksik: ' || v_kolon);
          end if;
        end loop;

        if cardinality(v_h) = 0 then
          v_anahtar := coalesce((select jsonb_object_agg(kk, v_satir -> kk) from unnest(v_k) kk), '{}'::jsonb);
          v_where := case when cardinality(v_k) = 0 then 'true'
                          else (select string_agg(format('t.%1$I is not distinct from (jsonb_populate_record(null::%2$s, $2)).%1$I', kk, v_rel::text), ' and ') from unnest(v_k) kk) end;
          if p_tablo = 'katalog_kategori_sss' then
            v_arr := '[]'::jsonb;   -- sil-yaz: her parti satırı yeni satırdır
          else
            execute format('select coalesce(jsonb_agg(x), ''[]''::jsonb) from (select to_jsonb(t) as x from %s t where t.tenant_id = $1 and %s limit 2) s', v_rel::text, v_where)
              into v_arr using p_tenant_id, v_satir;
          end if;
          if jsonb_array_length(v_arr) > 1 then
            v_h := v_h || 'anahtar birden çok satırı eşliyor'::text;
          elsif jsonb_array_length(v_arr) = 1 then
            v_eski := v_arr -> 0;
          end if;
        end if;

        -- M1 (ALT-434): panel kaynaklı satır paketle ezilmez. Karar ESKİ satırın kaynağına göredir, gelen satırın değerine göre DEĞİL:
        -- paket her yüklemede kaynak='unopim' ve slug gönderir; gelen değere bakmak çakışan SKU'da paketin panel satırını sahiplenmesine yol açardı.
        -- NULL kaynak paket sahipli sayılır (canlıda 1306 satırın hepsi 'unopim'; NULL yok). Atlanan satır iş kurallarıyla doğrulanmaz, yazılmaz, partiyi bloklamaz.
        -- Kolon ve anahtar denetimleri (yukarıda) atlamadan ÖNCE koşar: bilinmeyen kolonlu panel SKU'su atlanmaz, satır hatası olur.
        if cardinality(v_h) = 0 and p_tablo = 'katalog_model' then
          if p_sinif = 'p' and v_eski is null and (v_satir ->> 'kaynak') = 'panel' then
            v_h := v_h || 'paket kaynak=panel yazamaz: panel kaynaklı satırı yalnız panel ekler'::text;
          elsif p_sinif = 'p' and v_eski is not null and (v_eski ->> 'kaynak') = 'panel' then
            v_islem := 'atlandi';
          elsif p_sinif = 'y' then
            v_ks := public.katalog_tablo_kurali(p_tablo, v_eski);
            v_w_satir := array(select jsonb_array_elements_text(v_ks -> 'y'));
            v_w := v_w_satir;
            foreach v_kolon in array array(select jsonb_object_keys(v_satir)) loop
              if v_kolon <> 'tenant_id' and not (v_kolon = any (v_w_satir)) and not (v_kolon = any (v_k)) then
                v_h := v_h || ('kolon bu satırın kaynağında panel tarafından yazılamaz: ' || v_kolon);
              end if;
            end loop;
            if v_eski is null and (v_satir ->> 'kaynak') is distinct from 'panel' then
              v_h := v_h || 'panel yeni satırda kaynak=panel yazmalı'::text;
            end if;
          end if;
        end if;

        -- Alt satırlar sahibini izler (güvenlik okuması Ö2): paket, panel kaynaklı modelin görsel ve kademe satırını yazmaz (yeni ya da var olan; atlanır).
        if cardinality(v_h) = 0 and p_sinif = 'p' and p_tablo in ('katalog_model_gorsel', 'katalog_model_kademe')
           and pg_input_is_valid(v_satir ->> 'model_id', 'uuid')
           and exists (select 1 from public.katalog_model m
                        where m.tenant_id = p_tenant_id and m.id = (v_satir ->> 'model_id')::uuid and m.kaynak = 'panel') then
          v_islem := 'atlandi';
        end if;

        if cardinality(v_h) = 0 and v_islem is distinct from 'atlandi' then
          v_payload := coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(v_satir) e where e.key = any (v_kolonlar) and e.key <> 'tenant_id'), '{}'::jsonb);
          if v_eski is null then
            -- Yeni satır: bütün kolonlar yazıcı kümesinde olmalı (arama anahtarı yalnız küme boşsa kabul: panel P tablosunda satır yaratamaz).
            foreach v_kolon in array array(select jsonb_object_keys(v_payload)) loop
              if not (v_kolon = any (v_w)) and not (v_kolon = any (v_k) and cardinality(v_p) = 0) then
                v_h := v_h || ('yeni satır yaratılamaz: kolon bu kaynağın kümesinde değil: ' || v_kolon);
              end if;
            end loop;
            v_aday := v_varsayilan || v_payload || jsonb_build_object('tenant_id', p_tenant_id);
            if 'id' = any (v_kolonlar) then
              v_aday := v_aday || jsonb_build_object('id', gen_random_uuid());
            end if;
          else
            v_aday := v_eski || v_payload;
          end if;
          execute format('select to_jsonb(jsonb_populate_record(null::%s, $1))', v_rel::text) into v_norm using v_aday;

          for v_kolon in select jsonb_object_keys(v_payload) loop
            if v_eski is null then
              v_fark := v_fark || jsonb_build_object(v_kolon, jsonb_build_object('yeni', v_norm -> v_kolon));
            elsif (v_eski -> v_kolon) is distinct from (v_norm -> v_kolon) then
              v_fark := v_fark || jsonb_build_object(v_kolon, jsonb_build_object('eski', v_eski -> v_kolon, 'yeni', v_norm -> v_kolon));
            end if;
          end loop;
          v_islem := case when v_eski is null then 'ekle' when v_fark = '{}'::jsonb then 'degismez' else 'guncelle' end;

          if v_islem <> 'degismez' and cardinality(v_h) = 0 then
            -- NOT NULL
            foreach v_kolon in array v_notnull loop
              if (v_norm -> v_kolon) is null or jsonb_typeof(v_norm -> v_kolon) = 'null' then
                v_h := v_h || ('zorunlu kolon boş: ' || v_kolon);
              end if;
            end loop;
            -- CHECK
            if v_check_sql is not null then
              execute v_check_sql into v_ihlal using v_norm;
              v_h := v_h || coalesce(array(select 'kısıt ihlali: ' || x from unnest(v_ihlal) x), '{}'::text[]);
            end if;
            -- UNIQUE (parti içi ve veritabanı) ve iş anahtarı tekrarı
            v_key := 'anahtar|' || (select coalesce(jsonb_agg(v_norm -> kk), '[]'::jsonb)::text from unnest(v_k) kk);
            if cardinality(v_k) > 0 then
              if v_gorulen ? v_key then
                v_h := v_h || ('parti içi tekrar: aynı anahtar satır ' || (v_gorulen ->> v_key) || ' ile aynı');
              else
                v_gorulen := v_gorulen || jsonb_build_object(v_key, v_i + 1);
              end if;
            end if;
            for u in select e from jsonb_array_elements(v_uniq) e loop
              v_ifadeler := array(select jsonb_array_elements_text(u -> 'ifadeler'));
              execute format('select array[%s]::text[] from jsonb_populate_record(null::%s, $1)',
                             (select string_agg(format('(%s)::text', x), ', ') from unnest(v_ifadeler) x), v_rel::text)
                into v_vals using v_norm;
              if (u ->> 'nnd')::boolean or not exists (select 1 from unnest(v_vals) z where z is null) then
                v_key := (u ->> 'ad') || '|' || v_vals::text;
                if v_gorulen ? v_key then
                  v_h := v_h || ('parti içi çakışma: ' || (u ->> 'ad') || ' (satır ' || (v_gorulen ->> v_key) || ' ile aynı)');
                else
                  v_gorulen := v_gorulen || jsonb_build_object(v_key, v_i + 1);
                end if;
                v_where := (select string_agg(format('(%s)::text is not distinct from $2[%s]', x, ord), ' and ') from unnest(v_ifadeler) with ordinality ux(x, ord));
                execute format('select exists (select 1 from %s t where t.tenant_id = $1 and %s and t.%I is distinct from (jsonb_populate_record(null::%s, $3)).%I%s)',
                               v_rel::text, v_where, v_pk, v_rel::text, v_pk, v_haric)
                  into v_dup using p_tenant_id, v_vals, v_norm, v_sil;
                if v_dup then
                  v_h := v_h || ('veritabanı çakışması: ' || (u ->> 'ad'));
                end if;
              end if;
            end loop;
            -- İş kuralları (FK dahil)
            v_h := v_h || public.katalog_satir_dogrula(p_tablo, v_norm, v_eski);
          end if;

          -- Uyarı sınıfı (ret değil): aileSayfa.seriler ile seri kayıtlarındaki ust_aile_id uyuşmuyorsa
          if p_tablo = 'katalog_ust_aile' and v_satir ? 'seriler' and v_eski is not null then
            if jsonb_typeof(v_satir -> 'seriler') = 'array' then
              v_gelen := array(select jsonb_array_elements_text(v_satir -> 'seriler') order by 1);
              v_db := array(select a.kod from public.katalog_aile a
                             where a.tenant_id = p_tenant_id and a.ust_aile_id = (v_eski ->> 'id')::uuid and a.durum <> 'arsiv' order by 1);
              if v_gelen is distinct from v_db then
                v_u := v_u || ('aileSayfa.seriler ile seri kayıtlarındaki ust_aile_id uyuşmuyor (uyarı; ret değil): yalnız listede: '
                               || coalesce(array_to_string(array(select x from unnest(v_gelen) x where x <> all (v_db)), ', '), '')
                               || ' | yalnız kayıtta: ' || coalesce(array_to_string(array(select x from unnest(v_db) x where x <> all (v_gelen)), ', '), ''));
              end if;
            else
              v_h := v_h || 'seriler bir dizi olmalı'::text;
            end if;
          end if;
        end if;
      end if;
    exception when others then
      v_h := v_h || ('satır işlenemedi: ' || sqlerrm);
    end;

    if cardinality(v_h) > 0 then
      v_hata := v_hata + 1;
    elsif v_islem = 'atlandi' then
      v_atlandi := v_atlandi + 1;
      v_atlanan := v_atlanan || jsonb_build_array(jsonb_build_object('sira', v_i + 1, 'anahtar', v_anahtar, 'neden', 'elle eklenmiş, atlandı'));
    elsif v_islem = 'ekle' then v_ekle := v_ekle + 1;
    elsif v_islem = 'guncelle' then v_guncelle := v_guncelle + 1;
    else v_degismez := v_degismez + 1;
    end if;
    if cardinality(v_u) > 0 then v_uyari := v_uyari + 1; end if;
    v_satirlar := v_satirlar || jsonb_build_array(jsonb_build_object(
      'sira', v_i + 1, 'islem', case when cardinality(v_h) > 0 then 'hata' else coalesce(v_islem, 'hata') end, 'niyet', v_islem,
      'anahtar', v_anahtar, 'hatalar', to_jsonb(v_h), 'uyarilar', to_jsonb(v_u), 'fark', v_fark));
    if p_yaz and cardinality(v_h) = 0 and v_islem in ('ekle', 'guncelle') then
      v_yazilacak := v_yazilacak || jsonb_build_array(jsonb_build_object(
        'islem', v_islem, 'payload', v_payload, 'fark', v_fark, 'pk', v_eski ->> v_pk));
    end if;
  end loop;

  -- YAZIM: yalnız istendiyse ve sıfır hata varsa. EXCEPTION bloğu yoktur: herhangi bir hata çağrıyı bütünüyle düşürür.
  if p_yaz and v_hata = 0 then
    -- Kiracı başına TEK kilit (doğrulama tetiğiyle aynı anahtar; aynı oturumda yeniden alınabilir).
    perform pg_advisory_xact_lock(hashtextextended('katalog:' || p_tenant_id::text, 0));
    if p_tablo = 'katalog_kategori_sss' and cardinality(v_sil) > 0 then
      perform set_config('katalog.silme', p_tablo, true);
      delete from public.katalog_kategori_sss s where s.tenant_id = p_tenant_id and s.kategori_id = any (v_sil);
      perform set_config('katalog.silme', '', true);
    end if;
    for v_j in 0 .. jsonb_array_length(v_yazilacak) - 1 loop
      w := v_yazilacak -> v_j;
      if w ->> 'islem' = 'ekle' then
        v_cols := (select string_agg(quote_ident(kk), ', ') from (select jsonb_object_keys(w -> 'payload') kk union select 'tenant_id') s);
        execute format('insert into %s (%s) select %s from jsonb_populate_record(null::%s, $1)', v_rel::text, v_cols, v_cols, v_rel::text)
          using (w -> 'payload') || jsonb_build_object('tenant_id', p_tenant_id);
      else
        v_cols := (select string_agg(quote_ident(kk), ', ') from jsonb_object_keys(w -> 'fark') kk);
        execute format('update %s t set (%s) = (select %s from jsonb_populate_record(null::%s, $1)) where t.tenant_id = $2 and t.%I = $3::uuid',
                       v_rel::text, v_cols, v_cols, v_rel::text, v_pk)
          using w -> 'payload', p_tenant_id, w ->> 'pk';
      end if;
    end loop;
  end if;

  return jsonb_build_object(
    'tablo', p_tablo, 'tenant_id', p_tenant_id, 'sinif', p_sinif, 'kuru_kosu', not p_yaz,
    'ok', v_hata = 0, 'yazildi', p_yaz and v_hata = 0,
    'ozet', jsonb_build_object('toplam', v_toplam, 'ekle', v_ekle, 'guncelle', v_guncelle, 'degismez', v_degismez, 'hata', v_hata, 'uyari', v_uyari, 'sil', v_silinen, 'atlandi', v_atlandi),
    'atlanan', v_atlanan,
    'silinecek_kategoriler', v_silinecek,
    'satirlar', v_satirlar);
end
$_$;

revoke all on function public.katalog_tablo_kurali(text, jsonb) from public, anon, authenticated, service_role;

commit;
