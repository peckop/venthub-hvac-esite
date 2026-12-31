-- STS-130 PR-C ön koşulu (B7): satış rolünün KENDİ tekliflerini okuma yolu + elle taslağı açanın sorumlu yazılması.
--
-- ⚠ MIGRATION İÇERİR: birleşince supabase-migrate.yml canlıya OTOMATİK uygular (kural 13); yalnız Recep onayıyla birleştirilir.
--
-- NİÇİN
-- venthub_quotes ve venthub_quote_items için tek SELECT politikası "kendi kaydı (user_id) ya da yönetici" (canlı pg_policies, 31 Aralık 2026).
-- Panelden elle teklif açan satış (sales) rolü erp_yetki_alan_k('teklif','ekle') kapısından geçer ama açtığı taslağı (user_id NULL) OKUYAMAZ.
-- Prototip kararı (panel yol haritası 4 Kasım: "satışçı yalnız kendi tekliflerini görür"; "hepsini görür" ayrı bir MAĞAZA AYARIdır, varsayılan kapalı):
-- satışçı yalnız KENDİ teklifini görür. "Kendi" = teklifte SORUMLU olduğu teklif (venthub_quote_assignments, STS-154); elle taslağı açan sorumlu yazılır.
--
-- NE YAPAR (yalnız bunlar; mevcut iki SELECT politikasına, tablo yetkilerine, öteki işlevlere dokunulmaz)
--  1) quote_manual_taslak_olustur: taslağı açan kişiyi SORUMLU yazar (venthub_quote_assignments, atayan = kendisi) ve denetim satırına 'sorumlu_yazildi' ekler.
--     Gövdenin geri kalanı #4158'dekiyle BİREBİR aynıdır (create or replace; imza ve yetkiler aynı).
--  2) quotes_select_sorumlu ve quote_items_select_sorumlu: aynı kiracıda erp_yetki_alan_k('teklif','gor') olan oturum, YALNIZ sorumlusu kendisi olan
--     teklifin satırlarını (ve kalemlerini) okur. Politikalar PERMISSIVE'tir: mevcut kollara EKLENİR, hiçbirini daraltmaz; yazma yolları değişmez.
--     anon hiçbir şey almaz. Kapı fail-closed: oturum yok, kiracı yok, 'satis' paketi yok, rol çözülemedi → false.
--  3) quote_sorumlu_ata: atama artık OKUMA hakkı verdiği için (STS-154'ün "atama satırı erişim açmaz" varsayımı bu migration ile GEÇERSİZ olur) yönetici olmayan aktör
--     yalnız sorumlusu KENDİSİ olan teklifi devredebilir ya da bırakabilir; sahipsiz ya da başkasının teklifini üstlenemez (42501). Yönetici (profil admin/super_admin) kısıtsızdır.
--     Davranış değişikliği: satış rolü sahipsiz bir teklife sorumlu atayamaz (panel bugün yalnız admin/super_admin'e açık; kullanıcıya görünür bir değişiklik yok).
--  Mağaza ayarı ("hepsini görür") bu PR'da YOK: ayrı iş; ayar yokken varsayılan zaten "yalnız kendi".
--
-- GÖRÜNÜRLÜK (bilinçli): teklif tablolarında maliyet kolonu YOK. Politika SATIR düzeyidir; kolon yetkisi daraltılmaz (authenticated tablo düzeyinde SELECT taşır):
-- sorumlusu olduğu teklifte accept_ip, accept_evidence_ref, cancel_reason ve kalemde serbest not da okunabilir (PostgREST select=...); panel bu kolonları seçmez.
-- accept_ip hesapsız müşterinin link kodu kabulünde de dolar (yönetici/sahip yoluyla zaten okunur); satışçıya kolon düzeyinde kapatma ayrı karttır (tablo SELECT'i kalkıp kolon listesi verilmeli; select('*') çağrıları önce değişmeli).
--
-- BİLİNEN: R4 (quote-machine-ssot) tenant şartını sarmasız `tenant_id = public.jwt_tenant_id()` olarak arar; politikalar bu biçimi taşır (mevcut politikalarla aynı).
--
-- GERİ ALMA: scripts/db/geri-alma/20261231100000_teklif_okuma_sorumlu.geri-al.sql (iki politikayı düşürür, iki işlevi önceki tanımlarına döndürür; veriye dokunmaz).
--   SIRA: önce bu betik, ardından (gerekirse) STS-154 geri almasının tablo düşürmesi; politikalar tabloya bağlıdır, sıra ters olursa düşürme bağımlılık hatasıyla geri sarılır.
--
-- DOĞRULAMA (merge sonrası, salt okuma):
--   select policyname from pg_policies where tablename in ('venthub_quotes','venthub_quote_items') and policyname like '%_sorumlu';  → 2 satır
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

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

-- ───────── Okuma politikaları: yalnız SORUMLUSU kendisi olan teklif ─────────
drop policy if exists quotes_select_sorumlu on public.venthub_quotes;
create policy quotes_select_sorumlu on public.venthub_quotes
  for select to authenticated
  using (
    tenant_id = public.jwt_tenant_id()
    and tenant_id = (select public.erp_kiracim())
    and (select public.erp_yetki_alan_k('teklif', 'gor'))
    and exists (
      select 1 from public.venthub_quote_assignments a
       where a.quote_id = venthub_quotes.id
         and a.tenant_id = venthub_quotes.tenant_id
         and a.user_id = (select auth.uid())
    )
  );

drop policy if exists quote_items_select_sorumlu on public.venthub_quote_items;
create policy quote_items_select_sorumlu on public.venthub_quote_items
  for select to authenticated
  using (
    tenant_id = public.jwt_tenant_id()
    and tenant_id = (select public.erp_kiracim())
    and (select public.erp_yetki_alan_k('teklif', 'gor'))
    and exists (
      select 1 from public.venthub_quote_assignments a
       where a.quote_id = venthub_quote_items.quote_id
         and a.tenant_id = venthub_quote_items.tenant_id
         and a.user_id = (select auth.uid())
    )
  );


-- ───────── Sorumlu atama işlevi: yönetici olmayan yalnız KENDİ teklifini devreder (B1: atama okuma hakkı verir) ─────────
create or replace function public.quote_sorumlu_ata(p_quote uuid, p_user uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $f$
declare
  v_kiraci uuid := public.erp_kiracim();
  v_aktor  uuid := (select auth.uid());
  v_teklif uuid;
  v_eski   uuid;
begin
  -- Kapı ERP yetki sistemindedir: ALAN düzeyi: 'teklif' alanında 'degistir' (sales ve admin geçer; satis modülünde yalnız iade/lojistik alanı olan firma rolü, warehouse, viewer, moderator, müşteri ve paketsiz kiracı geçmez).
  -- Kiracı JWT'den değil canlı profilden (erp_kiracim); çözülemezse ya da erp_yetki_alan_k NULL/false ise KAPALI.
  if v_aktor is null or v_kiraci is null or not coalesce(public.erp_yetki_alan_k('teklif', 'degistir'), false) then
    raise exception 'yetkisiz' using errcode = '42501';
  end if;
  if p_quote is null then
    raise exception 'quote_sorumlu_ata: teklif zorunlu' using errcode = '22023';
  end if;

  -- Teklif bu kiracıda mı; satırı yalnız kilitler (güncellemez: updated_at hareket etmez).
  select q.id into v_teklif
    from public.venthub_quotes q
   where q.id = p_quote and q.tenant_id = v_kiraci
     for no key update;
  if not found then
    raise exception 'teklif bulunamadi' using errcode = 'P0002';
  end if;

  if p_user is not null and not exists (
    select 1
      from public.user_profiles up
     where up.id = p_user
       and up.tenant_id = v_kiraci
       and up.role in ('super_admin', 'admin', 'moderator', 'warehouse', 'sales', 'viewer')
  ) then
    raise exception 'hedef kullanici bu kiracinin personeli degil' using errcode = 'P0422';
  end if;

  select a.user_id into v_eski
    from public.venthub_quote_assignments a
   where a.quote_id = p_quote and a.tenant_id = v_kiraci;

  -- STS-130: atama artık OKUMA hakkı verir (quotes_select_sorumlu). Yönetici olmayan aktör yalnız SORUMLUSU KENDİSİ olan teklifi devredebilir/bırakabilir;
  -- sahipsiz ya da başkasının teklifini üstlenemez (aksi hâlde satışçı atama işleviyle başkasının teklifini kendine alıp okurdu). Yönetici (profil: admin, super_admin; canlı profil) kısıtsızdır.
  if v_eski is distinct from v_aktor and not exists (
    select 1 from public.user_profiles up
     where up.id = v_aktor and up.tenant_id = v_kiraci and up.role in ('admin', 'super_admin')
  ) then
    raise exception 'yetkisiz: teklif sorumlusu yalniz yonetici ya da mevcut sorumlu tarafindan degistirilir' using errcode = '42501';
  end if;

  -- Değişiklik yok: yazma ve denetim satırı yok (idempotent).
  if v_eski is not distinct from p_user then
    return jsonb_build_object('quote_id', p_quote, 'user_id', p_user, 'degisti', false);
  end if;

  if p_user is null then
    delete from public.venthub_quote_assignments a where a.quote_id = p_quote and a.tenant_id = v_kiraci;
  else
    insert into public.venthub_quote_assignments (quote_id, tenant_id, user_id, atayan, atandi_at)
    values (p_quote, v_kiraci, p_user, v_aktor, now())
    on conflict (quote_id) do update
      set user_id = excluded.user_id, atayan = excluded.atayan, atandi_at = excluded.atandi_at
      where public.venthub_quote_assignments.tenant_id = v_kiraci;
  end if;

  insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
  values (v_aktor, 'venthub_quote_assignments', p_quote::text,
          case when p_user is null then 'quote_unassign' else 'quote_assign' end,
          jsonb_build_object('user_id', v_eski), jsonb_build_object('user_id', p_user),
          'teklif sorumlusu', v_kiraci);

  return jsonb_build_object('quote_id', p_quote, 'user_id', p_user, 'degisti', true);
end
$f$;

comment on function public.quote_sorumlu_ata(uuid, uuid) is
  'STS-154: teklifin sorumlusunu atar (p_user dolu) ya da kaldirir (NULL). Kapi icerde: erp_yetki_alan_k(teklif, degistir), kiraci canli profilden, kiracida teklif P0002, hedef personel degilse P0422. venthub_quotes updated_at degismez. Denetim satiri ayni islemde.';

revoke all on function public.quote_sorumlu_ata(uuid, uuid) from public, anon, service_role;
grant execute on function public.quote_sorumlu_ata(uuid, uuid) to authenticated;


commit;
