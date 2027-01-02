-- KTL-402 PR-B (TASLAK, birleştirme ayrı Recep onayı ister) · panel/paket sahiplik devri + panel serisi altına paket modeli
--
-- NİÇİN: KTL-392 panel kaynaklı marka/seri/model paketle ezilmesin diye atlama kurdu; iki boşluk kaldı: (1) panel serisi (aile kaynak='panel') altına aile_id ile
--   paket modeli EKLENEBİLİYORDU (yeni model atlanmıyor, hata da vermiyordu; seri sahibi panel, alt satırlar paket karışık kalırdı), (2) sahipliği geçirecek
--   açık bir yol yoktu (slug çakışmasında çözüm "devir ya da kod eşleme"; kod eşleme yalnız önkontrolü kapatır, PR-A).
-- KARAR (OPS, 2 Ocak 2027): çakışmada VARSAYILAN panel kazanır; devir yalnız açık bayrakla (bu fonksiyonu çağırmak) ve denetim kaydıyla olur.
-- NE DEĞİŞİR: (0) yeni tetik zz_katalog_model_aa_panel_seri_tg (kural kilit altında da işler); (a) katalog_isle create or replace (imza ve ACL aynı; 20270101160000 gövdesinden TEK ekleme bloğu: paket sınıfında yeni model, aile kaynağı panel ise
--   satır hatası "önce devredin"); (b) yeni katalog_sahiplik_devret(uuid,text,text,text,text,text) SECURITY DEFINER, yalnız service_role (katalog_yetki_coz kapısı).
--   Hiçbir veri, politika ve var olan tetik değişmez. Canlı ölçüm (2 Ocak, salt okuma): katalog_aile 105 satır hepsi design-katalog, panel 0 → bugün etkilenen kayıt yok.
-- KAPSAM DIŞI (karar bekler): aile_uygulama ve kategori_aile_baglanti alt satırlarında aynı soru; burada yalnız model.
-- GERİ ALMA: scripts/db/geri-alma/20270102140000_katalog_sahiplik_devri_panel_seri_modeli.geri-al.sql (katalog_isle 20270101160000 gövdesine döner, devir fonksiyonunu düşürür; yapılmış devirler geri alınmaz, veri).
-- TİP DOSYASI: yeni RPC imzası → src/types/database.types.ts (URUN) merge ile aynı saatte; şema tabanı aynı gün.
-- ⛔ Kural 13: migration'lı PR yalnız Recep onayıyla birleşir. GÖLGE SINAMASI (PG17, KTL-392 kalıbı) ve güvenlik incelemesi hazır olana dek TASLAK.

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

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

        -- KTL-392 (M1 genişletmesi): aynı atlama katalog_marka ve katalog_aile için de geçerli (panel sahiplik tetikleriyle kuru koşu ayrışmasın). M1 (ALT-434): panel kaynaklı satır paketle ezilmez. Karar ESKİ satırın kaynağına göredir, gelen satırın değerine göre DEĞİL:
        -- paket her yüklemede kaynak='unopim' ve slug gönderir; gelen değere bakmak çakışan SKU'da paketin panel satırını sahiplenmesine yol açardı.
        -- NULL kaynak paket sahipli sayılır (canlıda 1306 satırın hepsi 'unopim'; NULL yok). Atlanan satır iş kurallarıyla doğrulanmaz, yazılmaz, partiyi bloklamaz.
        -- Kolon ve anahtar denetimleri (yukarıda) atlamadan ÖNCE koşar: bilinmeyen kolonlu panel SKU'su atlanmaz, satır hatası olur.
        if cardinality(v_h) = 0 and p_tablo in ('katalog_model', 'katalog_marka', 'katalog_aile') then
          if p_sinif = 'p' and v_eski is null and (v_satir ->> 'kaynak') = 'panel' then
            v_h := v_h || 'paket kaynak=panel yazamaz: panel kaynaklı satırı yalnız panel ekler'::text;
          elsif p_sinif = 'p' and v_eski is not null and (v_eski ->> 'kaynak') = 'panel' then
            v_islem := 'atlandi';
          elsif p_sinif = 'p' and p_tablo <> 'katalog_model' and v_eski is not null and (v_satir ->> 'kaynak') = 'panel' then
            v_h := v_h || 'paket var olan satırın kaynağını panel yapamaz: panel kaynaklı satırı yalnız panel ekler'::text;
          elsif p_sinif = 'y' and p_tablo = 'katalog_model' then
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

        -- KTL-402: panel kaynaklı serinin altına paket modeli EKLENEMEZ (yeni model; satır hatası, sessiz devralma yok). Çakışmada varsayılan panel kazanır;
        -- sahiplik yalnız katalog_sahiplik_devret ile, açık gerekçe ve denetim kaydıyla geçer. Var olan modelin seriyi DEĞİŞTİRİP panel serisine taşınması da aynı hatadır (aile_id değişimi); seri aynı kalıyorsa KTL-392 atlaması geçerli. Aynı kural tetikte de var (yarış ve doğrudan yol).
        if cardinality(v_h) = 0 and p_sinif = 'p' and p_tablo = 'katalog_model'
           and (v_eski is null or (v_eski ->> 'aile_id') is distinct from (v_satir ->> 'aile_id'))
           and pg_input_is_valid(v_satir ->> 'aile_id', 'uuid')
           and exists (select 1 from public.katalog_aile a
                        where a.tenant_id = p_tenant_id and a.id = (v_satir ->> 'aile_id')::uuid and a.kaynak = 'panel') then
          v_h := v_h || 'panel kaynaklı serinin altına paket modeli eklenemez ya da taşınamaz: önce serinin sahipliğini devredin (katalog_sahiplik_devret)'::text;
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

-- ─── katalog_sahiplik_devret: panel ↔ paket sahiplik devri (yalnız marka ve seri; açık, gerekçeli, denetimli) ───────────────────
-- Kapı: katalog_yetki_coz(katalog_betigi) = yalnız service_role; authenticated/anon/public KAPALI. Tek satır, tek yön, açık gerekçe.
--   'pakete': eski kaynak 'panel' olmalı, yeni kaynak panel olmayan kapalı-biçimli etiket (paket yükleyicisinin kullandığı: ör. design-katalog).
--   'panele': eski kaynak 'panel' olmamalı, yeni kaynak 'panel'.
-- Yazım, satırı etiket kapısından ve panel sahiplik tetiğinden işlem-yerel 'panel' etiketiyle geçirir (tetik yalnız paket etiketini engeller);
-- değişen tek kolon kaynak, diğer doğrulama ve denetim tetikleri (denetim_izi_*) olağan çalışır; ayrıca gerekçeli açık bir denetim satırı yazılır.
create or replace function public.katalog_sahiplik_devret(p_tenant_id uuid, p_tablo text, p_kod text, p_yon text, p_yeni_kaynak text, p_gerekce text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $f$
declare
  v_eski text;
  v_id uuid;
  v_yeni text;
begin
  perform public.katalog_yetki_coz(p_tenant_id, 'katalog_betigi');   -- service_role değilse 42501
  -- Kilit sırası katalog_yukle ile aynı: ÖNCE kiracı kilidi, sonra satır kilidi (tersi kilitlenme doğurur, güvenlik incelemesi bulgu 3).
  perform pg_advisory_xact_lock(hashtextextended('katalog:' || p_tenant_id::text, 0));
  if p_tablo is null or p_tablo <> all (array['katalog_marka', 'katalog_aile']) then
    raise exception 'katalog_sahiplik_devret: yalnız katalog_marka ve katalog_aile' using errcode = '22023';
  end if;
  if p_yon is null or p_yon <> all (array['pakete', 'panele']) then
    raise exception 'katalog_sahiplik_devret: p_yon pakete ya da panele olmalı' using errcode = '22023';
  end if;
  if p_kod is null or p_kod !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
    raise exception 'katalog_sahiplik_devret: p_kod geçersiz' using errcode = '22023';
  end if;
  if p_gerekce is null or length(btrim(p_gerekce)) < 10 or length(p_gerekce) > 500 then
    raise exception 'katalog_sahiplik_devret: p_gerekce 10-500 karakter olmalı' using errcode = '22023';
  end if;
  if p_yon = 'panele' and p_yeni_kaynak is not null then
    raise exception 'katalog_sahiplik_devret: panele devirde p_yeni_kaynak boş olmalı' using errcode = '22023';
  end if;
  if p_yon = 'pakete' and (p_yeni_kaynak is null or p_yeni_kaynak <> all (array['design-katalog', 'design-marka-bilgi', 'unopim'])) then
    raise exception 'katalog_sahiplik_devret: yeni kaynak kapalı listede değil (design-katalog, design-marka-bilgi, unopim)' using errcode = '22023';
  end if;
  v_yeni := case p_yon when 'panele' then 'panel' else p_yeni_kaynak end;
  if v_yeni is null or v_yeni !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
    raise exception 'katalog_sahiplik_devret: yeni kaynak geçersiz' using errcode = '22023';
  end if;
  if p_yon = 'pakete' and v_yeni = 'panel' then
    raise exception 'katalog_sahiplik_devret: pakete devirde yeni kaynak panel olamaz' using errcode = '22023';
  end if;

  execute format('select id, kaynak from public.%I where tenant_id = $1 and kod = $2 for update', p_tablo) into v_id, v_eski using p_tenant_id, p_kod;
  if v_id is null then
    raise exception 'katalog_sahiplik_devret: % satırı yok (kod %)', p_tablo, p_kod using errcode = 'P0002';
  end if;
  if p_yon = 'pakete' and v_eski is distinct from 'panel' then
    raise exception 'katalog_sahiplik_devret: satır zaten panel kaynaklı değil (kaynak %)', coalesce(v_eski, 'NULL') using errcode = '22023';
  end if;
  if p_yon = 'panele' and v_eski = 'panel' then
    raise exception 'katalog_sahiplik_devret: satır zaten panel kaynaklı' using errcode = '22023';
  end if;

  perform set_config('katalog.cagiran', 'panel', true);
  execute format('update public.%I set kaynak = $3 where tenant_id = $1 and id = $2', p_tablo) using p_tenant_id, v_id, v_yeni;
  perform set_config('katalog.cagiran', '', true);

  insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
  values (null, p_tablo, v_id::text, 'sahiplik_devri', jsonb_build_object('kaynak', v_eski), jsonb_build_object('kaynak', v_yeni),
          'KTL-402: ' || p_yon || ': ' || btrim(p_gerekce) || ' [çağıran: ' || coalesce(auth.role(), '?') || '/' || session_user || '; aynı işlemdeki otomatik denetim satırında cagiran_kaynak=panel bu devrin işlem etiketidir]', p_tenant_id);
  return jsonb_build_object('tablo', p_tablo, 'kod', p_kod, 'yon', p_yon, 'eski_kaynak', v_eski, 'yeni_kaynak', v_yeni);
end
$f$;

revoke all on function public.katalog_sahiplik_devret(uuid, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.katalog_sahiplik_devret(uuid, text, text, text, text, text) to service_role;
-- ─── Tetik karşılığı (güvenlik incelemesi bulgu 1 ve 2): kural yalnız motorda kalırsa denetim-yazım arası yarışta ve doğrudan yolda açık kalır. ───
-- 'zzz_' öneki: zz_katalog_model_dogrula_tg (kiracı kilidini alır) SONRA koşar; yani kilit altında denetlenir.
create or replace function public.katalog_model_panel_seri_kapisi()
returns trigger
language plpgsql
set search_path = ''
as $f$
begin
  if coalesce(nullif(current_setting('katalog.cagiran', true), ''), '') in ('katalog_betigi', 'unopim_paketi')
     and (tg_op = 'INSERT' or new.aile_id is distinct from old.aile_id)
     and exists (select 1 from public.katalog_aile a where a.tenant_id = new.tenant_id and a.id = new.aile_id and a.kaynak = 'panel') then
    raise exception 'katalog: panel kaynaklı serinin altına paket modeli eklenemez ya da taşınamaz (sku %)', new.sku using errcode = '42501';
  end if;
  return new;
end
$f$;
revoke all on function public.katalog_model_panel_seri_kapisi() from public, anon, authenticated, service_role;
drop trigger if exists zz_katalog_model_aa_panel_seri_tg on public.katalog_model;
create trigger zz_katalog_model_aa_panel_seri_tg before insert or update of aile_id on public.katalog_model
  for each row execute function public.katalog_model_panel_seri_kapisi();

comment on function public.katalog_sahiplik_devret(uuid, text, text, text, text, text) is 'KTL-402: marka/seri sahiplik devri (panel <-> paket). Yalnız service_role; tek satır, açık yön ve gerekçe; denetim satırı yazar. Canlı çağrı OPS penceresinde, Recep onayıyla.';

commit;
