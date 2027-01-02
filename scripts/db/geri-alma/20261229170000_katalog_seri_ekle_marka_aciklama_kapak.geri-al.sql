-- GERİ ALMA: 20261229170000_katalog_seri_ekle_marka_aciklama_kapak.sql
-- Yeni 11 parametreli katalog_seri_ekle düşer, 7 parametreli imza 20261229120500 gövdesiyle geri gelir; marka sahiplik tetiği düşer.
-- Panelde bu migration'dan sonra açılmış marka satırları KALIR (silinmez); yalnız yetenek kapanır.
set lock_timeout = '5s';
begin;

drop function if exists public.katalog_seri_ekle(uuid, uuid, uuid, text, text, uuid, text, text, text, text, text);

create or replace function public.katalog_seri_ekle(
  p_tenant_id uuid,
  p_marka_id uuid,
  p_kategori_id uuid,
  p_ad_tr text,
  p_ad_en text default null,
  p_ust_aile_id uuid default null,
  p_seri_kodu text default null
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
  v_mevcut record;
  v_id uuid;
  v_upd timestamptz;
begin
  -- 1) Yetki ve kiracı kapısı HER ŞEYDEN ÖNCE (fail-closed).
  perform public.katalog_yetki_coz(p_tenant_id, 'panel');

  if p_marka_id is null or p_kategori_id is null then
    raise exception 'katalog_seri_ekle: marka ve tür (kategori) zorunlu' using errcode = '22004';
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
  if public.katalog_arama_norm(v_ad) = '' then
    raise exception 'katalog_seri_ekle: seri adı harf ya da rakam içermeli' using errcode = '22023';
  end if;
  -- Aynı ad karşılaştırması: büyük/küçük harf ve Türkçe harf farkı yok sayılır, noktalama ve rakam ayırıcı KORUNUR (katalog_arama_norm bunları atar, burada kullanılmaz).
  v_nrm := lower(translate(v_ad, 'İıŞşĞğÜüÖöÇçÂâÎîÛû', 'iissgguuooccaaiiuu'));
  -- kod ve slug_tr: tabloda ^[a-z0-9]+(-[a-z0-9]+)*$ kısıtı var. Aksanlı harfler ayrıştırılıp işaret atılır (Café → cafe; istemci slugUret ile aynı sonuç), geri kalan [^a-z0-9] → '-'.
  -- Adda harf/rakam olduğu yukarıda doğrulandı; yine de üretim boş kalırsa (yalnız ASCII dışı harf) 22023.
  v_kod := trim(both '-' from regexp_replace(regexp_replace(normalize(v_nrm, nfkd), '[\u0300-\u036f]', '', 'g'), '[^a-z0-9]+', '-', 'g'));
  if v_kod = '' then
    raise exception 'katalog_seri_ekle: seri adından adres üretilemedi (ASCII harf/rakam yok)' using errcode = '22023';
  end if;
  if v_ad_en is not null then
    v_slug_en := trim(both '-' from regexp_replace(regexp_replace(normalize(lower(translate(v_ad_en, 'İıŞşĞğÜüÖöÇçÂâÎîÛû', 'iissgguuooccaaiiuu')), nfkd), '[\u0300-\u036f]', '', 'g'), '[^a-z0-9]+', '-', 'g'));
    if v_slug_en = '' then v_slug_en := null; end if;
  end if;

  -- 2) Kiracı kilidi (katalog_dogrulama_tetik ile AYNI anahtar; aynı işlemde yeniden alınabilir: yeni kilit sırası yok).
  perform pg_advisory_xact_lock(hashtextextended('katalog:' || p_tenant_id::text, 0));

  -- 3) Bağlar aynı kiracıda mı (açık hata; bileşik FK ikinci savunma).
  if not exists (select 1 from public.katalog_marka k where k.tenant_id = p_tenant_id and k.id = p_marka_id) then
    raise exception 'katalog_seri_ekle: marka yok' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.katalog_kategori c where c.tenant_id = p_tenant_id and c.id = p_kategori_id) then
    raise exception 'katalog_seri_ekle: tür (kategori) yok' using errcode = 'P0002';
  end if;
  if p_ust_aile_id is not null
     and not exists (select 1 from public.katalog_ust_aile u where u.tenant_id = p_tenant_id and u.marka_id = p_marka_id and u.id = p_ust_aile_id) then
    raise exception 'katalog_seri_ekle: üst aile yok (bu markaya ait değil)' using errcode = 'P0002';
  end if;

  -- 4) Aynı adlı seri (aynı marka, normalleşmiş ad) İKİNCİ KEZ açılmaz: mevcut satır döner, yazım yapılmaz.
  select a.id, a.kod, a.ad_tr, a.kategori_id, a.durum, a.updated_at into v_mevcut
    from public.katalog_aile a
   where a.tenant_id = p_tenant_id and a.marka_id = p_marka_id
     and lower(translate(btrim(regexp_replace(a.ad_tr, '\s+', ' ', 'g')), 'İıŞşĞğÜüÖöÇçÂâÎîÛû', 'iissgguuooccaaiiuu')) = v_nrm
   order by a.created_at, a.id
   limit 1;
  if found then
    if v_mevcut.durum = 'arsiv' then
      raise exception 'katalog_seri_ekle: aynı adlı seri arşivde (kod %); arşivden çıkarılmadan yeniden açılmaz', v_mevcut.kod using errcode = '23505';
    end if;
    return jsonb_build_object('id', v_mevcut.id, 'kod', v_mevcut.kod, 'ad_tr', v_mevcut.ad_tr, 'kategori_id', v_mevcut.kategori_id,
                              'durum', v_mevcut.durum, 'updated_at', v_mevcut.updated_at::text, 'islem', 'var');
  end if;

  -- 5) Başka bir seri bu kod ya da adresi taşıyorsa açık hata (ad farklı, kod aynı: ör. başka markada aynı ad). kod ve slug_tr ayrı ayrı tekildir; ikisi de aranır.
  if exists (select 1 from public.katalog_aile a where a.tenant_id = p_tenant_id and (a.kod = v_kod or a.slug_tr = v_kod)) then
    raise exception 'katalog_seri_ekle: bu ad başka bir serinin kodu/adresiyle çakışıyor: %', v_kod using errcode = '23505';
  end if;
  if v_slug_en is not null and exists (select 1 from public.katalog_aile a where a.tenant_id = p_tenant_id and a.slug_en = v_slug_en) then
    raise exception 'katalog_seri_ekle: İngilizce adres başka bir seride var: %', v_slug_en using errcode = '23505';
  end if;

  -- 6) Yazım: etiket katalog_dogrulama_tetik'in kapısıdır (etiketsiz yazım 42501); denetim tetiği satırı admin_audit_log'a işler.
  perform set_config('katalog.cagiran', 'panel', true);
  insert into public.katalog_aile (tenant_id, marka_id, kategori_id, ust_aile_id, kod, seri_kodu, ad_tr, ad_en, slug_tr, slug_en, sira, durum, kaynak)
  values (p_tenant_id, p_marka_id, p_kategori_id, p_ust_aile_id, v_kod, v_seri_kodu, v_ad, v_ad_en, v_kod, v_slug_en, 0, 'taslak', 'panel')
  returning id, updated_at into v_id, v_upd;
  perform set_config('katalog.cagiran', '', true);

  return jsonb_build_object('id', v_id, 'kod', v_kod, 'ad_tr', v_ad, 'kategori_id', p_kategori_id, 'durum', 'taslak', 'updated_at', v_upd::text, 'islem', 'ekle');
end
$$;

revoke all on function public.katalog_seri_ekle(uuid, uuid, uuid, text, text, uuid, text) from public, anon, service_role;
grant execute on function public.katalog_seri_ekle(uuid, uuid, uuid, text, text, uuid, text) to authenticated;

drop trigger if exists katalog_marka_panel_sahiplik_tg on public.katalog_marka;
drop function if exists public.katalog_marka_panel_sahiplik();

commit;
