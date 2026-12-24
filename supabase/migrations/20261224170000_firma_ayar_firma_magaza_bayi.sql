-- ALT-417 · firma_ayar: üç yeni alan (firma, magaza, bayi) + biçim kısıtı + okuma/yazma politikaları, TEK migration
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NİÇİN (cetvel: docs/standards/migration-safety-standard.md, rls-yetki-karari-standard.md; kaynak TSR-251 ve TSR-252 D0)
-- ═════════════════════════════════════════════════════════════════════════════
-- Panel "Firma bilgileri", "Mağaza ayarları" ve "Bayi ayarları" ekranlarının kayıt yeri. OPS kararı (24 Aralık, D0): üçü TEK migration'da gelir
-- (firma_ayar_alan_ck ve biçim kısıtı bir kez güncellenir). Alan başına tek jsonb nesnesi kalıbı aynen korunur.
--
-- KARARLAR
--   1) firma_ayar_alan_ck listesine 'firma', 'magaza', 'bayi' eklenir (mevcut yedi alan aynen).
--   2) Biçim kısıtı: gorunum ve genel dalları AYNEN korunur; yeni üç alan için public.firma_ayar_bicim_gecerli(alan, deger) çağrılır. Alt sorgu CHECK'te yazılamaz,
--      bu yüzden anahtar tabloları ve doğrulama bu IMMUTABLE yardımcıdadır (yalnız tanımlı anahtarlar, her anahtarın türü ve sınırı; fazla anahtar ya da yanlış tür RED).
--      Şartnamede JSON anahtar adları yazılı değildi (yalnız etiketler): adlar buradadır ve okuyucu kartları (Ürün, Satış) bu adlarla yazılır.
--      Doğrulamalar şartname MM-3: VKN 10 hane, T.C. kimlik 11 hane, MERSİS 16 hane, GİB etiketi `urn:mail:<ad>@<alan.uzantı>` ve posta etiketi gönderici etiketinden FARKLI.
--      Yardımcı SECURITY INVOKER ve IMMUTABLE; yalnız authenticated ve service_role çalıştırabilir (anon/public yok; anonun bu tabloya yazma yolu yoktur).
--   3) YETKİ. YAZMA (ekle ve değiştir): üç alanda da modülsüz `firma_ayar` eylemi (yalnız super_admin ve admin; bildirim, gorunum, genel ile aynı). Gerekçe: künye,
--      banka seçimi, satış kipi ve bayi iskontosu firma genelini bağlayan kararlardır. OKUMA: firma ve magaza için panel kapısı + modülsüz `gor` eylemi (viewer dahil; bildirim alanıyla aynı davranış, modül paketi kapısı yok)
--      (bildirim alanıyla aynı kalıp: belge basan satış/muhasebe kullanıcısı künyeyi okuyabilmeli); bayi için cari modülünde `gor` (iskonto, vade ve risk limiti ticari koşuldur).
--      Site ve vitrin okuması müşteri oturumuyla yapılmaz: sunucu tarafında service_role ile okunur (RLS atlar). Silme politikası YOK (kalıp aynı).
--   4) MM-9: satış kipi `site_settings.satis_kipi` kaydına DOKUNULMAZ ve bu migration o tabloya HİÇ yazmaz. magaza.satis_kipi yalnız panelin istek kaydıdır;
--      satışı açmak ve `satis_kipi_oku()` sonucu ayrı, fail-closed yoldadır (okuyucu kartı).
--   5) Kısıt kalıbı (squawk, INV-MIGRATION-3): eski kısıtlar DÜŞER, yenileri DO bloğunda NOT VALID eklenir, VALIDATE bloğun DIŞINDA. Dürüst yorum: tabloda canlıda 3 satır var
--      (teklif, gorunum, genel; Supabase salt-okuma ölçümü, 24 Aralık), taramanın kilit maliyeti ihmal edilebilir; mevcut satırlar yeni dallara girmez.
--
-- ANAHTAR SÖZLÜĞÜ (tür kodu: S~n dizge 1..n karakter · E~a|b numaralı küme · R~regex · I~lo~hi tam sayı · N~lo~hi sayı · B mantıksal · L~n dizge dizisi en çok n öğe
--   (her öğe 1..64 karakter) · V~a|b|c sayı kümesi)
--   firma  : firma_adi, telefon, whatsapp, eposta, calisma_saatleri, adres, instagram, linkedin, firma_turu (sirket|sahis), ticaret_unvani, vkn, tckn, vergi_dairesi,
--            mersis_no, ticaret_sicil_no, e_belge_mukellefiyet (efatura|earsiv|kagit), ozel_entegrator, gb_etiketi, pk_etiketi, belge_banka_hesaplari, mali_yil_basi (1-12)
--            (logo = gorunum.logo_yolu, para birimi = genel.para_birimi: ikinci kayıt AÇILMAZ; dönem kilidi `donem` alanıdır, mali yıl başı ona ait DEĞİL)
--   magaza : satis_kipi (teklif|satis|ikisi), fiyat_gosterimi (kdv_dahil|kdv_haric|gizli), stok_bilgisi (goster|sor|gizle), montaj (var|yok), kart_acik, taksit_azami (1|3|6|9|12),
--            havale_acik, iban, alici_adi, kargo_modeli (sabit|esik|agirlik), kargo_ucreti, ucretsiz_kargo_siniri, kargo_kg_basi, kargo_taban, teslim_suresi_yazisi,
--            kargo_agirlik_siniri, teslimat_kargo, teslimat_magaza, teslimat_nakliye, kisa_tanitim, site_basligi, arama_aciklamasi
--   bayi   : basvuru_acik, pesin_iskonto (0-100), vade_gun (0-365), risk_asimi (uyar|onaya_dus), min_siparis_tutari
--   Bilinen sınırlar (okuyucu kartlarına şart): (a) değerler kaçışsız basılmaz (HTML, JSON-LD, e-posta başlığı); (b) belge_banka_hesaplari öğeleri doğrulanmamış kimliktir, okuyucu tenant_id ile süzer; (c) firma/magaza/bayi için denetim izi tetiği ayrı kartta (ALT-418).
--   Boş başlar: kayıt yoksa ya da anahtar yoksa okuyucu şartname MM-1 / bayi varsayılanını uygular (varsayılan DB'de DEĞİL, okuyucudadır).
--
-- GERİ ALMA: scripts/db/geri-alma/20261224170000_firma_ayar_firma_magaza_bayi.geri-al.sql (elle, tek işlem; yeni alanlarda satır varsa DURUR, veriyi silmez: önce yedekle ve sil).
-- TİP/TABAN: firma_ayar.alan düz text; Row/Insert/Update tipleri DEĞİŞMEZ. Fonksiyon eklendiği için Functions tipi değişir: INV-TIP-DRIFT-1 için tip PR'ı ve şema tabanı aynı gün.

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- ─── 1) Biçim doğrulama yardımcısı ──────────────────────────────────────────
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
      "belge_banka_hesaplari": "L~20", "mali_yil_basi": "I~1~12"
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
comment on function public.firma_ayar_bicim_gecerli(text, jsonb) is 'firma_ayar_deger_bicim_ck yardımcısı (ALT-417): firma, magaza ve bayi alanlarının anahtar tablosu ve tür/sınır doğrulaması. IMMUTABLE, SECURITY INVOKER.';
revoke all on function public.firma_ayar_bicim_gecerli(text, jsonb) from public, anon;
grant execute on function public.firma_ayar_bicim_gecerli(text, jsonb) to authenticated, service_role;

comment on table public.firma_ayar is 'Firma ayarı: alan başına bir jsonb nesnesi (cari, donem, teklif, stok, bildirim, gorunum, genel, firma, magaza, bayi). Okuma panel kapısı + ilgili modülde gor (bildirim, firma, magaza: modülsüz gor eylemi; bayi: cari gor; gorunum ve genel: yalnız panel kapısı); yazma cari, teklif, stok ve donem için ilgili modülde ayar; bildirim, gorunum, genel, firma, magaza ve bayi için modülsüz firma_ayar eylemi (yalnız super_admin ve admin). gorunum ve genel anahtarları firma_ayar_deger_bicim_ck ile, firma, magaza ve bayi firma_ayar_bicim_gecerli ile sınırlı. ALT-276 ERP-1a, ALT-417.';

-- ─── 2) Kısıtlar ────────────────────────────────────────────────────────────
alter table public.firma_ayar drop constraint if exists firma_ayar_alan_ck;
alter table public.firma_ayar drop constraint if exists firma_ayar_deger_bicim_ck;

do $k$
begin
  alter table public.firma_ayar
    add constraint firma_ayar_alan_ck check (alan in ('cari', 'donem', 'teklif', 'stok', 'bildirim', 'gorunum', 'genel', 'firma', 'magaza', 'bayi')) not valid;
  alter table public.firma_ayar
    add constraint firma_ayar_deger_bicim_ck check (
      case alan
        when 'gorunum' then
          (deger - array['tema', 'logo_yolu', 'birincil_renk', 'ikincil_renk']) = '{}'::jsonb
          and (not (deger ? 'tema') or (jsonb_typeof(deger -> 'tema') = 'string' and char_length(deger ->> 'tema') between 1 and 64))
          and (not (deger ? 'logo_yolu') or (jsonb_typeof(deger -> 'logo_yolu') = 'string' and char_length(deger ->> 'logo_yolu') between 1 and 1000))
          and (not (deger ? 'birincil_renk') or (jsonb_typeof(deger -> 'birincil_renk') = 'string' and char_length(deger ->> 'birincil_renk') between 1 and 64))
          and (not (deger ? 'ikincil_renk') or (jsonb_typeof(deger -> 'ikincil_renk') = 'string' and char_length(deger ->> 'ikincil_renk') between 1 and 64))
        when 'genel' then
          (deger - array['varsayilan_dil', 'para_birimi']) = '{}'::jsonb
          and (not (deger ? 'varsayilan_dil') or (jsonb_typeof(deger -> 'varsayilan_dil') = 'string' and (deger ->> 'varsayilan_dil') in ('tr', 'en')))
          and (not (deger ? 'para_birimi') or (jsonb_typeof(deger -> 'para_birimi') = 'string' and (deger ->> 'para_birimi') in ('TRY', 'USD', 'EUR')))
        when 'firma' then public.firma_ayar_bicim_gecerli(alan, deger)
        when 'magaza' then public.firma_ayar_bicim_gecerli(alan, deger)
        when 'bayi' then public.firma_ayar_bicim_gecerli(alan, deger)
        else true
      end
    ) not valid;
end
$k$;

-- ─── 3) Politikalar (üç yeni alan; mevcut yedi alan aynen) ───────────────────
drop policy if exists firma_ayar_okuma on public.firma_ayar;
create policy firma_ayar_okuma on public.firma_ayar
  for select to authenticated
  using (
    tenant_id = (select public.erp_kiracim())
    and case alan
      when 'cari' then (select public.erp_yetki_k('cari', 'gor'))
      when 'teklif' then (select public.erp_yetki_k('satis', 'gor'))
      when 'stok' then (select public.erp_yetki_k('stok', 'gor'))
      when 'donem' then (select public.erp_yetki_k('muhasebe', 'gor'))
      when 'bildirim' then (select public.erp_eylem_k('gor'))
      when 'gorunum' then true
      when 'genel' then true
      when 'firma' then (select public.erp_eylem_k('gor'))
      when 'magaza' then (select public.erp_eylem_k('gor'))
      when 'bayi' then (select public.erp_yetki_k('cari', 'gor'))
      else false
    end
  );

drop policy if exists firma_ayar_ekle on public.firma_ayar;
create policy firma_ayar_ekle on public.firma_ayar
  for insert to authenticated
  with check (
    tenant_id = (select public.erp_kiracim())
    and case alan
      when 'cari' then (select public.erp_yetki_k('cari', 'ayar'))
      when 'teklif' then (select public.erp_yetki_k('satis', 'ayar'))
      when 'stok' then (select public.erp_yetki_k('stok', 'ayar'))
      when 'donem' then (select public.erp_yetki_k('muhasebe', 'ayar'))
      when 'bildirim' then (select public.erp_eylem_k('firma_ayar'))
      when 'gorunum' then (select public.erp_eylem_k('firma_ayar'))
      when 'genel' then (select public.erp_eylem_k('firma_ayar'))
      when 'firma' then (select public.erp_eylem_k('firma_ayar'))
      when 'magaza' then (select public.erp_eylem_k('firma_ayar'))
      when 'bayi' then (select public.erp_eylem_k('firma_ayar'))
      else false
    end
  );

drop policy if exists firma_ayar_degistir on public.firma_ayar;
create policy firma_ayar_degistir on public.firma_ayar
  for update to authenticated
  using (
    tenant_id = (select public.erp_kiracim())
    and case alan
      when 'cari' then (select public.erp_yetki_k('cari', 'ayar'))
      when 'teklif' then (select public.erp_yetki_k('satis', 'ayar'))
      when 'stok' then (select public.erp_yetki_k('stok', 'ayar'))
      when 'donem' then (select public.erp_yetki_k('muhasebe', 'ayar'))
      when 'bildirim' then (select public.erp_eylem_k('firma_ayar'))
      when 'gorunum' then (select public.erp_eylem_k('firma_ayar'))
      when 'genel' then (select public.erp_eylem_k('firma_ayar'))
      when 'firma' then (select public.erp_eylem_k('firma_ayar'))
      when 'magaza' then (select public.erp_eylem_k('firma_ayar'))
      when 'bayi' then (select public.erp_eylem_k('firma_ayar'))
      else false
    end
  )
  with check (
    tenant_id = (select public.erp_kiracim())
    and case alan
      when 'cari' then (select public.erp_yetki_k('cari', 'ayar'))
      when 'teklif' then (select public.erp_yetki_k('satis', 'ayar'))
      when 'stok' then (select public.erp_yetki_k('stok', 'ayar'))
      when 'donem' then (select public.erp_yetki_k('muhasebe', 'ayar'))
      when 'bildirim' then (select public.erp_eylem_k('firma_ayar'))
      when 'gorunum' then (select public.erp_eylem_k('firma_ayar'))
      when 'genel' then (select public.erp_eylem_k('firma_ayar'))
      when 'firma' then (select public.erp_eylem_k('firma_ayar'))
      when 'magaza' then (select public.erp_eylem_k('firma_ayar'))
      when 'bayi' then (select public.erp_eylem_k('firma_ayar'))
      else false
    end
  );

commit;

-- VALIDATE bloğun DIŞINDA (squawk: NOT VALID ile VALIDATE aynı DO bloğunda ve aynı işlemde kilit kazancı sağlamaz; tablo 3 satır).
alter table public.firma_ayar validate constraint firma_ayar_alan_ck;
alter table public.firma_ayar validate constraint firma_ayar_deger_bicim_ck;
