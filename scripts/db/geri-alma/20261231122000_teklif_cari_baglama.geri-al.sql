-- STS-169 parça B geri alma: quote_manual_taslak_olustur 20261231100000 tanımına döner (cari yolu YOK, açanı sorumlu yazar); cari_yetkili_ile_olustur düşer; venthub_quotes'tan dört kolon (cari_id, yetkili_id, yer_id, teklif_turu) düşer.
-- ⚠ VERİ KAYBI: kolon düşürme, bu migration ile bağlanmış cari/yetkili/yer/tür BİLGİSİNİ siler (teklif satırları, kalemler, sorumlu satırları ve valid_until/sales_project_id KALIR). Gerekirse önce
--   select id, cari_id, yetkili_id, yer_id, teklif_turu from public.venthub_quotes where cari_id is not null;  ile yedeklenir. Önce bu kolonları OKUYAN ekran (parça A) geri alınır.
-- ⚠ Geri alma sonrası, cari yolundan açılmış taslaklar KİMLİKSİZ kalır: cari_id düşer, geriye yalnız sunucunun doldurduğu iletişim kopyası kalır. valid_until ve sales_project_id KORUNUR.
-- Önceki işlev gövdesi 20261231100000_teklif_okuma_sorumlu.sql'den ÇIKARILDI (elle yazılmadı); geri alma sınavı gövde eşitliğini ölçer.
-- Elle koşulur (CI uygulamaz). public._migration_ledger satırı silinmez: CI migration'ı kendiliğinden yeniden uygulamaz.
set lock_timeout = '5s';
set statement_timeout = '60s';
begin;

-- contact_email NOT NULL geri konacak: e-postasız (NULL) teklif varsa geri alma DURUR (tüm betik tek işlem, hiçbir şey değişmez). Önce yedek:
--   select id, quote_no, status, created_at from public.venthub_quotes where contact_email is null;
-- sonra o satırlara gerçek adres yazılır ya da (yalnız taslak/test ise) silinir; ardından betik yeniden koşulur. Adres UYDURULMAZ.
do $g$
declare
  v_n bigint;
begin
  select count(*) into v_n from public.venthub_quotes where contact_email is null;
  if v_n > 0 then
    raise exception 'geri alma durdu: % teklifte contact_email NULL; once yedekleyin ve duzeltin (betik basligi)', v_n using errcode = 'P0001';
  end if;
end
$g$;

drop function if exists public.cari_yetkili_ile_olustur(jsonb, jsonb);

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

  -- STS-130: taslağı açan kişi SORUMLU yazılır (okuma politikası "kendi" kuralını buradan okur). Atayan = kendisi; aynı işlem, kiracı canlı profilden.
  insert into public.venthub_quote_assignments (quote_id, tenant_id, user_id, atayan)
  values (v_teklif, v_kiraci, v_aktor, v_aktor);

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
          jsonb_build_object('kalem_sayisi', v_adet, 'source', 'manual', 'para', v_para, 'sorumlu_yazildi', true), 'elle teklif taslagi', v_kiraci);

  return v_teklif;
end
$f$;

comment on function public.quote_manual_taslak_olustur(jsonb, jsonb) is
  'STS-130: panelden elle teklif taslagi acar (source manual, status draft, numarasiz, user_id NULL) ve acani SORUMLU yazar (venthub_quote_assignments). Kapi icerde: erp_yetki_alan_k(teklif, ekle), kiraci canli profilden. Baslik: contact_name, contact_email ve contact_phone zorunlu, currency (varsayilan TRY). Kalemler 1..50: product_id ayni kiracida var, silinmemis ve arsivde olmayan urun olmali, ad canli urunden, qty 1..9999, unit_price/tax_rate opsiyonel, discount_rate yalniz 0; kalem toplami numeric(12,2) sinirina sigmali; line_total NULL. Tek islem; hatada 22023, yetkisizde 42501. Denetim satiri kisisel veri icermez. Talep bildirimi (ileti) manual kaynakta tetiklenmez.';

revoke all on function public.quote_manual_taslak_olustur(jsonb, jsonb) from public, anon, service_role;
grant execute on function public.quote_manual_taslak_olustur(jsonb, jsonb) to authenticated;

alter table public.venthub_quotes drop constraint if exists venthub_quotes_contact_email_ck;
alter table public.venthub_quotes alter column contact_email set not null;
alter table public.venthub_quotes drop constraint if exists venthub_quotes_yetkili_cari_ck;
alter table public.venthub_quotes drop constraint if exists venthub_quotes_teklif_turu_ck;
alter table public.venthub_quotes drop constraint if exists venthub_quotes_yer_fk;
alter table public.venthub_quotes drop constraint if exists venthub_quotes_yetkili_fk;
alter table public.venthub_quotes drop constraint if exists venthub_quotes_cari_fk;
alter table public.venthub_quotes
  drop column if exists teklif_turu,
  drop column if exists yer_id,
  drop column if exists yetkili_id,
  drop column if exists cari_id;

commit;
