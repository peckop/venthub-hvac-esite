-- STS-130 ilk dilim, VERİTABANI kısmı (PR-B): panelden ELLE teklif taslağı açma işlevi + 'manual' kaynakta iç talep bildiriminin (ileti) kapatılması. Ekran bağlantısı (PR-C) AYRI dilimdir.
-- KAYNAK/CETVEL: docs/standards/migration-safety-standard.md, rls-yetki-karari-standard.md, db-grant-hygiene-standard.md, denetim-izi-standard.md, edge-function-security-standard.md.
--   Kalıp: 20261230150000_teklif_toplu_sil.sql (quote_toplu_sil: aktör kapısı, kiracı canlı profilden, denetim satırı, grant/revoke). BU MIGRATION #4144'ÜN ÜSTÜNE biner:
--   'manual' değerini source kısıtına ve quotes_insert politikasını (müşteri kolu 'manual' yazamaz) o migration kurar; burada YALNIZ yeni işlev ve tetik süzgeci vardır, onlara dokunulmaz.
-- İŞLEV public.quote_manual_taslak_olustur(p_baslik jsonb, p_kalemler jsonb) → uuid: SECURITY DEFINER, search_path boş, yalnız authenticated; kapı İÇİNDE:
--   Yetki: erp_yetki_alan_k('teklif', 'ekle') (ALAN düzeyi). Kiracı erp_kiracim() ile CANLI profilden; kiracı parametresi YOK; ham user_metadata okunmaz. Oturumsuz / yetkisiz / paketsiz kiracı 42501.
--   Başlık (jsonb nesne): contact_name, contact_email ve contact_phone ZORUNLU (quote-standard §2.5 / R16: kimliksiz teklif olmaz; boş ya da yalnız boşluk 22023).
--     contact_name kırpılır, 1..200, denetim karakteri (satır sonu, sekme) yok; contact_email en çok 254, gevşek biçim x@y.z; contact_phone en çok 40, denetim karakteri yok;
--     currency 3 büyük harf (varsayılan TRY; kalemler belge para birimini taşır).
--   Kalemler (jsonb dizi, 1..50): product_id ZORUNLU (uuid; ürün AYNI kiracıda, var, silinmemiş (deleted_at boş) ve arşivde olmayan (status archived değil) olmalı; draft ürün KABUL edilir; başka kiracının, olmayan, silinmiş ya da arşivli ürün AYNI hatayı verir, sızıntı yok), product_name ürünün CANLI adıdır (DB'den; istemciden alınmaz),
--     qty tamsayı 1..9999, unit_price >= 0 (opsiyonel; en çok iki ondalık), tax_rate 0..100 (opsiyonel; en çok iki ondalık), discount_rate (opsiyonel; yalnız 0 kabul, 0'dan büyük REDDEDİLİR: yayım şimdilik iskontolu kalemi reddediyor (20260925082744_quote_yayim_sunucu.sql), yayımlanamayacak taslak açılmasın; yayım iskontoyu destekleyince bu sınır kalkar),
--     note (opsiyonel, en çok 500, yalnız boşluk/satır sonu/sekme olamaz). Toplam sınırı: fiyatlı kalemlerin qty * unit_price toplamı venthub_quotes.total_amount (numeric(12,2)) sınırına sığmalıdır (9999999999.99), taşarsa 22023
--     (yoksa yayımda total_amount taşması). Hatalı girdi 22023.
--   line_total: NULL BIRAKILIR. Şemada kalem tutarını yazan bir DB işlevi YOKTUR (ölçüldü: baseline + migrations; stamp_quote_published yalnız total_amount'u round(sum(qty * unit_price), 2) ile yayımda türetir);
--     belge hesabı yalnız istemci tarafındadır (apps/site lib/alan/belge.ts). İkinci bir formül buraya yazılmadı; line_total belge hesabı bağlanınca (PR-C ya da ayrı kayıt) doldurulur.
--   Yazılan teklif: source = 'manual', status = 'draft' (kolon varsayılanı değil, açıkça), user_id NULL, quote_no ve yayım alanlarına DOKUNULMAZ (numarasız; numara yayımda tetikte üretilir), revision_no kolon varsayılanı.
--   Başlık ve kalemler TEK işlemde (işlev tek ifadedir); herhangi bir hatada hiçbir satır kalmaz.
--   Denetim: her çağrıda aynı işlemde admin_audit_log satırı: tenant_id AÇIK, table_name 'venthub_quotes', row_pk teklif id, action 'quote_manual_create', before NULL, after {kalem_sayisi, source, para}.
--     Müşteri adı, e-posta, telefon, tutar denetim satırına YAZILMAZ (KVKK).
-- İLETİ ENGELİ (kritik): trg_notify_quote_request_created tetiği 'manual' kaynakta ÇALIŞMAZ. Üç katman:
--   (1) tetik tanımı WHEN (new.source is distinct from 'manual') ile yeniden kurulur (aynı ad, aynı işlev, AFTER INSERT FOR EACH ROW; 20261115213000 ve baseline ile birebir, yalnız WHEN eklendi);
--   (2) notify_quote_request_created işlev gövdesinin başına 'manual' ise çık satırı eklenir (savunma derinliği: tetik başka bir yoldan yeniden kurulsa bile ağ çağrısı çıkmaz); gövdenin kalanı AYNEN;
--   (3) supabase/functions/quote-notification-webhook/index.ts kaydı okuduktan sonra source = 'manual' ise 200 ile atlar (ileti ve damga yazmaz).
--   pdp, cart ve project kaynaklı talepte davranış DEĞİŞMEDİ (tetik hâlâ çağrılır).
-- STS-130 ŞARTI (bu PR'da DEĞİŞMEYENLER; sonraki PR-C'de ele alınır): 'manual' kaynağını OKUYAN site ve eski admin yerleri bu PR'da dokunulmamıştır: QuoteSource tipi, tkl.kaynak-* etiket anahtarları,
--   eski admin sözlüğü. 'manual' kaynaklı satır oluşabileceğinden o yerler PR-C'de 'manual' dalını öğrenir; o zamana kadar işlev panele BAĞLI DEĞİLDİR; bu bir GÜVENLİK SINIRI DEĞİL, yalnız ekran bağlantısının yokluğudur: yetkili oturum işlevi doğrudan RPC ile çağırabilir (kapı işlev içindedir).
--   ⚠ B7 (PR-C ÖN KOŞULU): sales rolü 'ekle' kapısından geçer ve işlev fiyat (unit_price) YAZAR; sales'in o fiyatı/tutarı okuma yolu (maliyet/fiyat görünürlüğü) PR-C'de sales ekranı açılmadan ÖNCE çözülmelidir.
--   ⚠ B3 (Edge süzgeci, ileride): quote-notification-webhook'taki manual süzgeci bugün yalnız talep olayını bekler; yayım olayı (published) aynı uca gelirse süzgeç onu da YUTAR. Yayım dalı yazılırken
--     olay ayrımı (talep / yayım) manual süzgecinden ÖNCE gelmelidir.
-- GERİ ALMA SIRASI: (a) PR-C varsa ÖNCE o geri alınır (ekran işlevi çağırmasın), (b) sonra bu migration: hazır betik scripts/db/geri-alma/20261230160000_teklif_manual_taslak.geri-al.sql
--   (işlevi düşürür, tetiği WHEN'siz eski tanımına ve işlev gövdesini süzgeçsiz eski hâline döndürür; açılmış 'manual' taslaklara DOKUNMAZ: onlar #4144'ün quote_toplu_sil işleviyle silinir ya da kalır),
--   (c) Edge süzgeci yalnız git revert ile geri alınır; revert master'a girince deploy-functions KENDİLİĞİNDEN tetiklenir (ayrı bir dağıtım kapısı yoktur).
--   ⚠ Süzgeç, 'manual' satırlar ve yazma yolu (işlev, PR-C ekranı) DURDUKÇA geri alma betiği çalıştırılmaz: betik tetiği süzgeçsiz kurar ve kalan 'manual' satır ya da yazan yol ileti ürettirir. #4144'ün kendi geri alması bu migration'dan SONRA yapılır (source kısıtı 'manual' satırı barındırdıkça düşmez).
-- TİP/TABAN: yeni işlev tipe girer (pnpm supabase:gen, ALTYAPI); şema tabanı yenilenir (INV-TABAN-TAZE-1). src/types/database.types.ts bu dalda ELLE değiştirilmedi.
-- ⚠ MIGRATION İÇERİR (kural 13): master'a birleşince prod'a OTOMATİK uygulanır; yalnız Recep onayıyla birleşir. security-reviewer okuması zorunlu.
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- ─── 1) İleti engeli: işlev gövdesi (savunma derinliği) ──────────────────────
-- Gövde 20261115213000_webhook_gonderen_imzali_base64.sql ile birebir; tek fark ilk satırdaki süzgeçtir. create or replace: sahiplik, SECURITY DEFINER, search_path ve mevcut ACL korunur.
create or replace function public.notify_quote_request_created()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'extensions', 'vault'
as $function$
declare
  webhook_url text;
  webhook_secret text;
  req_id bigint;
  v_govde jsonb;
  v_olay text;
  v_zaman text;
  v_imza text;
begin
  -- STS-130: elle açılan taslak müşteri talebi DEĞİLDİR; iç bildirim ve ileti gitmez (tetik WHEN koşulunun yedeği).
  if new.source = 'manual' then
    return new;
  end if;

  -- Vault'tan okunur (SECURITY DEFINER erişimi var). Düz metin sır KOYULMAZ:
  -- fonksiyon gövdesi pg_proc'ta okunabilir olduğu için sır oraya yazılamaz (#584 dersi).
  select decrypted_secret into webhook_secret
  from vault.decrypted_secrets
  where name = 'quote_webhook_secret'
  limit 1;

  select decrypted_secret into webhook_url
  from vault.decrypted_secrets
  where name = 'quote_webhook_url'
  limit 1;

  if webhook_secret is null or webhook_secret = '' or webhook_url is null or webhook_url = '' then
    raise warning '[notify_quote_request_created] Vault kaydi eksik (quote_webhook_secret/url) — bildirim ATLANDI, teklif kaydi %s korundu', new.id;
    return new;
  end if;

  v_govde := jsonb_build_object('quote_id', new.id, 'record', to_jsonb(new));
  v_olay := gen_random_uuid()::text;
  v_zaman := (extract(epoch from now()) * 1000)::bigint::text;
  v_imza := encode(
    extensions.hmac(v_zaman || '.' || v_olay || '.' || v_govde::text, webhook_secret, 'sha256'),
    'base64'
  );

  select net.http_post(
    url := webhook_url,
    body := v_govde,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-signature', v_imza,
      'x-timestamp', v_zaman,
      'x-event-id', v_olay
    ),
    timeout_milliseconds := 5000
  ) into req_id;

  return new;
end;
$function$;

-- ─── 2) İleti engeli: tetik tanımı ───────────────────────────────────────────
-- Aynı ad, aynı olay (AFTER INSERT FOR EACH ROW), aynı işlev; yalnız WHEN eklenir. drop + create aynı işlemde: kısa pencere yok.
drop trigger if exists trg_notify_quote_request_created on public.venthub_quotes;
create trigger trg_notify_quote_request_created
  after insert on public.venthub_quotes
  for each row
  when (new.source is distinct from 'manual')
  execute function public.notify_quote_request_created();

-- ─── 3) quote_manual_taslak_olustur ──────────────────────────────────────────

create or replace function public.quote_manual_taslak_olustur(p_baslik jsonb, p_kalemler jsonb)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $f$
declare
  v_kiraci   uuid := public.erp_kiracim();
  v_aktor    uuid := (select auth.uid());
  v_ad       text;
  v_eposta   text;
  v_tel      text;
  v_para     text;
  v_ham      jsonb;
  v_teklif   uuid;
  v_adet     int;
  k          jsonb;
  s          bigint;
  v_pid      uuid;
  v_urun     text;
  v_qty      numeric;
  v_fiyat    numeric;
  v_kdv      numeric;
  v_isk      numeric;
  v_not      text;
  v_toplam   numeric := 0;
begin
  -- Kapı ERP yetki sistemindedir: ALAN düzeyi: 'teklif' alanında 'ekle'. Kiracı canlı profilden; çözülemezse ya da yetki NULL/false ise KAPALI.
  if v_aktor is null or v_kiraci is null or not coalesce(public.erp_yetki_alan_k('teklif', 'ekle'), false) then
    raise exception 'yetkisiz' using errcode = '42501';
  end if;

  if p_baslik is null or jsonb_typeof(p_baslik) <> 'object' then
    raise exception 'quote_manual_taslak_olustur: baslik nesne olmali' using errcode = '22023';
  end if;
  if p_kalemler is null or jsonb_typeof(p_kalemler) <> 'array' then
    raise exception 'quote_manual_taslak_olustur: kalemler dizi olmali' using errcode = '22023';
  end if;

  -- Başlık: tip denetimi sıkıdır (metin olmayan değer sessizce metne çevrilmez).
  v_ham := p_baslik -> 'contact_name';
  if v_ham is null or jsonb_typeof(v_ham) <> 'string' then
    raise exception 'quote_manual_taslak_olustur: contact_name zorunlu' using errcode = '22023';
  end if;
  v_ad := btrim(v_ham #>> '{}');
  if char_length(v_ad) < 1 or char_length(v_ad) > 200 or v_ad !~ '[^[:space:]]' or v_ad ~ '[[:cntrl:]]' then
    raise exception 'quote_manual_taslak_olustur: contact_name 1..200 karakter olmali (bosluk ve denetim karakteri disinda)' using errcode = '22023';
  end if;

  -- E-posta ve telefon ZORUNLUDUR (quote-standard §2.5 / R16: kimliksiz teklif olmaz).
  v_ham := p_baslik -> 'contact_email';
  if v_ham is null or jsonb_typeof(v_ham) <> 'string' then
    raise exception 'quote_manual_taslak_olustur: contact_email zorunlu' using errcode = '22023';
  end if;
  v_eposta := btrim(v_ham #>> '{}');
  if char_length(v_eposta) > 254 or v_eposta !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'quote_manual_taslak_olustur: contact_email gecersiz' using errcode = '22023';
  end if;

  v_ham := p_baslik -> 'contact_phone';
  if v_ham is null or jsonb_typeof(v_ham) <> 'string' then
    raise exception 'quote_manual_taslak_olustur: contact_phone zorunlu' using errcode = '22023';
  end if;
  v_tel := btrim(v_ham #>> '{}');
  if char_length(v_tel) < 1 or char_length(v_tel) > 40 or v_tel !~ '[^[:space:]]' or v_tel ~ '[[:cntrl:]]' then
    raise exception 'quote_manual_taslak_olustur: contact_phone 1..40 karakter olmali (bosluk ve denetim karakteri disinda)' using errcode = '22023';
  end if;

  v_ham := p_baslik -> 'currency';
  if v_ham is null or jsonb_typeof(v_ham) = 'null' then
    v_para := 'TRY';
  elsif jsonb_typeof(v_ham) <> 'string' or (v_ham #>> '{}') !~ '^[A-Z]{3}$' then
    raise exception 'quote_manual_taslak_olustur: currency 3 buyuk harf olmali' using errcode = '22023';
  else
    v_para := v_ham #>> '{}';
  end if;

  v_adet := jsonb_array_length(p_kalemler);
  if v_adet < 1 or v_adet > 50 then
    raise exception 'quote_manual_taslak_olustur: kalem sayisi 1..50 olmali' using errcode = '22023';
  end if;

  -- Başlık: numarasız taslak. quote_no, sent_at ve yayım alanlarına DOKUNULMAZ.
  insert into public.venthub_quotes (tenant_id, source, status, user_id, contact_name, contact_email, contact_phone, currency)
  values (v_kiraci, 'manual', 'draft', null, v_ad, v_eposta, v_tel, v_para)
  returning id into v_teklif;

  for k, s in select e.value, e.ordinality from jsonb_array_elements(p_kalemler) with ordinality as e(value, ordinality) loop
    if jsonb_typeof(k) <> 'object' then
      raise exception 'quote_manual_taslak_olustur: kalem nesne olmali' using errcode = '22023';
    end if;

    if jsonb_typeof(k -> 'product_id') is distinct from 'string' or (k ->> 'product_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'quote_manual_taslak_olustur: product_id uuid olmali' using errcode = '22023';
    end if;
    v_pid := (k ->> 'product_id')::uuid;

    if jsonb_typeof(k -> 'qty') is distinct from 'number' then
      raise exception 'quote_manual_taslak_olustur: qty sayi olmali' using errcode = '22023';
    end if;
    v_qty := (k ->> 'qty')::numeric;
    if v_qty <> trunc(v_qty) or v_qty < 1 or v_qty > 9999 then
      raise exception 'quote_manual_taslak_olustur: qty 1..9999 tamsayi olmali' using errcode = '22023';
    end if;

    v_fiyat := null;
    if jsonb_typeof(k -> 'unit_price') = 'number' then
      v_fiyat := (k ->> 'unit_price')::numeric;
      if v_fiyat < 0 or v_fiyat > 9999999999.99 or v_fiyat <> round(v_fiyat, 2) then
        raise exception 'quote_manual_taslak_olustur: unit_price 0..9999999999.99 (en cok iki ondalik) olmali' using errcode = '22023';
      end if;
    elsif k -> 'unit_price' is not null and jsonb_typeof(k -> 'unit_price') <> 'null' then
      raise exception 'quote_manual_taslak_olustur: unit_price sayi olmali' using errcode = '22023';
    end if;
    -- Toplam sınırı: yayımda total_amount = round(sum(qty * unit_price), 2) numeric(12,2)'ye yazılır; sığmayan taslak yayımlanamaz.
    if v_fiyat is not null then
      v_toplam := v_toplam + v_qty * v_fiyat;
      if v_toplam > 9999999999.99 then
        raise exception 'quote_manual_taslak_olustur: kalem toplami 9999999999.99 sinirini asiyor' using errcode = '22023';
      end if;
    end if;

    v_kdv := null;
    if jsonb_typeof(k -> 'tax_rate') = 'number' then
      v_kdv := (k ->> 'tax_rate')::numeric;
      if v_kdv < 0 or v_kdv > 100 or v_kdv <> round(v_kdv, 2) then
        raise exception 'quote_manual_taslak_olustur: tax_rate 0..100 olmali' using errcode = '22023';
      end if;
    elsif k -> 'tax_rate' is not null and jsonb_typeof(k -> 'tax_rate') <> 'null' then
      raise exception 'quote_manual_taslak_olustur: tax_rate sayi olmali' using errcode = '22023';
    end if;

    v_isk := null;
    if jsonb_typeof(k -> 'discount_rate') = 'number' then
      v_isk := (k ->> 'discount_rate')::numeric;
      if v_isk < 0 or v_isk > 100 or v_isk <> round(v_isk, 2) then
        raise exception 'quote_manual_taslak_olustur: discount_rate 0..100 olmali' using errcode = '22023';
      end if;
      -- Yayım iskontolu kalemi şimdilik reddeder (quote_yayim_sunucu): yayımlanamayacak taslak açılmasın. Yalnız 0 kabul.
      if v_isk > 0 then
        raise exception 'quote_manual_taslak_olustur: discount_rate simdilik yalniz 0 (iskontolu kalem yayimlanamaz)' using errcode = '22023';
      end if;
    elsif k -> 'discount_rate' is not null and jsonb_typeof(k -> 'discount_rate') <> 'null' then
      raise exception 'quote_manual_taslak_olustur: discount_rate sayi olmali' using errcode = '22023';
    end if;

    v_not := null;
    if jsonb_typeof(k -> 'note') = 'string' then
      if (k ->> 'note') <> '' and (k ->> 'note') !~ '[^[:space:]]' then
        raise exception 'quote_manual_taslak_olustur: note yalniz bosluk olamaz' using errcode = '22023';
      end if;
      v_not := nullif(btrim(k ->> 'note'), '');
      if char_length(v_not) > 500 then
        raise exception 'quote_manual_taslak_olustur: note en cok 500 karakter' using errcode = '22023';
      end if;
    elsif k -> 'note' is not null and jsonb_typeof(k -> 'note') <> 'null' then
      raise exception 'quote_manual_taslak_olustur: note metin olmali' using errcode = '22023';
    end if;

    -- Ürün AYNI kiracıda, var, silinmemiş ve arşivde olmayan olmalı (draft KABUL); başka kiracının, olmayan, silinmiş ya da arşivli ürün AYNI hatayı alır (sızıntı yok). Ad canlı üründen gelir.
    select p.name into v_urun from public.products p where p.id = v_pid and p.tenant_id = v_kiraci and p.deleted_at is null and p.status <> 'archived';
    if not found then
      raise exception 'quote_manual_taslak_olustur: urun bulunamadi' using errcode = '22023';
    end if;

    -- line_total bilerek NULL (başlık yorumuna bak: şemada kalem tutarı yazan DB işlevi yok).
    insert into public.venthub_quote_items (quote_id, tenant_id, product_id, product_name, qty, note, unit_price, currency, discount_rate, tax_rate, line_no)
    values (v_teklif, v_kiraci, v_pid, v_urun, v_qty::int, v_not, v_fiyat, v_para, v_isk, v_kdv, s::int);
  end loop;

  insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
  values (v_aktor, 'venthub_quotes', v_teklif::text, 'quote_manual_create', null,
          jsonb_build_object('kalem_sayisi', v_adet, 'source', 'manual', 'para', v_para), 'elle teklif taslagi', v_kiraci);

  return v_teklif;
end
$f$;

comment on function public.quote_manual_taslak_olustur(jsonb, jsonb) is
  'STS-130: panelden elle teklif taslagi acar (source manual, status draft, numarasiz, user_id NULL). Kapi icerde: erp_yetki_alan_k(teklif, ekle), kiraci canli profilden. Baslik: contact_name, contact_email ve contact_phone zorunlu, currency (varsayilan TRY). Kalemler 1..50: product_id ayni kiracida var, silinmemis ve arsivde olmayan urun olmali, ad canli urunden, qty 1..9999, unit_price/tax_rate opsiyonel, discount_rate yalniz 0; kalem toplami numeric(12,2) sinirina sigmali; line_total NULL. Tek islem; hatada 22023, yetkisizde 42501. Denetim satiri kisisel veri icermez. Talep bildirimi (ileti) manual kaynakta tetiklenmez. UYARI: sales rolu ekle kapisindan gecer ve fiyat yazar; sales okuma yolu PR-C oncesi cozulmeli.';

revoke all on function public.quote_manual_taslak_olustur(jsonb, jsonb) from public, anon, service_role;
grant execute on function public.quote_manual_taslak_olustur(jsonb, jsonb) to authenticated;

commit;
