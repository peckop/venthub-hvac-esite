-- STS-100 · firma_ayar.firma: satış için zorunlu satıcı alanlarının eksik üçü (kep_adresi, iade_adresi, kargo_firmalari)
--
-- ⚠ MIGRATION İÇERİR: bu dosya prod'a otomatik uygulanır. Yalnız Recep onayıyla birleştirilir.
--
-- NİÇİN (cetvel: docs/standards/migration-safety-standard.md, edge-function-security-standard.md; plan STS-87 §3.1b)
-- Satış açılırken ödeme ucunun ve sitenin ORTAK okuyacağı satıcı bilgisi tek yerde durur: firma_ayar.firma (OPS kararı 25 Aralık).
-- legal.ts'teki SATIS_ICIN_ZORUNLU_SATICI_ALANLARI listesinin on alanından yedisi firma anahtarlarında zaten vardır
-- (ticaret_unvani, adres, eposta, telefon, vergi_dairesi, vkn, mersis_no); üçü yoktur: KEP adresi, iade adresi, kargo firmaları.
-- Bu migration yalnız o üç anahtarı biçim yardımcısına ekler. Başka alana, kısıta, politikaya DOKUNMAZ; satış kipine yazmaz.
-- Yardımcı gövdesi 20261224170000'dakiyle birebirdir (satır satır karşılaştırıldı); tek fark firma anahtar tablosundaki üç yeni anahtar.
--   kep_adresi      S~200
--   iade_adresi     S~500
--   kargo_firmalari L~10 (her öğe 1..64 karakter)
-- TİP: fonksiyon imzası değişmez; database.types.ts etkilenmez.
-- GERİ ALMA: scripts/db/geri-alma/20261225010000_sts100_firma_satici_alanlari.geri-al.sql (yeni üç anahtardan biri bir satırda varsa DURUR, veriyi silmez).
-- Mevcut satırlar: yeni anahtarlar eklemedir, mevcut kayıt geçerli kalır; kısıt yeniden doğrulanmaz.
-- Kaynak taslak: Satış (STS-100). Yazan ve damgayı veren: ALTYAPI (migration alanı).

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

create or replace function public.firma_ayar_bicim_gecerli(p_alan text, p_deger jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $f$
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
      "kisa_tanitim": "S~500", "site_basligi": "S~120", "arama_aciklamasi": "S~300"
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
$f$;
comment on function public.firma_ayar_bicim_gecerli(text, jsonb) is 'firma_ayar_deger_bicim_ck yardımcısı (ALT-417, STS-100): firma, magaza ve bayi alanlarının anahtar tablosu ve tür/sınır doğrulaması. IMMUTABLE, SECURITY INVOKER.';
revoke all on function public.firma_ayar_bicim_gecerli(text, jsonb) from public, anon;
grant execute on function public.firma_ayar_bicim_gecerli(text, jsonb) to authenticated, service_role;

commit;
