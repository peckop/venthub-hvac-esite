-- ALT-357 (karar 412) — satış kipi değişince yeni sitenin vitrini kendiliğinden tazelenir: site_settings.satis_kipi için katalog tazeleme KUYRUĞU tetikleri.
--
-- NİÇİN: yeni site satış kipini (`public.satis_kipi_oku()`) kalıcı önbellekte tutar (apps/site/lib/kip/satis-kipi.ts, etiket `satis-kipi`).
-- Bugün `site_settings` değişince tazeleme ucuna yol YOK: tabloda yalnız eski sitenin kanalı kurulu (on_site_settings_satis_kipi_ins/upd/del
-- → handle_supabase_webhook, eski siteye sabit adres). Kipi açıp kapatan operatör vitrinde 24 saat bayat kipi görürdü
-- (rendering-cache-standard.md: "statik sayfada görünen her tablonun DB tetiği + webhook handler dalı").
--
-- NE: üç tetik (katalog_tazeleme_kuyrugu migration'ının AYNI kuyruğu ve AYNI fonksiyonu; 20261216110000):
--   · INSERT  → katalog_tazeleme_kuyrugu_ekle_tg      : yalnız key = 'satis_kipi'
--   · UPDATE  → katalog_tazeleme_kuyrugu_guncelle_tg  : yalnız satis_kipi satırı VE (key ya da value) GERÇEKTEN değişince; `updated_at`,
--               `description`, `updated_by` oynaması kuyruğa girmez (BEFORE UPDATE damga tetiği her UPDATE'te updated_at'i oynatır)
--   · DELETE  → katalog_tazeleme_kuyrugu_ayar_sil_tg  : satır silinirse `satis_kipi_oku()` kapalıya döner (kayıt yok = acik:false): vitrin tazelenmeli
--     (katalog_silme_engeli bu tabloda geçerli DEĞİLDİR; eşlik kapısının DELETE kuralı yalnız `katalog_tazeleme_kuyrugu_sil_tg` adını okur)
-- Eski sitenin tetikleri (on_site_settings_satis_kipi_*) OLDUĞU GİBİ kalır: eski site henüz emekli değil.
--
-- FONKSİYON: katalog_tazeleme_kuyrukla() `tenant_id`yi satırdan okur; `site_settings` kiracısızdır (kolon yok) ve NOT NULL kuyruk kolonu
-- INSERT'ü düşürürdü (tetik EXCEPTION'sız FAIL-CLOSED: ayar YAZIMI da düşer). Çözüm: yalnız `site_settings` için vitrinin tek kiracısı
-- (apps/site/lib/tazeleme/kiraci.ts VITRIN_KIRACI_ID = tenant_schema_setup'taki varsayılan kiracı) kullanılır; başka tablo için davranış AYNIDIR
-- (satırda tenant_id yoksa yine düşer). Gövdenin geri kalanı 20261216110000 ile BİREBİR aynıdır.
--
-- KAPSAM: tetik koşulu `key = 'satis_kipi'`; başka ayar anahtarı (ör. general) kuyruğa girmez. Eşleme tarafı (esleme.ts site_settings dalı, anahtar
-- süzgeci) zaten vardır; bu migration yalnız eksik DB halkasını ekler.
--
-- ⛔ Kural 13: migration'lı PR yalnız Recep onayıyla birleşir (master'a girince prod'a otomatik uygulanır).
-- ⛔ Tip takibi: tablo/fonksiyon imzası değişmedi (yalnız gövde): src/types/database.types.ts DEĞİŞMEZ.
-- GERİ ALMA: scripts/db/geri-alma/20261222150000_katalog_tazeleme_satis_kipi_tetigi.geri-al.sql
begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- ============================================================================================
-- 1 · TETİK FONKSİYONU — yalnız `tenant_id` kaynağı genişler (gövde 20261216110000 ile aynı)
-- ============================================================================================
create or replace function public.katalog_tazeleme_kuyrukla()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $f$
declare
  v_eski jsonb;
  v_yeni jsonb;
  v_ref  jsonb;
begin
  if tg_op = 'INSERT' then
    v_eski := null;
    v_yeni := to_jsonb(new);
  elsif tg_op = 'DELETE' then
    v_eski := to_jsonb(old);
    v_yeni := null;
  else
    v_eski := to_jsonb(old);
    v_yeni := to_jsonb(new);
  end if;
  v_ref := coalesce(v_yeni, v_eski);

  insert into public.katalog_tazeleme_kuyrugu as k (tenant_id, tablo, kayit_id, eski_kayit, yeni_kayit)
  values (
    -- ALT-357: `site_settings` kiracısızdır; yalnız o tablo için vitrinin tek kiracısı. Başka tabloda tenant_id yoksa NULL → NOT NULL ihlali (fail-closed, eskisi gibi).
    coalesce(
      (v_ref ->> 'tenant_id')::uuid,
      case when tg_table_name = 'site_settings' then 'd3b07384-d113-495f-a558-8c38634e0000'::uuid end
    ),
    tg_table_name::text, (v_ref ->> 'id')::uuid, v_eski, v_yeni)
  on conflict (tenant_id, tablo, kayit_id) do update
    set surum                 = k.surum + 1,
        durum                 = 'bekliyor',
        deneme                = 0,
        son_zaman             = clock_timestamp(),
        sonraki_deneme_zamani = null,
        son_hata              = null,
        -- Bekleyen satırda ilk zaman kalır (10 dk azami kapısı birikmeyi sınırlar). Gönderilmiş ya da hatalı satıra gelen yazım YENİ olaydır:
        -- eski zamanı taşırsa 24 saat zehir tavanı tek bir geçici hatada onu düşürür ve kuyruk geneli kapıyı erken açar (denetim O-1).
        ilk_zaman             = case when k.durum = 'bekliyor' then k.ilk_zaman else clock_timestamp() end,
        yeni_kayit            = excluded.yeni_kayit,
        -- ilk eski görüntü kalır. Tek istisna: gönderilmiş (uçuştaki ya da denenmiş) bir INSERT'ün DELETE'i; o görüntü işlenmiş olabilir,
        -- DELETE olayı onu eski olarak taşımalı (yoksa net sıfır sayılıp atlanır ve silinen satırın sayfası bayat kalırdı).
        eski_kayit            = case
                                  when excluded.yeni_kayit is null and k.eski_kayit is null and k.gonderim_zamani is not null
                                    then k.yeni_kayit
                                  else k.eski_kayit
                                end;
  return null;
end;
$f$;

revoke all on function public.katalog_tazeleme_kuyrukla() from public, anon, authenticated, service_role;

-- ============================================================================================
-- 2 · site_settings TETİKLERİ (yalnız satis_kipi anahtarı)
-- ============================================================================================
drop trigger if exists katalog_tazeleme_kuyrugu_ekle_tg on public.site_settings;
create trigger katalog_tazeleme_kuyrugu_ekle_tg
  after insert on public.site_settings
  for each row when (new.key = 'satis_kipi')
  execute function public.katalog_tazeleme_kuyrukla();

-- UPDATE: anahtar ya da değer GERÇEKTEN değişince (updated_at/description/updated_by tek başına kuyruğa girmez). Eski ya da yeni anahtar satis_kipi ise:
-- anahtarı yeniden adlandıran UPDATE de vitrini etkiler (satis_kipi_oku eski satırı artık bulamaz).
drop trigger if exists katalog_tazeleme_kuyrugu_guncelle_tg on public.site_settings;
create trigger katalog_tazeleme_kuyrugu_guncelle_tg
  after update on public.site_settings
  for each row
  when ((new.key = 'satis_kipi' or old.key = 'satis_kipi') and (old.key is distinct from new.key or old.value is distinct from new.value))
  execute function public.katalog_tazeleme_kuyrukla();

drop trigger if exists katalog_tazeleme_kuyrugu_ayar_sil_tg on public.site_settings;
create trigger katalog_tazeleme_kuyrugu_ayar_sil_tg
  after delete on public.site_settings
  for each row when (old.key = 'satis_kipi')
  execute function public.katalog_tazeleme_kuyrukla();

commit;
