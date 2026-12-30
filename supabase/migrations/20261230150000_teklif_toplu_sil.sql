-- STS-166: Teklifler listesinde toplu "Sil" için veritabanı işlevi. Ekran bağlantısı (sunucu eylemi, onay penceresi) AYRI dilimdir; bu migration yalnız işlev ekler.
-- KAYNAK/CETVEL: docs/standards/migration-safety-standard.md, rls-yetki-karari-standard.md, db-grant-hygiene-standard.md, denetim-izi-standard.md.
--   Kalıp: 20261229124600_teklif_sorumlu.sql (quote_sorumlu_ata: aktör kapısı, kiracı canlı profilden, denetim satırı, grant/revoke).
-- PROTOTİP KURALI (Design, teklifler-mantik.js + belge.js): toplu Sil, onay penceresinde "N kayıt silinir. Bu işlem geri alınmaz."; B.sil(ids) YALNIZ numarasız ve bağsız (taslak) belgeyi siler,
--   kalanlar için ekran "N silindi" + "silinemez" der (kısmi sonuç: hata değil). Satır menüsünde numaralı belgede Sil yoktur (İptal var). Durum makinesinde taslak teklif eylemi 'sil' yetkisi 'sil'dir.
-- İŞLEV public.quote_toplu_sil(p_ids uuid[]) → jsonb: SECURITY DEFINER, search_path boş, yalnız authenticated; kapı İÇİNDE:
--   Yetki: erp_yetki_alan_k('teklif', 'sil') (ALAN düzeyi; prototipteki 'sil' eylemiyle birebir). GERÇEK KURAL: teklif alanında 'sil' yetkisi olan her profil geçer.
--   Sistem rollerinde bugün 'sil' yalnız admin ve super_admin'dedir (sales, warehouse, viewer, moderator ve müşteri geçmez). Firma rolü atanmışsa kural ONUNDUR: teklif alanında s işaretli firma rolü,
--   profil rolü ne olursa olsun (viewer dahil) geçer; s işaretsiz firma rolü, profil rolü admin olsa bile geçmez (firma rolü sistem rolünü ezer). Sınavda ölçülür.
--   (sales atamaya yetkilidir ama silemez: quote_sorumlu_ata 'degistir', burası 'sil'; silme geri alınamaz, bu yüzden daha dardır.)
--   Kiracı erp_kiracim() ile CANLI profilden; kiracı parametresi YOK; ham user_metadata hiçbir yerde okunmaz. Oturumsuz / yetkisiz / paketsiz kiracı 42501 (tüm çağrı hata, hiçbir şey silinmez).
--   Girdi: dizi NULL ya da temizlikten sonra boşsa 22023; ham eleman sayısı 100'ü aşarsa 54000 (en çok 100 kimlik). Temizlik: NULL elemanlar atılır, yinelenen kimlik teke iner.
-- KAYNAK BEYAZ LİSTESİ (OPS kararı, yol 1): müşteri talebi silinmez, yalnız panelden ELLE açılan taslak silinir. venthub_quotes.source'a 'manual' değeri eklenir
--   (venthub_quotes_source_check: pdp, cart, project + manual; kısıt düşürülüp NOT VALID kurulur, ayrı blokta doğrulanır; veri kümesi genişler, mevcut satırlar uyar). 'manual' değerini
--   YAZABİLEN yol: YALNIZ yönetici (quotes_insert politikasının admin kolu; aşağıda 1b). Müşteri kolu (user_id = auth.uid(), requested) source'u pdp, cart, project ile sınırlanır: authenticated'a INSERT(source)
--   grant'i vardır ve eski politika source'a bakmıyordu, yani müşteri 'manual' yazıp kendi talebini silinebilir yapabilirdi (güvenlik incelemesi, orta bulgu). service_role (misafir RPC'si) RLS dışıdır ve
--   source'u Edge katmanında (quote-request-guest GECERLI_KAYNAKLAR) süzülür; RPC kendisi service_role'e 'manual' yazdırabilir (güvenilen çağıran, bilinçli sınır). 'manual' yazan PANEL yolu bu migration'da
--   YOK (ayrı iş, STS-130): o gelene kadar hiçbir teklif silinemez (bilinçli: sıkı hâl). Kısıt zaten NULL ve bilinmeyen değeri engeller (kolon NOT NULL).
--   SİLİNEBİLİR = aynı kiracıda VE source = 'manual' (beyaz liste) VE durum 'draft' VE quote_no boş (numarasız) VE bağsız. Silinemeyenler hata DEĞİL, sonuçta {id, sebep} ile döner (sebep kümesi kapalıdır):
--     bulunamadi        : kimlik bu kiracıda yok. Başka kiracının teklifi ile hiç var olmayan kimlik AYNI sebebi alır (kiracı sızıntısı yok).
--     musteri_talebi    : source 'manual' değil (pdp, cart, project: site/müşteri kaynaklı; işleme alınıp requested→draft'a dönen talep dahil). Kaynak, durumdan ve e-posta defterinden bağımsız korur.
--     durum_uygun_degil : source 'manual' ve durum 'draft' değil (quoted/accepted/... zaten numaralıdır; elle açılmış requested da buraya düşer).
--     numarali          : quote_no dolu (yayımlanmış belge; iptal edilir, silinmez).
--     bagli             : başka kayda bağlı (aşağıda tanım).
--   Sebep önceliği (bir teklif tek sebep alır): bulunamadi (kiracıda yok), musteri_talebi, durum_uygun_degil, numarali, bagli.
--   E-posta defteri (quote_email_events) SIKI: herhangi bir olay satırı bağ sayılır (müşteri ya da ekip ayrımı yapılmaz). 'manual' kayıtta ileti gitmemesi webhook/tetik kaynak süzgecinin işidir (STS-130), bu migration'da değil.
-- "BAĞLI" TANIMI (şemada ölçüldü, taban 2026-12-27 + sonrası): teklifin kendi satırındaki dış bağlar ve teklife başka kayıttan gelen bağlar.
--   Teklif satırından dışa: amended_from (başka belgenin revizyonu), root_quote_id (kendisinden başka bir kökü gösteriyorsa), superseded_by, converted_order_id (siparişe dönmüş).
--   İçe (bu teklife başka kayıt bağlıysa): başka bir teklifin amended_from / root_quote_id / superseded_by'si bu teklifi gösteriyor (kendisi hariç);
--     teklif_kabul_kaniti (FK RESTRICT: kabul kanıtı olan teklif zaten silinemez), teklif_kabul_belirteci (müşteriye kabul bağlantısı gitmiş),
--     quote_email_events (müşteriye e-posta gitmiş; alıcı adresi tutar, silinmesi kanıtı yok eder);
--     ek savunma: request_email_sent_at ya da published_email_sent_at dolu (ileti damgası; defter satırı düşmüş olsa bile gönderim izi).
--   BAĞ SAYILMAYANLAR (bilinçli): venthub_quote_items (teklifin kalemi; CASCADE ile gider), venthub_quote_assignments (sorumlu satırı; CASCADE ile gider), sales_project_id ve source_project_id
--     (proje, teklifin bağlamıdır; teklif silinince proje kalır ve dışa dönük hiçbir şey boşta kalmaz; prototipte de belge zincirinden (bag) sayılmaz).
-- Yarış: aday satırlar FOR UPDATE ile id sırasında (kilit sırası sabit: ölümcül kilitlenme yok) kilitlenir; kilit beklerken numara verilen / durumu değişen teklif güncel hâliyle yeniden okunur,
--   yani yayımlanan teklif silinmez. FOR UPDATE, çocuk tablolara eşzamanlı FK eklemeyi (revizyon, kabul kanıtı) silme bitene kadar bekletir.
--   FOR NO KEY UPDATE KULLANILMADI (quote_sorumlu_ata kullanır, o satıra yazmaz): FK denetimi ana satıra KEY SHARE alır, bu FOR NO KEY UPDATE ile çakışmaz; işlev bağ kontrolünü o eşzamanlı
--   çocuk işlem commit olmadan yapar, sonra DELETE (FOR UPDATE düzeyi) kilit bekler ve commit sonrası FK ihlaliyle tüm çağrı düşerdi. FOR UPDATE çocuk eklemeyi önce bekletir, commit sonrası bağ görülür ('bagli').
--   Sınavda iki bağlantıyla ölçülür.
-- Denetim: her SİLİNEN teklif için aynı işlemde admin_audit_log satırı: tenant_id AÇIK, table_name 'venthub_quotes', row_pk teklif id, action 'quote_delete', before YALNIZ {status, source, user_id_dolu (boolean: kayıt bir hesaba bağlı mıydı)},
--   after NULL, comment sabit metin, cagiran_kaynak NULL. Müşteri adı, e-posta, telefon, tutar denetim satırına YAZILMAZ (KVKK). Silinemeyenler için satır yazılmaz (değişiklik yok).
-- Dönüş: {"silinen": n, "silinemeyen": m, "silinen_idler": [uuid...], "silinemeyenler": [{"id": uuid, "sebep": text}...]}; silinen_idler id sırasında, silinemeyenler önce bulunan (id sırası) sonra bulunamayan (id sırası) kimlikler.
-- BİLİNÇLİ SINIRLAR (kapsam dışı, ayrı kayıt/dilim):
--   (1) Ekran bağlantısı yok: sunucu eylemi, onay penceresi ("Silinsin mi? N kayıt silinir. Bu işlem geri alınmaz.") ve silinemeyen için ileti ayrı dilimdir.
--   (2) Teklif silinince quote_sorumlu_ata'nın yazdığı atama satırı CASCADE ile gider; o satır için ayrı denetim satırı yazılmaz (silinen teklifin 'quote_delete' satırı kapsar; atama geçmişi
--       admin_audit_log'da 'quote_assign' satırlarıyla kalır).
--   (3) Bu işlev 'draft' dışında hiçbir durumu silmez: iptal ve iptal edilmiş taslağın (cancelled) silinmesi bu kapsamda DEĞİL.
-- GERİ ALMA: birleşmeden ÖNCE PR'ı kapat. Birleştikten sonra yeni migration: drop function public.quote_toplu_sil(uuid[]) ve source kısıtını eski kümeye (pdp, cart, project) ve quotes_insert politikasını eski hâline (müşteri kolunda source süzgeci yok) döndürmek (source = 'manual' satır VARSA önce ele alınır; hazır betik durur). İşlevi düşürmek silinmiş teklifleri GERİ GETİRMEZ (silme geri alınamaz);
--   hazır betik: scripts/db/geri-alma/20261230150000_teklif_toplu_sil.geri-al.sql.
-- TİP/TABAN: yeni işlev tipe girer (pnpm supabase:gen, ALTYAPI); şema tabanı yenilenir (INV-TABAN-TAZE-1). Tip dosyası (src/types/database.types.ts) üretilmiş artefakttır: bu dalda ELLE eklenmedi, ALTYAPI birleşme sonrası yeniler.
-- ⚠ MIGRATION İÇERİR (kural 13): master'a birleşince prod'a OTOMATİK uygulanır; yalnız Recep onayıyla birleşir. security-reviewer okuması zorunlu.
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- ─── 1) source kümesine 'manual' ─────────────────────────────────────────────
-- Kısıt düşürülüp aynı işlemde yeniden kurulur (kısa pencere yok: işlem tektir). NOT VALID + ayrı VALIDATE ifadesi (INV-MIGRATION-3). DÜRÜST NOT: her ikisi AYNI işlemde olduğundan ACCESS EXCLUSIVE kilit
-- (DROP/ADD) işlem sonuna kadar tutulur, yani VALIDATE'in taraması kilit süresini KISALTMAZ. Kabul gerekçesi: venthub_quotes küçük bir tablodur (teklif başlıkları) ve doğrulama tek geçişlik taramadır;
-- üst sınır yukarıdaki lock_timeout = 5s (kilit alınamazsa işlem düşer, bekleyen yazma yığılmaz) ve statement_timeout = 60s'dir. Ayrı migration'a bölünmedi (karar).
alter table public.venthub_quotes drop constraint if exists venthub_quotes_source_check;
alter table public.venthub_quotes
  add constraint venthub_quotes_source_check
  check (source = any (array['pdp'::text, 'cart'::text, 'project'::text, 'manual'::text])) not valid;
alter table public.venthub_quotes validate constraint venthub_quotes_source_check;

-- ─── 1b) quotes_insert: müşteri kolu source'u pdp, cart, project ile sınırlar ────
-- Müşteri 'manual' yazamasın (source = elle açılan taslak = silinebilir ayrımının tek taşıyıcısı). Yönetici kolu AYNEN (is_admin_user + draft); kiracı kapısı aynen.
-- create_quote_with_items INVOKER olduğundan müşteri çağrısı da bu politikadan geçer (manual → RLS reddi 42501).
drop policy if exists quotes_insert on public.venthub_quotes;
create policy quotes_insert on public.venthub_quotes
  for insert to authenticated
  with check (
    tenant_id = public.jwt_tenant_id()
    and (
      ((select public.is_admin_user()) and status = 'draft')
      or (
        user_id = (select auth.uid())
        and status = 'requested'
        and source = any (array['pdp'::text, 'cart'::text, 'project'::text])
      )
    )
  );

-- ─── 2) quote_toplu_sil ──────────────────────────────────────────────────────

create or replace function public.quote_toplu_sil(p_ids uuid[])
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $f$
declare
  v_kiraci       uuid := public.erp_kiracim();
  v_aktor        uuid := (select auth.uid());
  v_ids          uuid[];
  v_silinen      uuid[] := '{}';
  v_reddedilen   jsonb := '[]'::jsonb;
  v_bulunan      uuid[] := '{}';
  v_sebep        text;
  r              record;
  v_id           uuid;
begin
  -- Kapı ERP yetki sistemindedir: ALAN düzeyi: 'teklif' alanında 'sil' (alan yetkisi 'sil' olan rol: sistem rollerinde admin ve super_admin; firma rolü atanmışsa teklif alanında s işaretli olan). Kiracı canlı profilden; çözülemezse KAPALI.
  if v_aktor is null or v_kiraci is null or not coalesce(public.erp_yetki_alan_k('teklif', 'sil'), false) then
    raise exception 'yetkisiz' using errcode = '42501';
  end if;
  if p_ids is null then
    raise exception 'quote_toplu_sil: kimlik listesi zorunlu' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_ids), 0) > 100 then
    raise exception 'quote_toplu_sil: en cok 100 kimlik' using errcode = '54000';
  end if;

  -- Temizlik: NULL elemanlar atılır, yinelenenler teke iner, sıra sabittir (kilit sırası ve çıktı sırası).
  select coalesce(array_agg(x.id order by x.id), '{}')
    into v_ids
    from (select distinct e as id from unnest(p_ids) as e where e is not null) x;
  if cardinality(v_ids) = 0 then
    raise exception 'quote_toplu_sil: kimlik listesi bos' using errcode = '22023';
  end if;

  -- Adaylar yalnız bu kiracıdan, id sırasında kilitlenir. Kilit beklenirken değişen satır güncel hâliyle gelir (READ COMMITTED + FOR UPDATE).
  for r in
    select q.id, q.source, q.status, q.quote_no, q.user_id, q.request_email_sent_at, q.published_email_sent_at, q.amended_from, q.root_quote_id, q.superseded_by, q.converted_order_id
      from public.venthub_quotes q
     where q.id = any (v_ids) and q.tenant_id = v_kiraci
     order by q.id
       for update
  loop
    v_bulunan := v_bulunan || r.id;
    v_sebep := null;

    if r.source is distinct from 'manual' then
      v_sebep := 'musteri_talebi';
    elsif r.status is distinct from 'draft' then
      v_sebep := 'durum_uygun_degil';
    elsif r.quote_no is not null then
      v_sebep := 'numarali';
    elsif r.amended_from is not null
       or (r.root_quote_id is not null and r.root_quote_id <> r.id)
       or r.superseded_by is not null
       or r.converted_order_id is not null
       or r.request_email_sent_at is not null
       or r.published_email_sent_at is not null
       or exists (select 1 from public.venthub_quotes o
                   where o.id <> r.id and (o.amended_from = r.id or o.root_quote_id = r.id or o.superseded_by = r.id))
       or exists (select 1 from public.teklif_kabul_kaniti k where k.quote_id = r.id)
       or exists (select 1 from public.teklif_kabul_belirteci b where b.quote_id = r.id)
       or exists (select 1 from public.quote_email_events ev where ev.quote_id = r.id)
    then
      v_sebep := 'bagli';
    end if;

    if v_sebep is not null then
      v_reddedilen := v_reddedilen || jsonb_build_array(jsonb_build_object('id', r.id, 'sebep', v_sebep));
      continue;
    end if;

    -- Kalemler ve sorumlu satırı CASCADE ile gider; tenant_id koşulu savunma derinliğidir.
    delete from public.venthub_quotes where id = r.id and tenant_id = v_kiraci;
    v_silinen := v_silinen || r.id;

    insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
    values (v_aktor, 'venthub_quotes', r.id::text, 'quote_delete',
            jsonb_build_object('status', r.status, 'source', r.source, 'user_id_dolu', r.user_id is not null), null, 'teklif toplu silme', v_kiraci);
  end loop;

  -- Bu kiracıda bulunamayanlar: yok ya da başka kiracının; ikisi AYNI sebep (sızıntı yok).
  foreach v_id in array v_ids loop
    if not (v_id = any (v_bulunan)) then
      v_reddedilen := v_reddedilen || jsonb_build_array(jsonb_build_object('id', v_id, 'sebep', 'bulunamadi'));
    end if;
  end loop;

  return jsonb_build_object(
    'silinen', cardinality(v_silinen),
    'silinemeyen', jsonb_array_length(v_reddedilen),
    'silinen_idler', to_jsonb(v_silinen),
    'silinemeyenler', v_reddedilen
  );
end
$f$;

comment on function public.quote_toplu_sil(uuid[]) is
  'STS-166: teklifleri toplu siler. Kapi icerde: erp_yetki_alan_k(teklif, sil) (alan yetkisi sil olan rol; firma rolu sistem rolunu ezer), kiraci canli profilden. Yalniz source=manual (elle acilan) + draft + numarasiz + bagsiz teklif silinir; digerleri {id, sebep} ile doner. Sebep onceligi: bulunamadi, musteri_talebi (source manual degil), durum_uygun_degil, numarali, bagli (kayit baglari, kabul kaniti/belirteci, herhangi e-posta defteri satiri, ileti damgalari). En cok 100 kimlik (ham sayi). Silinen basina denetim satiri ayni islemde (before: status, source, user_id_dolu); kisisel veri yazilmaz.';

revoke all on function public.quote_toplu_sil(uuid[]) from public, anon, service_role;
grant execute on function public.quote_toplu_sil(uuid[]) to authenticated;

commit;
