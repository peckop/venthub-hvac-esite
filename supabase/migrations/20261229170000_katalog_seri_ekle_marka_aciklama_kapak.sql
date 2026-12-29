-- URN-409 eki (KTL-387 devamı): "Yeni seri" formunda olup katalog_seri_ekle sözleşmesinde olmayanlar.
--
-- Prototip: stok/templates/_kart/urun-mantik.js (yeni seri: seriAd, tur=dal, marka (+ yeni marka adı), seriAc, kapak).
-- Ölçüm (29 Aralık 2026, canlıya yalnız SELECT):
--   · dal → kategori: prototipteki 25 dal anahtarı canlı katalog_kategori.kod ile birebir eşleşir (25/25): migration GEREKMEZ, Ürün p_kategori_id'yi kod ile okur.
--   · seri açıklaması / kapak: katalog_aile.aciklama_tr/en ve kapak_gorsel_yol sütunları VAR (canlıda 53/105 ve 104/105 dolu); katalog_aile Y kümesi yalnız sira,durum olduğundan panel yazamaz, katalog_seri_ekle de almıyor.
--   · yeni marka: katalog_marka Y kümesi yalnız yetkili_distributor,sira,durum; panel marka AÇAMIYOR. katalog_aile.marka_id NOT NULL.
--
-- NE YAPAR
--   1) katalog_seri_ekle genişler (eski 7 parametreli imza düşer, yeni imza aynı adlı parametrelerle geriye uyumlu: eklenen parametrelerin hepsi default null):
--        p_aciklama_tr, p_aciklama_en (en çok 4000 karakter), p_kapak_gorsel_yol (tabloda zaten medya.venthub.com.tr kısıtı var; burada önceden doğrulanıp açık hata verilir),
--        p_marka_ad: p_marka_id null iken markayı AYNI işlemde açar (seriyle atomik; yarım kalan marka olmaz). Aynı adlı marka (normalleşmiş ad) varsa onu kullanır.
--      p_marka_id ile p_marka_ad birlikte verilemez (22023); ikisi de boşsa marka zorunlu hatası (marka_id NOT NULL kalır; "markasız seri" ürün kararıdır).
--      Dönüşe marka_id ve marka_islem (secili | var | ekle) eklenir.
--   2) katalog_marka_panel_sahiplik: kaynak='panel' markayı paket yazıcısı (katalog_betigi, unopim_paketi) GÜNCELLEYEMEZ (42501, katalog_aile ve katalog_model karşılığı).
--
-- GÜVENLİK
--   · SECURITY DEFINER + set search_path = ''; ilk ifade katalog_yetki_coz(p_tenant_id, 'panel') (oturumlu yönetici + app_metadata.tenant_id); kiracı advisory kilidi katalog_dogrulama_tetik ile aynı anahtar.
--   · Her yazım katalog.cagiran='panel' etiketiyle; denetim tetiği satırları admin_audit_log'a işler (marka INSERT ve aile INSERT ayrı kayıt).
--   · ACL: public/anon/service_role kapalı; authenticated açık (eski imzanın aynısı). Tetik fonksiyonu kimseye açık değil.
--
-- BİLİNEN SINIR (güvenlik incelemesi, bulgu 1): katalog_isle marka için panel-sahipliği atlama kolu taşımıyor; paket panel markasıyla AYNI kodu gönderirse kuru koşu ok görünür, gerçek yazımda tetik 42501 atar ve marka partisi düşer
--   (panelden ad/kod düzeltilemez). Aile için de aynı (20261229120500). Ayrı kart: katalog_isle marka/aile atlama kolu + sahiplik devri.
-- GERİ ALMA: scripts/db/geri-alma/20261229170000_katalog_seri_ekle_marka_aciklama_kapak.geri-al.sql (yeni imza düşer, 7 parametreli imza 20261229120500'deki gövdeyle geri gelir; tetik düşer).
--   Panelde bu migration'dan sonra açılmış marka satırları kalır (silinmez); geri alma yalnız yeteneği kapatır.
-- TİP DOSYASI: src/types/database.types.ts katalog_seri_ekle imzası (yeni argümanlar) merge sonrası güncellenir (migration-safety-standard tip/taban maddesi).

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

drop function if exists public.katalog_seri_ekle(uuid, uuid, uuid, text, text, uuid, text);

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
  if p_marka_id is null and v_marka_ad is null then
    raise exception 'katalog_seri_ekle: marka zorunlu (mevcut marka ya da yeni marka adı)' using errcode = '22004';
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
  else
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
   where a.tenant_id = p_tenant_id and a.marka_id = v_marka_id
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

comment on function public.katalog_seri_ekle(uuid, uuid, uuid, text, text, uuid, text, text, text, text, text) is
  'URN-409: panel/içe aktarma yeni seri (katalog_aile) açar; marka seçilir ya da p_marka_ad ile AYNI işlemde açılır (aynı adlı marka yeniden açılmaz); açıklama (tr/en) ve kapak görseli (medya.venthub.com.tr) alır. Kapalı alan listesi; durum sabit taslak, kaynak sabit panel; aynı marka+ad ikinci kez açılmaz (islem=var). İşlem günlüğü: denetim tetiği (admin_audit_log).';

-- ─── Panel kaynaklı markayı paket yazamaz (katalog_aile_panel_sahiplik karşılığı) ──────
create or replace function public.katalog_marka_panel_sahiplik()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.kaynak = 'panel' and coalesce(nullif(current_setting('katalog.cagiran', true), ''), '') in ('katalog_betigi', 'unopim_paketi') then
    raise exception 'katalog: panel kaynaklı markayı paket yazamaz (kod %)', old.kod using errcode = '42501';
  end if;
  return new;
end
$$;

revoke all on function public.katalog_marka_panel_sahiplik() from public, anon, authenticated, service_role;

drop trigger if exists katalog_marka_panel_sahiplik_tg on public.katalog_marka;
create trigger katalog_marka_panel_sahiplik_tg before update on public.katalog_marka
  for each row execute function public.katalog_marka_panel_sahiplik();

commit;
