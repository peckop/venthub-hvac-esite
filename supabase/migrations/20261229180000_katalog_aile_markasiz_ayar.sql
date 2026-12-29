-- KTL-391 (OPS-988 kararı): "seri açarken marka zorunlu" kuralı firma ayarı olur (öntanımlı ZORUNLU = bugünkü davranış).
--
-- ÖNKOŞUL: #4077 (20261229170000_katalog_seri_ekle_marka_aciklama_kapak.sql) birleşmiş olmalı; bu dosya onun üstüne gelir.
-- NE YAPAR
--   1) Ayar: firma_ayar 'magaza' alanına tek mantıksal anahtar seri_marka_zorunlu (yeni tablo/alan yok; yalnız firma_ayar_bicim_gecerli anahtar tablosuna bir satır).
--      Anahtar yok / true / okunamıyor = ZORUNLU (fail-closed). Yazma yetkisi firma_ayar eylemi (admin, super_admin), denetim izi mevcut firma_ayar tetiğiyle.
--   2) Yardımcı katalog_seri_marka_zorunlu(kiracı): kiracı kapsamlı, SECURITY DEFINER, kimseye açık değil (yalnız tetik ve katalog_seri_ekle çağırır).
--      Kural HER KİRACI için KENDİ ayarını okur: bir firmanın ayarı başka kiracının (ortak katalog dahil) serilerini etkilemez; ayarı olmayan kiracı her zaman zorunlu.
--   3) katalog_aile.marka_id NOT NULL kalkar (bileşik FK'ler MATCH SIMPLE: NULL'da kontrol atlanır; tekil indeks yok).
--   4) Sunucu kapısı: katalog_aile_marka_kapisi tetiği (BEFORE INSERT OR UPDATE OF marka_id). new.marka_id NULL ve (INSERT ya da old.marka_id dolu) iken ayar zorunluysa
--      23514. Panel (katalog_seri_ekle), paket yazıcısı ve doğrudan yazım aynı kapıdan geçer. Eski markasız kayıt AYNEN kalır; ayar kapatılsa da kalır (yalnız yeni kayıt ve markayı boşaltan güncelleme marka ister).
--   5) Markasız serinin görünmesi/fiyat/sipariş: katalog_aile_okuma_yayinda politikası (marka koşulu "NULL ya da yayında"), vitrin_fiyat_kiraci, misafir_siparis_olustur,
--      katalog_panel_kategori_agaci (inner join katalog_marka → left join). Markalı satırlarda sonuç birebir aynıdır (önce/sonra ölçümü PR gövdesinde).
--   6) katalog_seri_ekle: marka zorunlu değilse markasız açabilir; p_marka_id ve p_marka_ad boş, ayar zorunluysa 22004 (tetikle AYNI yardımcı); üst aile için marka gerekir.
--      Sahte "Markasız" marka satırı AÇILMAZ.
-- GERİ ALMA: scripts/db/geri-alma/20261229180000_katalog_aile_markasiz_ayar.geri-al.sql: markasız satır varsa DURUR (veri silmez; önce ayarı zorunluya çek, satırlara marka ata); sonra
--   NOT NULL, politika, üç işlev, tetik ve yardımcı eski hâline döner.
-- TİP: database.types.ts katalog_aile.marka_id string → string | null (Row/Insert/Update); merge sonrası tip PR'ı + şema tabanı. Site tarafı tip düzeltmesi (grup, icerik, marka, karsilastir, kasa-bolumu,
--   aile-sayfasi, arama) bu migration'dan ÖNCE canlıda olmalı (Ürün'e ayrı küçük PR).

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- ─── 1) Ayar anahtarı ────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION "public"."firma_ayar_bicim_gecerli"("p_alan" "text", "p_deger" "jsonb") RETURNS boolean
    LANGUAGE "plpgsql" IMMUTABLE
    SET "search_path" TO ''
    AS $_$
declare
  v_tablo constant jsonb := $j${
    "firma": {
      "firma_adi": "S~200", "telefon": "S~40", "whatsapp": "S~40", "eposta": "S~200", "calisma_saatleri": "S~200", "adres": "S~500",
      "instagram": "R~^https://[^[:space:]<>\"]{1,200}$", "linkedin": "R~^https://[^[:space:]<>\"]{1,200}$", "firma_turu": "E~sirket|sahis", "ticaret_unvani": "S~300",
      "vkn": "R~^[0-9]{10}$", "tckn": "R~^[0-9]{11}$", "vergi_dairesi": "S~120", "mersis_no": "R~^[0-9]{16}$", "ticaret_sicil_no": "S~60",
      "e_belge_mukellefiyet": "E~efatura|earsiv|kagit", "ozel_entegrator": "S~120",
      "gb_etiketi": "R~^urn:mail:[^@[:space:]<>\"]{1,100}@[^@[:space:].<>\"]{1,100}(\\.[^@[:space:].<>\"]{1,100}){1,5}$",
      "pk_etiketi": "R~^urn:mail:[^@[:space:]<>\"]{1,100}@[^@[:space:].<>\"]{1,100}(\\.[^@[:space:].<>\"]{1,100}){1,5}$",
      "belge_banka_hesaplari": "L~20", "mali_yil_basi": "I~1~12",
      "kep_adresi": "S~200", "iade_adresi": "S~500", "kargo_firmalari": "L~10"
    },
    "magaza": {
      "satis_kipi": "E~teklif|satis|ikisi", "fiyat_gosterimi": "E~kdv_dahil|kdv_haric|gizli", "stok_bilgisi": "E~goster|sor|gizle", "montaj": "E~var|yok",
      "kart_acik": "B", "taksit_azami": "V~1|3|6|9|12", "havale_acik": "B", "iban": "R~^TR[0-9]{2}( ?[0-9]{4}){5} ?[0-9]{2}$", "alici_adi": "S~200",
      "kargo_modeli": "E~sabit|esik|agirlik", "kargo_ucreti": "N~0~100000", "ucretsiz_kargo_siniri": "N~0~1000000000", "kargo_kg_basi": "N~0~100000",
      "kargo_taban": "N~0~100000", "teslim_suresi_yazisi": "S~200", "kargo_agirlik_siniri": "N~0~10000",
      "teslimat_kargo": "B", "teslimat_magaza": "B", "teslimat_nakliye": "B",
      "kisa_tanitim": "S~500", "site_basligi": "S~120", "arama_aciklamasi": "S~300",
      "seri_marka_zorunlu": "B"
    },
    "bayi": {
      "basvuru_acik": "B", "pesin_iskonto": "N~0~100", "vade_gun": "I~0~365", "risk_asimi": "E~uyar|onaya_dus", "min_siparis_tutari": "N~0~1000000000"
    }
  }$j$::jsonb;
  v_spec jsonb;
  v_k text;
  v_v jsonb;
  v_t text;
  v_tur text;
  v_arg text;
  v_a text;
  v_b text;
  v_say numeric;
  v_ogeler jsonb;
  v_o jsonb;
begin
  v_spec := v_tablo -> p_alan;
  if v_spec is null then
    return true; -- bu yardımcı yalnız firma, magaza ve bayi için karar verir; diğer alanların kısıtı tablo CHECK'indedir
  end if;
  if p_deger is null or jsonb_typeof(p_deger) <> 'object' then
    return false;
  end if;

  for v_k, v_v in select e.key, e.value from jsonb_each(p_deger) as e loop
    v_t := v_spec ->> v_k;
    if v_t is null then
      return false; -- tanımsız anahtar
    end if;
    v_tur := split_part(v_t, '~', 1);
    v_arg := substr(v_t, length(v_tur) + 2);

    if v_tur = 'S' then
      if jsonb_typeof(v_v) <> 'string' or char_length(v_v #>> '{}') not between 1 and v_arg::int then return false; end if;
    elsif v_tur = 'E' then
      if jsonb_typeof(v_v) <> 'string' or not ((v_v #>> '{}') = any (string_to_array(v_arg, '|'))) then return false; end if;
    elsif v_tur = 'R' then
      if jsonb_typeof(v_v) <> 'string' or char_length(v_v #>> '{}') > 200 or (v_v #>> '{}') !~ v_arg then return false; end if;
    elsif v_tur = 'B' then
      if jsonb_typeof(v_v) <> 'boolean' then return false; end if;
    elsif v_tur = 'V' then
      if jsonb_typeof(v_v) <> 'number' or not ((v_v #>> '{}') = any (string_to_array(v_arg, '|'))) then return false; end if;
    elsif v_tur = 'I' or v_tur = 'N' then
      if jsonb_typeof(v_v) <> 'number' then return false; end if;
      v_a := split_part(v_arg, '~', 1);
      v_b := split_part(v_arg, '~', 2);
      v_say := (v_v #>> '{}')::numeric;
      if v_say < v_a::numeric or v_say > v_b::numeric then return false; end if;
      if v_tur = 'I' and (v_v #>> '{}') !~ '^-?[0-9]+$' then return false; end if;
    elsif v_tur = 'L' then
      if jsonb_typeof(v_v) <> 'array' or jsonb_array_length(v_v) > v_arg::int then return false; end if;
      v_ogeler := v_v;
      for v_o in select a.value from jsonb_array_elements(v_ogeler) as a loop
        if jsonb_typeof(v_o) <> 'string' or char_length(v_o #>> '{}') not between 1 and 64 then return false; end if;
      end loop;
    else
      return false; -- tablo hatası: tanınmayan tür kodu sessizce geçmesin
    end if;
  end loop;

  -- MM-3: posta etiketi gönderici etiketiyle aynı olamaz.
  if p_alan = 'firma' and p_deger ? 'gb_etiketi' and p_deger ? 'pk_etiketi'
     and lower(p_deger ->> 'gb_etiketi') = lower(p_deger ->> 'pk_etiketi') then
    return false;
  end if;
  return true;
end
$_$;

-- ─── 2) Ayarı okuyan tek yardımcı ─────────────────────────────────────────────────
create or replace function public.katalog_seri_marka_zorunlu(p_tenant_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_deger jsonb;
begin
  if p_tenant_id is null then
    return true;
  end if;
  select f.deger into v_deger from public.firma_ayar f where f.tenant_id = p_tenant_id and f.alan = 'magaza';
  -- Fail-closed: kayıt yok, anahtar yok, anahtar mantıksal değil → ZORUNLU. Yalnız açıkça false zorunluluğu kaldırır.
  if v_deger is null or jsonb_typeof(v_deger) <> 'object' then
    return true;
  end if;
  return coalesce(case when jsonb_typeof(v_deger -> 'seri_marka_zorunlu') = 'boolean' then (v_deger ->> 'seri_marka_zorunlu')::boolean end, true);
end
$$;

revoke all on function public.katalog_seri_marka_zorunlu(uuid) from public, anon, authenticated, service_role;
comment on function public.katalog_seri_marka_zorunlu(uuid) is
  'KTL-391: seri açarken marka zorunlu mu (firma_ayar magaza.seri_marka_zorunlu; yok/okunamıyor = zorunlu). Kiracı kapsamlı; iç yardımcı (tetik ve katalog_seri_ekle).';

-- ─── 3) marka_id boş olabilir (kapıyı 4. adım tutar) ────────────────────────────────
alter table public.katalog_aile alter column marka_id drop not null;

-- ─── 4) Sunucu kapısı ───────────────────────────────────────────────────────────
create or replace function public.katalog_aile_marka_kapisi()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.marka_id is null and (tg_op = 'INSERT' or old.marka_id is not null)
     and public.katalog_seri_marka_zorunlu(new.tenant_id) then
    raise exception 'katalog: bu firmada seri için marka zorunlu (firma ayarı magaza.seri_marka_zorunlu)' using errcode = '23514';
  end if;
  return new;
end
$$;

revoke all on function public.katalog_aile_marka_kapisi() from public, anon, authenticated, service_role;

drop trigger if exists katalog_aile_marka_kapisi_tg on public.katalog_aile;
create trigger katalog_aile_marka_kapisi_tg before insert or update of marka_id on public.katalog_aile
  for each row execute function public.katalog_aile_marka_kapisi();

-- ─── 5) Vitrin okuma politikası ────────────────────────────────────────────────────
drop policy if exists "katalog_aile_okuma_yayinda" on public.katalog_aile;
CREATE POLICY "katalog_aile_okuma_yayinda" ON "public"."katalog_aile" FOR SELECT TO "anon", "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ("durum" = 'yayinda'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."katalog_kategori" "p"
  WHERE (("p"."tenant_id" = "katalog_aile"."tenant_id") AND ("p"."id" = "katalog_aile"."kategori_id") AND ("p"."durum" = 'yayinda'::"text")))) AND (("marka_id" IS NULL) OR (EXISTS ( SELECT 1
   FROM "public"."katalog_marka" "p"
  WHERE (("p"."tenant_id" = "katalog_aile"."tenant_id") AND ("p"."id" = "katalog_aile"."marka_id") AND ("p"."durum" = 'yayinda'::"text"))))) AND (("ust_aile_id" IS NULL) OR (EXISTS ( SELECT 1
   FROM "public"."katalog_ust_aile" "p"
  WHERE (("p"."tenant_id" = "katalog_aile"."tenant_id") AND ("p"."marka_id" = "katalog_aile"."marka_id") AND ("p"."id" = "katalog_aile"."ust_aile_id") AND ("p"."durum" = 'yayinda'::"text")))))));

-- ─── 6) Fiyat, sipariş ve panel ağacı ───────────────────────────────────────────────
CREATE OR REPLACE FUNCTION "public"."vitrin_fiyat_kiraci"("p_tenant_id" "uuid", "p_model_idleri" "uuid"[]) RETURNS TABLE("model_id" "uuid", "net" numeric, "brut" numeric, "para_birimi" "text", "kdv_orani" numeric, "liste_id" "uuid")
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
#variable_conflict use_column
begin
  if p_tenant_id is null then
    raise exception 'vitrin_fiyat_kiraci: kiraci zorunlu' using errcode = '22023';
  end if;
  if p_model_idleri is null or cardinality(p_model_idleri) = 0 then
    return;
  end if;
  if cardinality(p_model_idleri) > 100 then
    raise exception 'vitrin_fiyat: en cok 100 model kimligi istenebilir (istenen: %)', cardinality(p_model_idleri) using errcode = '22023';
  end if;
  -- Satış kipi kapalıysa hiçbir model için fiyat dönmez.
  if coalesce((public.satis_kipi_oku() ->> 'acik')::boolean, false) is not true then
    return;
  end if;
  return query
    select s.mid, s.net, s.brut, s.para, s.kdv, s.lid
      from (
        select distinct on (m.id) m.id as mid, f.net, f.brut, f.para_birimi as para, f.kdv_orani as kdv, l.id as lid
          from unnest(p_model_idleri) as u (id)
          join public.katalog_model m on m.id = u.id and m.tenant_id = p_tenant_id
          -- O2: seri zinciri RLS modeliyle (katalog_aile_okuma_yayinda, katalog_model_okuma_yayinda) AYNI okunur: aile, kategori, marka ve (varsa) üst aile yayında; marka yoksa (KTL-391, ayar kapalıyken markasız seri) marka koşulu aranmaz
          join public.katalog_aile a on a.id = m.aile_id and a.tenant_id = m.tenant_id and a.durum = 'yayinda'
          join public.katalog_kategori kt on kt.id = a.kategori_id and kt.tenant_id = a.tenant_id and kt.durum = 'yayinda'
          left join public.katalog_marka mk on mk.id = a.marka_id and mk.tenant_id = a.tenant_id
          join public.katalog_model_fiyat f on f.model_id = m.id and f.tenant_id = m.tenant_id
          join public.katalog_fiyat_listesi l on l.id = f.liste_id and l.tenant_id = m.tenant_id
         where m.durum = 'yayinda'
           and (a.marka_id is null or mk.durum = 'yayinda')
           and (a.ust_aile_id is null or exists (
                 select 1 from public.katalog_ust_aile ua
                  where ua.tenant_id = a.tenant_id and ua.marka_id = a.marka_id and ua.id = a.ust_aile_id and ua.durum = 'yayinda'))
           and m.teklif_modu = false
           and f.durum = 'yayinda'
           and f.para_birimi = 'TRY'
           and f.net > 0
           and f.gecerli_bas <= now()
           and (f.gecerli_bit is null or f.gecerli_bit > now())
           and l.kod = 'standart'
           and l.aktif
           and l.durum = 'yayinda'
           and l.para_birimi = 'TRY'
           and (l.gecerli_bas is null or l.gecerli_bas <= now())
           and (l.gecerli_bit is null or l.gecerli_bit > now())
         order by m.id, f.gecerli_bas desc, f.id
      ) s;
end;
$$;

CREATE OR REPLACE FUNCTION "public"."misafir_siparis_olustur"("p_sepet_id" "uuid", "p_tenant_id" "uuid", "p_belirtec_ozeti" "text", "p_user_id" "uuid", "p_musteri_adi" "text", "p_eposta" "text", "p_telefon" "text", "p_teslimat_adresi" "jsonb", "p_fatura_adresi" "jsonb", "p_fatura_bilgisi" "jsonb", "p_fatura_tipi" "text", "p_yasal_onay_kaydi" "jsonb" DEFAULT NULL::"jsonb", "p_on_bilgi_kopyasi" "text" DEFAULT NULL::"text", "p_conversation_id" "text" DEFAULT NULL::"text", "p_dil" "text" DEFAULT 'tr'::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_sepet        public.misafir_sepet%rowtype;
  v_taze         jsonb;
  v_adet         integer;
  v_say          bigint;
  v_benzersiz    bigint;
  v_gecerli      boolean;
  v_ara_net      bigint;
  v_kdv          bigint;
  v_brut_toplam  bigint;
  v_siparis_id   uuid;
  v_siparis_no   text;
  v_kargo_brut   bigint;
  v_dil          text := case when p_dil in ('tr', 'en') then p_dil else 'tr' end;
  v_eposta       text := nullif(btrim(coalesce(p_eposta, '')), '');
  v_yasal        jsonb;
  v_kisit        text;
  v_sku          text;
begin
  -- (0) girdi (çağıran kapısı ACL'dir: yalnız service_role EXECUTE alır)
  if p_sepet_id is null or p_tenant_id is null then
    raise exception 'SEPET_BULUNAMADI' using errcode = 'PT404';
  end if;

  -- (1) sepet satırı kilitlenir; koşullar doğrulanır (durum, süre, kiracı). Kiracı uyuşmazlığı "yok" gibi görünür (varlık sızıntısı yok).
  -- D5: kilit KİRACI süzgeçli (başka kiracının satırı kilitlenmez/okunmaz). D3: belirteç özeti (HMAC hex) sepetle eşleşmeli; eşleşmeyen ya da NULL
  -- özet "sepet yok" gibi görünür (varlık sızıntısı yok); sepet bu durumda kilitlendiği için hazir kalır.
  select * into v_sepet from public.misafir_sepet where id = p_sepet_id and tenant_id = p_tenant_id for update;
  if not found or v_sepet.belirtec_ozeti is distinct from p_belirtec_ozeti then
    raise exception 'SEPET_BULUNAMADI' using errcode = 'PT404';
  end if;
  if v_sepet.durum = 'kullanildi' then
    raise exception 'SEPET_KULLANILDI' using errcode = 'PT409';
  end if;
  if v_sepet.durum = 'iptal' then
    raise exception 'SEPET_IPTAL' using errcode = 'PT409';
  end if;
  if v_sepet.son_kullanma <= now() then
    raise exception 'SEPET_SURESI_DOLDU' using errcode = 'PT409';
  end if;
  if v_sepet.para_birimi <> 'TRY' then
    raise exception 'KALEM_BOZUK' using errcode = 'PT422', detail = 'para birimi TRY degil';
  end if;

  -- müşteri / adres: oturumlu ise user_id, aksi halde misafir (e-posta zorunlu)
  if p_user_id is null and v_eposta is null then
    raise exception 'MUSTERI_EPOSTA_YOK' using errcode = 'PT422';
  end if;
  if p_teslimat_adresi is null or jsonb_typeof(p_teslimat_adresi) <> 'object' then
    raise exception 'ADRES_YOK' using errcode = 'PT422';
  end if;

  -- kalem biçimi
  begin
    select count(*), count(distinct x.katalog_model_id),
           bool_and(x.katalog_model_id is not null and x.sku is not null and x.ad is not null and coalesce(x.adet, 0) >= 1)
      into v_say, v_benzersiz, v_gecerli
      from jsonb_to_recordset(v_sepet.kalemler) as x (katalog_model_id uuid, sku text, model_kodu text, ad text, adet integer,
                                                      birim_brut_kurus bigint, birim_net_kurus bigint, kdv_orani numeric, fiyat_listesi_id uuid);
  exception when invalid_text_representation or numeric_value_out_of_range or invalid_parameter_value or datatype_mismatch then
    raise exception 'KALEM_BOZUK' using errcode = 'PT422';
  end;
  if v_say not between 1 and 50 or v_benzersiz <> v_say or v_gecerli is not true then
    raise exception 'KALEM_BOZUK' using errcode = 'PT422';
  end if;

  -- net ve brüt BİRLİKTE dolu olmalı (aksi FIYAT_YOK); toplamlar sepet satırıyla tutmalı
  if exists (
    select 1 from jsonb_to_recordset(v_sepet.kalemler) as x (birim_brut_kurus bigint, birim_net_kurus bigint, kdv_orani numeric)
     where x.birim_brut_kurus is null or x.birim_net_kurus is null or x.kdv_orani is null
        or x.birim_net_kurus <= 0 or x.birim_brut_kurus <= 0 or x.birim_brut_kurus < x.birim_net_kurus   -- D2: kuruşa yuvarlanınca 0 olan fiyat satılamaz
  ) then
    raise exception 'FIYAT_YOK' using errcode = 'PT422';
  end if;
  select sum(x.birim_net_kurus * x.adet), sum((x.birim_brut_kurus - x.birim_net_kurus) * x.adet), sum(x.birim_brut_kurus * x.adet)
    into v_ara_net, v_kdv, v_brut_toplam
    from jsonb_to_recordset(v_sepet.kalemler) as x (adet integer, birim_brut_kurus bigint, birim_net_kurus bigint);
  if v_ara_net <> v_sepet.ara_toplam_net_kurus
     or v_kdv + v_sepet.kargo_kdv_kurus <> v_sepet.kdv_kurus
     or v_sepet.genel_toplam_kurus <> v_brut_toplam + v_sepet.kargo_kurus + v_sepet.kargo_kdv_kurus then
    raise exception 'SEPET_TUTAR_TUTARSIZ' using errcode = 'PT422';
  end if;
  v_kargo_brut := v_sepet.kargo_kurus + v_sepet.kargo_kdv_kurus;

  -- (2) fiyat yeniden okunur (sepetin KENDİ kiracısıyla; claim'e bağlı değil). Önce NULL/eksik satır, sonra IS DISTINCT FROM.
  select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) into v_taze
    from public.vitrin_fiyat_kiraci(
           v_sepet.tenant_id,
           (select array_agg(x.katalog_model_id) from jsonb_to_recordset(v_sepet.kalemler) as x (katalog_model_id uuid))
         ) t;

  select k.sku into v_sku
    from jsonb_to_recordset(v_sepet.kalemler) as k (katalog_model_id uuid, sku text)
    left join jsonb_to_recordset(v_taze) as t (model_id uuid, net numeric, brut numeric, para_birimi text, kdv_orani numeric, liste_id uuid)
      on t.model_id = k.katalog_model_id
   where t.model_id is null or t.net is null or t.brut is null or t.para_birimi <> 'TRY'
   limit 1;
  if found then
    raise exception 'URUN_SATILAMAZ' using errcode = 'PT422', detail = 'sku=' || v_sku;
  end if;

  -- D2: taze fiyat kuruşa yuvarlanınca 0 ise (örn. net 0.004) satılamaz: FIYAT_YOK (FIYAT_DEGISTI'den ÖNCE)
  select k.sku into v_sku
    from jsonb_to_recordset(v_sepet.kalemler) as k (katalog_model_id uuid, sku text)
    join jsonb_to_recordset(v_taze) as t (model_id uuid, net numeric, brut numeric)
      on t.model_id = k.katalog_model_id
   where public.misafir_kurus(t.net) <= 0 or public.misafir_kurus(t.brut) <= 0
   limit 1;
  if found then
    raise exception 'FIYAT_YOK' using errcode = 'PT422', detail = 'sku=' || v_sku;
  end if;

  select k.sku into v_sku
    from jsonb_to_recordset(v_sepet.kalemler) as k (katalog_model_id uuid, sku text, birim_brut_kurus bigint, birim_net_kurus bigint, kdv_orani numeric)
    join jsonb_to_recordset(v_taze) as t (model_id uuid, net numeric, brut numeric, para_birimi text, kdv_orani numeric, liste_id uuid)
      on t.model_id = k.katalog_model_id
   where public.misafir_kurus(t.net) is distinct from k.birim_net_kurus
      or public.misafir_kurus(t.brut) is distinct from k.birim_brut_kurus
      or t.kdv_orani is distinct from k.kdv_orani
   limit 1;
  if found then
    raise exception 'FIYAT_DEGISTI' using errcode = 'PT409', detail = 'sku=' || v_sku;
  end if;

  -- stok yeniden ölçülür (düşülmez, kilitlenmez; satırı olmayan model = STOK_YETERSIZ)
  select k.sku into v_sku
    from jsonb_to_recordset(v_sepet.kalemler) as k (katalog_model_id uuid, sku text, adet integer)
    left join public.katalog_model_stok s on s.model_id = k.katalog_model_id and s.tenant_id = v_sepet.tenant_id
   where s.model_id is null or s.stok_adedi < k.adet
   limit 1;
  if found then
    raise exception 'STOK_YETERSIZ' using errcode = 'PT409', detail = 'sku=' || v_sku;
  end if;

  -- yasal onay kaydı: sunucu saati DB'den, istemci ts'si atılır; boşsa NULL (zorunluluk kapısı Edge'dedir, P2)
  if p_yasal_onay_kaydi is not null then
    if jsonb_typeof(p_yasal_onay_kaydi) <> 'object' then
      raise exception 'KALEM_BOZUK' using errcode = 'PT422', detail = 'yasal_onay_kaydi nesne olmali';
    end if;
    -- D1: istemci nesnesi TAŞINMAZ; izinli anahtarlardan (onBilgi, mesafeli) yeni nesne kurulur: anahtar başına yalnız accepted (boolean, değilse false)
    -- ve metinSurumu (metin, en çok 64 karakter). İç içe ts/ip/özet/bilinmeyen alanlar ve üst düzey ts düşer; sunucu_zamani DB saatidir.
    v_yasal := jsonb_build_object('sunucu_zamani', now())
      || coalesce((
           select jsonb_object_agg(k.anahtar, jsonb_strip_nulls(jsonb_build_object(
                    'accepted', case when jsonb_typeof(p_yasal_onay_kaydi -> k.anahtar -> 'accepted') = 'boolean' then p_yasal_onay_kaydi -> k.anahtar -> 'accepted' else 'false'::jsonb end,
                    'metinSurumu', case when jsonb_typeof(p_yasal_onay_kaydi -> k.anahtar -> 'metinSurumu') = 'string'
                                        then to_jsonb(left(p_yasal_onay_kaydi -> k.anahtar ->> 'metinSurumu', 64)) else null end)))
             from unnest(array['onBilgi', 'mesafeli']) as k (anahtar)
            where jsonb_typeof(p_yasal_onay_kaydi -> k.anahtar) = 'object'
         ), '{}'::jsonb);
  end if;

  -- (3) sipariş + kalemler
  begin
    insert into public.venthub_orders (
      order_number, user_id, status, total_amount, shipping_method, shipping_address, billing_address, invoice_profile,
      conversation_id, customer_name, customer_email, customer_phone, subtotal_snapshot, invoice_type, invoice_info,
      locale, tenant_id, currency, misafir, misafir_sepet_id, kargo_tutari, on_bilgi_kopyasi, yasal_onay_kaydi
    ) values (
      public.generate_order_number(), p_user_id, 'pending', v_sepet.genel_toplam_kurus / 100.0, v_sepet.teslim_yontemi,
      p_teslimat_adresi, coalesce(p_fatura_adresi, p_teslimat_adresi), null,
      p_conversation_id, nullif(btrim(coalesce(p_musteri_adi, '')), ''), v_eposta, nullif(btrim(coalesce(p_telefon, '')), ''),
      v_brut_toplam / 100.0, p_fatura_tipi, p_fatura_bilgisi,
      v_dil, v_sepet.tenant_id, 'TRY', p_user_id is null, v_sepet.id,
      case when v_kargo_brut > 0 then v_kargo_brut / 100.0 else null end, p_on_bilgi_kopyasi, v_yasal
    ) returning id, order_number into v_siparis_id, v_siparis_no;
  exception when unique_violation then
    get stacked diagnostics v_kisit = constraint_name;
    if v_kisit = 'venthub_orders_misafir_sepet_id_uq' then
      raise exception 'SEPET_KULLANILDI' using errcode = 'PT409';
    end if;
    raise;
  end;

  insert into public.venthub_order_items (
    order_id, tenant_id, product_id, katalog_model_id, product_name, product_sku, product_brand, unit_price, quantity, total_price,
    product_snapshot, price_at_time, product_image_url, unit_price_snapshot, price_list_id_snapshot, product_name_snapshot,
    product_sku_snapshot, tax_rate_snapshot, display_currency, display_rate, rate_effective_date
  )
  select v_siparis_id, v_sepet.tenant_id, null, k.katalog_model_id, k.ad, m.sku, mk.ad,
         k.birim_brut_kurus / 100.0, k.adet, (k.birim_brut_kurus * k.adet) / 100.0,
         jsonb_build_object(
           'sku', m.sku, 'model_kodu', m.model_kodu,
           'ad_tr', m.ad_tr, 'ad_en', m.ad_en,
           'aile', jsonb_build_object('kod', a.kod, 'ad_tr', a.ad_tr, 'ad_en', a.ad_en),
           'marka', case when mk.id is null then null else jsonb_build_object('kod', mk.kod, 'ad', mk.ad) end,
           'gorsel_yol', g.yol, 'teknik', m.teknik,
           'liste_id', t.liste_id, 'net_kurus', k.birim_net_kurus, 'brut_kurus', k.birim_brut_kurus,
           'kdv_orani', t.kdv_orani, 'para_birimi', t.para_birimi
         ),
         k.birim_brut_kurus / 100.0, null, k.birim_brut_kurus / 100.0, t.liste_id, k.ad, m.sku, t.kdv_orani, 'TRY', 1, current_date
    from rows from (jsonb_to_recordset(v_sepet.kalemler) as (katalog_model_id uuid, sku text, model_kodu text, ad text, adet integer,
                                                             birim_brut_kurus bigint, birim_net_kurus bigint, kdv_orani numeric,
                                                             fiyat_listesi_id uuid)) with ordinality as k
    join jsonb_to_recordset(v_taze) as t (model_id uuid, net numeric, brut numeric, para_birimi text, kdv_orani numeric, liste_id uuid)
      on t.model_id = k.katalog_model_id
    join public.katalog_model m on m.id = k.katalog_model_id and m.tenant_id = v_sepet.tenant_id
    join public.katalog_aile a on a.id = m.aile_id and a.tenant_id = m.tenant_id
    left join public.katalog_marka mk on mk.id = a.marka_id and mk.tenant_id = a.tenant_id
    left join lateral (
      select gg.yol from public.katalog_model_gorsel gg
       where gg.model_id = m.id and gg.tenant_id = m.tenant_id and gg.durum = 'yayinda'   -- D8: taslak görsel anlık görüntüye girmez
       order by gg.sira, gg.id limit 1
    ) g on true
   order by k.ordinality;
  get diagnostics v_adet = row_count;
  if v_adet <> (select jsonb_array_length(v_sepet.kalemler)) then
    raise exception 'KALEM_BOZUK' using errcode = 'PT422', detail = 'kalem yazimi eksik';
  end if;

  -- (4) sepet tüketilir
  update public.misafir_sepet
     set durum = 'kullanildi', siparis_id = v_siparis_id, kullanildi_at = now()
   where id = v_sepet.id;

  return jsonb_build_object(
    'siparis_id', v_siparis_id,
    'siparis_no', v_siparis_no,
    'genel_toplam_kurus', v_sepet.genel_toplam_kurus,
    'kalem_sayisi', v_adet,
    'misafir', p_user_id is null
  );
end;
$$;

CREATE OR REPLACE FUNCTION "public"."katalog_panel_kategori_agaci"("p_tenant" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_sonuc jsonb;
begin
  perform public.katalog_yetki_coz(p_tenant, 'panel');

  with sayim as (
    -- model sayıları: seri (aile) → kategori, marka kırılımı
    select a.kategori_id, a.marka_id, count(m.id) as n
      from public.katalog_aile a
      left join public.katalog_model m on m.tenant_id = a.tenant_id and m.aile_id = a.id
     where a.tenant_id = p_tenant
     group by a.kategori_id, a.marka_id
  ), marka_json as (
    select sy.kategori_id,
           jsonb_agg(jsonb_build_object('id', mk.id, 'kod', mk.kod, 'ad', mk.ad, 'model_sayisi', sy.n) order by mk.ad) filter (where mk.id is not null) as markalar,
           sum(sy.n) as toplam
      from sayim sy
      left join public.katalog_marka mk on mk.tenant_id = p_tenant and mk.id = sy.marka_id
     group by sy.kategori_id
  ), turler as (
    select t.ust_id,
           jsonb_agg(jsonb_build_object(
             'id', t.id, 'kod', t.kod, 'ad_tr', nullif(t.ad_tr, ''), 'ad_en', nullif(t.ad_en, ''), 'sira', t.sira,
             'model_sayisi', coalesce(mj.toplam, 0), 'markalar', coalesce(mj.markalar, '[]'::jsonb)) order by t.sira, t.kod) as liste
      from public.katalog_kategori t
      left join marka_json mj on mj.kategori_id = t.id
     where t.tenant_id = p_tenant and t.kademe = 2
     group by t.ust_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', g.id, 'kod', g.kod, 'ad_tr', nullif(g.ad_tr, ''), 'ad_en', nullif(g.ad_en, ''), 'sira', g.sira,
           -- grup toplamı: gruba doğrudan bağlı seriler + altındaki türlerin serileri
           'model_sayisi', coalesce(gj.toplam, 0) + coalesce((select sum(coalesce(mj2.toplam, 0))
                             from public.katalog_kategori t2 left join marka_json mj2 on mj2.kategori_id = t2.id
                            where t2.tenant_id = p_tenant and t2.kademe = 2 and t2.ust_id = g.id), 0),
           'markalar', coalesce(gj.markalar, '[]'::jsonb),
           'turler', coalesce(tr.liste, '[]'::jsonb)) order by g.sira, g.kod), '[]'::jsonb)
    into v_sonuc
    from public.katalog_kategori g
    left join marka_json gj on gj.kategori_id = g.id
    left join turler tr on tr.ust_id = g.id
   where g.tenant_id = p_tenant and g.kademe = 1;

  return jsonb_build_object('gruplar', v_sonuc);
end
$$;

-- ─── 7) katalog_seri_ekle ──────────────────────────────────────────────────────────
create or replace function public.katalog_seri_ekle(
  p_tenant_id uuid,
  p_marka_id uuid,
  p_kategori_id uuid,
  p_ad_tr text,
  p_ad_en text default null,
  p_ust_aile_id uuid default null,
  p_seri_kodu text default null,
  p_aciklama_tr text default null,
  p_aciklama_en text default null,
  p_kapak_gorsel_yol text default null,
  p_marka_ad text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ad text;
  v_ad_en text;
  v_seri_kodu text;
  v_nrm text;
  v_kod text;
  v_slug_en text;
  v_aciklama_tr text;
  v_aciklama_en text;
  v_kapak text;
  v_marka_id uuid := p_marka_id;
  v_marka_ad text;
  v_marka_nrm text;
  v_marka_kod text;
  v_marka_islem text := 'secili';
  v_mk record;
  v_mevcut record;
  v_id uuid;
  v_upd timestamptz;
begin
  -- 1) Yetki ve kiracı kapısı HER ŞEYDEN ÖNCE (fail-closed).
  perform public.katalog_yetki_coz(p_tenant_id, 'panel');

  if p_kategori_id is null then
    raise exception 'katalog_seri_ekle: tür (kategori) zorunlu' using errcode = '22004';
  end if;
  v_marka_ad := nullif(btrim(regexp_replace(coalesce(p_marka_ad, ''), '\s+', ' ', 'g')), '');
  if p_marka_id is not null and v_marka_ad is not null then
    raise exception 'katalog_seri_ekle: marka seçilirse yeni marka adı verilemez (ikisinden biri)' using errcode = '22023';
  end if;
  -- Marka zorunluluğu firma ayarıdır (magaza.seri_marka_zorunlu; öntanımlı ZORUNLU). Aynı kuralı katalog_aile_marka_kapisi tetiği de uygular: İKİ AYRI CEVAP ÇIKMAZ,
  -- ikisi de katalog_seri_marka_zorunlu(kiracı) yardımcısını okur. Burada yalnız açık hata mesajı içindir.
  if p_marka_id is null and v_marka_ad is null and public.katalog_seri_marka_zorunlu(p_tenant_id) then
    raise exception 'katalog_seri_ekle: marka zorunlu (mevcut marka ya da yeni marka adı)' using errcode = '22004';
  end if;
  if p_ust_aile_id is not null and p_marka_id is null and v_marka_ad is null then
    raise exception 'katalog_seri_ekle: üst aile için marka gerekli' using errcode = '22023';
  end if;
  if v_marka_ad is not null and length(v_marka_ad) > 120 then
    raise exception 'katalog_seri_ekle: marka adı en çok 120 karakter' using errcode = '22023';
  end if;
  v_ad := btrim(regexp_replace(coalesce(p_ad_tr, ''), '\s+', ' ', 'g'));
  if v_ad = '' then
    raise exception 'katalog_seri_ekle: seri adı zorunlu' using errcode = '22004';
  end if;
  v_ad_en := nullif(btrim(regexp_replace(coalesce(p_ad_en, ''), '\s+', ' ', 'g')), '');
  v_seri_kodu := nullif(btrim(coalesce(p_seri_kodu, '')), '');
  if length(v_ad) > 200 or length(coalesce(v_ad_en, '')) > 200 or length(coalesce(v_seri_kodu, '')) > 64 then
    raise exception 'katalog_seri_ekle: ad en çok 200, seri kodu en çok 64 karakter' using errcode = '22023';
  end if;
  v_aciklama_tr := nullif(btrim(coalesce(p_aciklama_tr, '')), '');
  v_aciklama_en := nullif(btrim(coalesce(p_aciklama_en, '')), '');
  if length(coalesce(v_aciklama_tr, '')) > 4000 or length(coalesce(v_aciklama_en, '')) > 4000 then
    raise exception 'katalog_seri_ekle: açıklama en çok 4000 karakter' using errcode = '22023';
  end if;
  v_kapak := nullif(btrim(coalesce(p_kapak_gorsel_yol, '')), '');
  if length(coalesce(v_kapak, '')) > 1000 then
    raise exception 'katalog_seri_ekle: kapak görseli adresi en çok 1000 karakter' using errcode = '22023';
  end if;
  if v_kapak is not null and v_kapak !~ '^https://medya\.venthub\.com\.tr/[^\s"''()<>\\]+$' then
    raise exception 'katalog_seri_ekle: kapak görseli adresi https://medya.venthub.com.tr/ ile başlamalı' using errcode = '22023';
  end if;
  -- Görünmez/yön denetim karakterleri (U+200B-200F, U+202A-202E, U+2060, U+FEFF, kontrol): ekranda aynı görünen ikiz ad açmasın.
  if v_ad ~ '[\u200b-\u200f\u202a-\u202e\u2060\ufeff]|[[:cntrl:]]' or coalesce(v_ad_en, '') ~ '[\u200b-\u200f\u202a-\u202e\u2060\ufeff]|[[:cntrl:]]'
     or coalesce(v_marka_ad, '') ~ '[\u200b-\u200f\u202a-\u202e\u2060\ufeff]|[[:cntrl:]]' then
    raise exception 'katalog_seri_ekle: ad görünmez ya da denetim karakteri içeremez' using errcode = '22023';
  end if;
  if public.katalog_arama_norm(v_ad) = '' then
    raise exception 'katalog_seri_ekle: seri adı harf ya da rakam içermeli' using errcode = '22023';
  end if;
  -- Aynı ad karşılaştırması: büyük/küçük harf ve Türkçe harf farkı yok sayılır, noktalama ve rakam ayırıcı KORUNUR (katalog_arama_norm bunları atar, burada kullanılmaz).
  v_nrm := lower(translate(v_ad, 'İıŞşĞğÜüÖöÇçÂâÎîÛû', 'iissgguuooccaaiiuu'));
  -- kod ve slug_tr: tabloda ^[a-z0-9]+(-[a-z0-9]+)*$ kısıtı var. Aksanlı harfler ayrıştırılıp işaret atılır (Café → cafe), geri kalan [^a-z0-9] → '-'.
  v_kod := trim(both '-' from regexp_replace(regexp_replace(normalize(v_nrm, nfkd), '[\u0300-\u036f]', '', 'g'), '[^a-z0-9]+', '-', 'g'));
  if v_kod = '' then
    raise exception 'katalog_seri_ekle: seri adından adres üretilemedi (ASCII harf/rakam yok)' using errcode = '22023';
  end if;
  if v_ad_en is not null then
    v_slug_en := trim(both '-' from regexp_replace(regexp_replace(normalize(lower(translate(v_ad_en, 'İıŞşĞğÜüÖöÇçÂâÎîÛû', 'iissgguuooccaaiiuu')), nfkd), '[\u0300-\u036f]', '', 'g'), '[^a-z0-9]+', '-', 'g'));
    if v_slug_en = '' then v_slug_en := null; end if;
  end if;
  if v_marka_ad is not null then
    if public.katalog_arama_norm(v_marka_ad) = '' then
      raise exception 'katalog_seri_ekle: marka adı harf ya da rakam içermeli' using errcode = '22023';
    end if;
    v_marka_nrm := lower(translate(v_marka_ad, 'İıŞşĞğÜüÖöÇçÂâÎîÛû', 'iissgguuooccaaiiuu'));
    v_marka_kod := trim(both '-' from regexp_replace(regexp_replace(normalize(v_marka_nrm, nfkd), '[\u0300-\u036f]', '', 'g'), '[^a-z0-9]+', '-', 'g'));
    if v_marka_kod = '' then
      raise exception 'katalog_seri_ekle: marka adından adres üretilemedi (ASCII harf/rakam yok)' using errcode = '22023';
    end if;
  end if;

  -- 2) Kiracı kilidi (katalog_dogrulama_tetik ile AYNI anahtar; aynı işlemde yeniden alınabilir).
  perform pg_advisory_xact_lock(hashtextextended('katalog:' || p_tenant_id::text, 0));

  -- 3) Marka: seçili marka aynı kiracıda olmalı; yeni marka adı verildiyse aynı adlı marka yeniden açılmaz (kullanılır), yoksa AYNI işlemde açılır.
  if v_marka_id is not null then
    select k.kod, k.durum into v_mk from public.katalog_marka k where k.tenant_id = p_tenant_id and k.id = v_marka_id;
    if not found then
      raise exception 'katalog_seri_ekle: marka yok' using errcode = 'P0002';
    end if;
    if v_mk.durum = 'arsiv' then
      raise exception 'katalog_seri_ekle: marka arşivde (kod %); arşivden çıkarılmadan seri açılmaz', v_mk.kod using errcode = '23505';
    end if;
  elsif v_marka_ad is not null then
    select k.id, k.kod, k.durum into v_mk
      from public.katalog_marka k
     where k.tenant_id = p_tenant_id
       and lower(translate(btrim(regexp_replace(k.ad, '\s+', ' ', 'g')), 'İıŞşĞğÜüÖöÇçÂâÎîÛû', 'iissgguuooccaaiiuu')) = v_marka_nrm
     order by k.created_at, k.id
     limit 1;
    if found then
      if v_mk.durum = 'arsiv' then
        raise exception 'katalog_seri_ekle: aynı adlı marka arşivde (kod %); arşivden çıkarılmadan kullanılamaz', v_mk.kod using errcode = '23505';
      end if;
      v_marka_id := v_mk.id;
      v_marka_islem := 'var';
    else
      if exists (select 1 from public.katalog_marka k where k.tenant_id = p_tenant_id and (k.kod = v_marka_kod or k.slug = v_marka_kod)) then
        raise exception 'katalog_seri_ekle: bu marka adı başka bir markanın kodu/adresiyle çakışıyor: %', v_marka_kod using errcode = '23505';
      end if;
      perform set_config('katalog.cagiran', 'panel', true);
      insert into public.katalog_marka (tenant_id, kod, ad, slug, sira, durum, kaynak)
      values (p_tenant_id, v_marka_kod, v_marka_ad, v_marka_kod, 0, 'taslak', 'panel')
      returning id into v_marka_id;
      perform set_config('katalog.cagiran', '', true);
      v_marka_islem := 'ekle';
    end if;
  end if;

  if v_marka_id is null then
    v_marka_islem := 'yok';  -- ayar "marka zorunlu değil" iken markasız seri
  end if;

  -- 4) Diğer bağlar aynı kiracıda mı (açık hata; bileşik FK ikinci savunma).
  if not exists (select 1 from public.katalog_kategori c where c.tenant_id = p_tenant_id and c.id = p_kategori_id) then
    raise exception 'katalog_seri_ekle: tür (kategori) yok' using errcode = 'P0002';
  end if;
  if p_ust_aile_id is not null
     and not exists (select 1 from public.katalog_ust_aile u where u.tenant_id = p_tenant_id and u.marka_id = v_marka_id and u.id = p_ust_aile_id) then
    raise exception 'katalog_seri_ekle: üst aile yok (bu markaya ait değil)' using errcode = 'P0002';
  end if;

  -- 5) Aynı adlı seri (aynı marka, normalleşmiş ad) İKİNCİ KEZ açılmaz: mevcut satır döner, yazım yapılmaz.
  select a.id, a.kod, a.ad_tr, a.kategori_id, a.durum, a.updated_at into v_mevcut
    from public.katalog_aile a
   where a.tenant_id = p_tenant_id and a.marka_id is not distinct from v_marka_id
     and lower(translate(btrim(regexp_replace(a.ad_tr, '\s+', ' ', 'g')), 'İıŞşĞğÜüÖöÇçÂâÎîÛû', 'iissgguuooccaaiiuu')) = v_nrm
   order by a.created_at, a.id
   limit 1;
  if found then
    if v_mevcut.durum = 'arsiv' then
      raise exception 'katalog_seri_ekle: aynı adlı seri arşivde (kod %); arşivden çıkarılmadan yeniden açılmaz', v_mevcut.kod using errcode = '23505';
    end if;
    return jsonb_build_object('id', v_mevcut.id, 'kod', v_mevcut.kod, 'ad_tr', v_mevcut.ad_tr, 'kategori_id', v_mevcut.kategori_id,
                              'durum', v_mevcut.durum, 'updated_at', v_mevcut.updated_at::text, 'islem', 'var',
                              'marka_id', v_marka_id, 'marka_islem', v_marka_islem);
  end if;

  -- 6) Başka bir seri bu kod ya da adresi taşıyorsa açık hata (ad farklı, kod aynı: ör. başka markada aynı ad). kod ve slug_tr ayrı ayrı tekildir; ikisi de aranır.
  if exists (select 1 from public.katalog_aile a where a.tenant_id = p_tenant_id and (a.kod = v_kod or a.slug_tr = v_kod)) then
    raise exception 'katalog_seri_ekle: bu ad başka bir serinin kodu/adresiyle çakışıyor: %', v_kod using errcode = '23505';
  end if;
  if v_slug_en is not null and exists (select 1 from public.katalog_aile a where a.tenant_id = p_tenant_id and a.slug_en = v_slug_en) then
    raise exception 'katalog_seri_ekle: İngilizce adres başka bir seride var: %', v_slug_en using errcode = '23505';
  end if;

  -- 7) Yazım: etiket katalog_dogrulama_tetik'in kapısıdır (etiketsiz yazım 42501); denetim tetiği satırı admin_audit_log'a işler.
  perform set_config('katalog.cagiran', 'panel', true);
  insert into public.katalog_aile (tenant_id, marka_id, kategori_id, ust_aile_id, kod, seri_kodu, ad_tr, ad_en, slug_tr, slug_en, aciklama_tr, aciklama_en, kapak_gorsel_yol, sira, durum, kaynak)
  values (p_tenant_id, v_marka_id, p_kategori_id, p_ust_aile_id, v_kod, v_seri_kodu, v_ad, v_ad_en, v_kod, v_slug_en, v_aciklama_tr, v_aciklama_en, v_kapak, 0, 'taslak', 'panel')
  returning id, updated_at into v_id, v_upd;
  perform set_config('katalog.cagiran', '', true);

  return jsonb_build_object('id', v_id, 'kod', v_kod, 'ad_tr', v_ad, 'kategori_id', p_kategori_id, 'durum', 'taslak', 'updated_at', v_upd::text, 'islem', 'ekle',
                            'marka_id', v_marka_id, 'marka_islem', v_marka_islem);
end
$$;

revoke all on function public.katalog_seri_ekle(uuid, uuid, uuid, text, text, uuid, text, text, text, text, text) from public, anon, service_role;
grant execute on function public.katalog_seri_ekle(uuid, uuid, uuid, text, text, uuid, text, text, text, text, text) to authenticated;

commit;
