-- KTL-161: rehber yazıları (icerik_yazi, icerik_yazi_aile) tek yazım yolu katalog_yukle'ye girer.
-- M2 (20261208120000) bu iki tabloyu "cetvelde sütun yok" diye RPC kapsamı dışında bırakmıştı; tanımlı yazma yolu yoktu.
-- 1) Kolonlar: kart cümlesi (meta açıklamasından ayrı metin), güncelleme tarihi, tarih gizleme.
--    tarih_gizli varsayılanı TRUE: yayındaki yazıların hepsinde tarih okura gösterilmez; unutulan alan tarihi basmasın.
-- 2) Yeni kolonlara okuma izni: M2 bölüm 11 bu tabloda kolon bazlı SELECT verir, sonradan eklenen kolon grant'siz okunamaz.
-- 3) katalog_tablo_kurali: iki tablonun paket (P) ve panel (Y) kolonları.
-- 4) katalog_satir_dogrula: yayındaki yazının adresi (slug) değiştirilemez.
-- govde biçimi: jsonb dizi (M1 kısıtı). Depodaki Markdown metni değiştirilmeden tek blok olarak taşınır: [{"t":"md","x":"…"}].
-- Fonksiyonlar yeniden yazılmaz: güncel gövde okunur, yalnız eksik parça eklenir (emsal 20261216120000). Tekrar koşulabilir.
-- Geri alma: scripts/db/geri-alma/20261217090000_icerik_yazi_yazma_yolu.geri-al.sql

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

alter table public.icerik_yazi
  add column if not exists kart_ozeti_tr text,
  add column if not exists kart_ozeti_en text,
  add column if not exists guncelleme_tarihi date,
  add column if not exists tarih_gizli boolean not null default true;

grant select (kart_ozeti_tr, kart_ozeti_en, guncelleme_tarihi, tarih_gizli) on public.icerik_yazi to anon, authenticated;

do $mig$
declare
  v_def text;
  v_capa text;
  v_ek text;
  v_say int;
begin
  if to_regprocedure('public.katalog_tablo_kurali(text)') is null then
    raise exception 'KTL-161: katalog_tablo_kurali yok (M2 uygulanmamış)';
  end if;

  v_def := pg_get_functiondef(to_regprocedure('public.katalog_tablo_kurali(text)'));
  if position($s$('icerik_yazi', 'kod',$s$ in v_def) = 0 then
    v_capa := $s$('vitrin_ayari', '', '',$s$;
    v_say := (length(v_def) - length(replace(v_def, v_capa, ''))) / length(v_capa);
    if v_say <> 1 then
      raise exception 'KTL-161: kural çapası % kez bulundu, 1 bekleniyordu; değişiklik yapılmadı', v_say;
    end if;
    v_ek := $s$('icerik_yazi', 'kod',
        'kod,tur,raf,slug_tr,slug_en,baslik_tr,baslik_en,ozet_tr,ozet_en,kart_ozeti_tr,kart_ozeti_en,govde,sss,vurgu,kaynaklar,yayin_tarihi,guncelleme_tarihi,tarih_gizli,okuma_dk,kaynak,durum',
        'durum', ''),
      ('icerik_yazi_aile', 'yazi_id,aile_id', 'yazi_id,aile_id,sira,kaynak,durum', 'durum', ''),
      $s$;
    execute replace(v_def, v_capa, v_ek || v_capa);
  end if;

  v_def := pg_get_functiondef(to_regprocedure('public.katalog_satir_dogrula(text, jsonb, jsonb)'));
  if position($s$when 'icerik_yazi' then array['slug_tr', 'slug_en']$s$ in v_def) = 0 then
    v_capa := $s$when 'katalog_marka' then array['slug']$s$;
    v_say := (length(v_def) - length(replace(v_def, v_capa, ''))) / length(v_capa);
    if v_say <> 1 then
      raise exception 'KTL-161: adres dondurma çapası % kez bulundu, 1 bekleniyordu; değişiklik yapılmadı', v_say;
    end if;
    execute replace(v_def, v_capa, $s$when 'icerik_yazi' then array['slug_tr', 'slug_en'] $s$ || v_capa);
  end if;
end
$mig$;

-- İç fonksiyonlar istemci rollerine kapalı kalır (M2 ile aynı).
revoke all on function public.katalog_tablo_kurali(text) from public, anon, authenticated, service_role;

-- bekçi: biri tutmazsa tüm migration geri döner
do $guard$
declare
  t text;
  k text;
  v_kural jsonb;
  v_eksik text[];
begin
  foreach t in array array['icerik_yazi', 'icerik_yazi_aile'] loop
    v_kural := public.katalog_tablo_kurali(t);
    if v_kural is null then
      raise exception 'KTL-161 guard: % için kural yok', t;
    end if;
    select array_agg(a.attname::text) into v_eksik
      from pg_attribute a
     where a.attrelid = format('public.%I', t)::regclass and a.attnum > 0 and not a.attisdropped
       and a.attname::text <> all (array['id', 'tenant_id', 'created_at', 'updated_at'])
       and not (v_kural -> 'p' ? a.attname::text or v_kural -> 'y' ? a.attname::text);
    if v_eksik is not null then
      raise exception 'KTL-161 guard: % tablosunda sınıflanmamış kolon: %', t, v_eksik;
    end if;
  end loop;
  foreach k in array array['kart_ozeti_tr', 'kart_ozeti_en', 'guncelleme_tarihi', 'tarih_gizli'] loop
    if not has_column_privilege('anon', 'public.icerik_yazi', k, 'select')
       or not has_column_privilege('authenticated', 'public.icerik_yazi', k, 'select') then
      raise exception 'KTL-161 guard: icerik_yazi.% istemci rollerince okunamıyor', k;
    end if;
  end loop;
  if position($s$when 'icerik_yazi' then array['slug_tr', 'slug_en']$s$ in pg_get_functiondef(to_regprocedure('public.katalog_satir_dogrula(text, jsonb, jsonb)'))) = 0 then
    raise exception 'KTL-161 guard: yazı adresi dondurulmadı';
  end if;
end
$guard$;

commit;
