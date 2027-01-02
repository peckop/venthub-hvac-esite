import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import type { Dil } from '@/lib/dil'
import { YAYINDA, listeOku, secim, slugKolonu, tekilOku, tumSatirlariOku } from './sorgu'
import {
  AILE_AGIR_KOLONLARI,
  AILE_AGIR_SATIR_KOLONLARI,
  AILE_KOLONLARI,
  AILE_SAYIM_KOLONLARI,
  AILE_TUR_KOLONLARI,
  type KatalogAile,
  type KatalogAileAgir,
  type KatalogAileAgirSatiri,
  type KatalogAileTam,
  type KatalogKategoriSayimi,
  type KatalogSayimSerisi,
} from './tipler'

/**
 * Sayım okumasının sayfa boyutu. PostgREST tek istekte en çok 1000 satır döndürür ve fazlasını SESSİZCE keser (hata vermez); 500, o
 * sınırın (ve daha düşük bir `db-max-rows` ayarının) altında kalır, yani "sayfa doluysa devam" kuralı kesilmiş sayfayı tam sanmaz.
 */
const SAYIM_SAYFA_BOYUTU = 500

/**
 * Adres parçasından (slug, dile göre) seriyi (vitrin birimi, `katalog_aile`) bulur. Kategori, marka ve üst aile
 * ilişkileri kimlik olarak gelir; çağıran ilgili servisle çözer. Boş slug sorgu atmaz.
 *
 * TEK SERİ okumasıdır: ağır jsonb kolonlar (`olcu_cizimi`, `seri_kaydi`) BURADA gelir (seri sayfası ister); liste okumaları (`AILE_LISTE_KOLONLARI`) taşımaz (ALT-460).
 */
export async function aileGetir(supabase: SupabaseClient<Database>, slug: string, dil: Dil): Promise<KatalogAileTam | null> {
  if (slug === '') return null
  return tekilOku(
    'katalog_aile',
    supabase.from('katalog_aile').select(secim(AILE_KOLONLARI)).eq(slugKolonu(dil), slug).eq('durum', YAYINDA).maybeSingle(),
  )
}

/**
 * Serinin AĞIR alanları KİMLİKLE (ALT-460): `olcu_cizimi` ve `seri_kaydi`. Model sayfası (ölçü çizimi, seri kaydı bölümleri) ve karşılaştır sayfası (ölçü özeti) yalnız
 * kendi serisinin ağır alanını ister; liste okumaları (`markaSerileri` vb.) taşımadığı için bu TEK satır okuması ayrıdır. Satır yayında değilse ya da yoksa `null`
 * (çağıran ağır alansız çizer: ölçü ve seri kaydı bölümleri boş kalır). Boş kimlik sorgu atmaz. Hata `KatalogOkumaHatasi`.
 */
export async function aileAgirGetir(supabase: SupabaseClient<Database>, aileId: string): Promise<KatalogAileAgir | null> {
  if (aileId === '') return null
  return tekilOku(
    'katalog_aile',
    supabase.from('katalog_aile').select(secim(AILE_AGIR_KOLONLARI)).eq('id', aileId).eq('durum', YAYINDA).maybeSingle(),
  )
}

/**
 * Bir kategorinin yayındaki serileri (URN-189 D1): `katalog_aile.kategori_id`, yani serinin BİRİNCİL yerleşimi. İkinci
 * yerleşimler (kategori bağlantıları) burada yoktur. `sira`, sonra `kod` (kiracıda tekil) ile dizilir. Süzgeç yalnız serinin
 * durumuna bakar; kategorinin kendisinin yayında olduğunu çağıran `kategoriGetir` ile bilir. Bağlı seri yoksa boş liste; boş
 * kimlik sorgu atmaz.
 */
export async function kategoriSerileri(supabase: SupabaseClient<Database>, kategoriId: string): Promise<KatalogAile[]> {
  if (kategoriId === '') return []
  const seriler = await listeOku(
    'katalog_aile',
    supabase.from('katalog_aile').select(secim(AILE_TUR_KOLONLARI)).eq('kategori_id', kategoriId).eq('durum', YAYINDA).order('sira').order('kod'),
  )
  return turSirasiylaDiz(seriler)
}

/**
 * Yayındaki TÜM seriler, `tur_sira` dahil (`AILE_TUR_KOLONLARI`), `sira, kod, id` sırasıyla ve sayfalı (ALT-426: derleme anlık görüntüsü). Bu sıra `kategoriSerileri` ve
 * `ustAileSerileri` sorgularının sırasının ÜST kümesidir: süzülmüş alt dizi, ilgili sorgunun sırasını veritabanının kendi harf sıralamasıyla aynen korur.
 * Hata `KatalogOkumaHatasi` (yarım liste dönmez).
 */
export async function tumAileler(supabase: SupabaseClient<Database>, kiraciId?: string): Promise<Array<KatalogAile & { tur_sira: number }>> {
  // `kiraciId` yalnız panel çağıranlarında verilir (URN-397, kural 12); vitrin çağrıları kiracısız kalır.
  // İki ayrı `listeOku(... supabase.from(...))` çağrısı: guvenlik.test.ts her from() zincirinin doğrudan listeOku içinde olmasını ister.
  return tumSatirlariOku((bas, son) =>
    kiraciId === undefined
      ? listeOku('katalog_aile', supabase.from('katalog_aile').select(secim(AILE_TUR_KOLONLARI)).eq('durum', YAYINDA).order('sira').order('kod').order('id').range(bas, son))
      : listeOku('katalog_aile', supabase.from('katalog_aile').select(secim(AILE_TUR_KOLONLARI)).eq('durum', YAYINDA).eq('tenant_id', kiraciId).order('sira').order('kod').order('id').range(bas, son)),
  )
}

/**
 * Yayındaki TÜM serilerin AĞIR alanları, `id` sırasıyla ve sayfalı (ALT-460: derleme anlık görüntüsü). `tumAileler` liste kolonlarını getirir; ağır iki jsonb
 * (`olcu_cizimi`, `seri_kaydi`) bu AYRI okumadan gelir ve süreç başına BİR KEZ okunur (`derleme-okuma.ts`), yani derleme listeyi her sayfa için ağır kolonlarla taşımaz.
 * Hata `KatalogOkumaHatasi` (yarım liste dönmez).
 */
export async function tumAileAgirlari(supabase: SupabaseClient<Database>): Promise<KatalogAileAgirSatiri[]> {
  return tumSatirlariOku((bas, son) =>
    listeOku('katalog_aile', supabase.from('katalog_aile').select(secim(AILE_AGIR_SATIR_KOLONLARI)).eq('durum', YAYINDA).order('id').range(bas, son)),
  )
}

/**
 * Tür (kategori) sayfasındaki seri sırası (KTL-225, URN-337): `tur_sira, sira, kod`, ama `tur_sira` 0 olan (sıra verilmemiş) seri sıra verilmişlerin
 * SONUNA gelir (düz `ORDER BY tur_sira` 0'ı başa düşürürdü). Girdi veritabanından `sira, kod` sırasıyla gelir; dizme kararlıdır (eşit `tur_sira`
 * anahtarlarında `sira, kod` korunur), yani kolon tümüyle 0 iken çıktı bugünkü `sira, kod` sırasıdır. Eksik değer (null/undefined) 0 sayılır.
 */
export function turSirasiylaDiz<T extends { tur_sira?: number | null }>(seriler: readonly T[]): T[] {
  return [...seriler].sort((a, b) => {
    const x = turAnahtari(a.tur_sira)
    const y = turAnahtari(b.tur_sira)
    return x === y ? 0 : x < y ? -1 : 1
  })
}

/** Sıra anahtarı: 1, 2, 3… olduğu gibi; 0, boş ya da eksik değer sonsuz (sıra verilmemiş: verilmişlerin sonunda). */
function turAnahtari(tur: number | null | undefined): number {
  return tur === null || tur === undefined || tur === 0 ? Number.POSITIVE_INFINITY : tur
}

/**
 * Kategori başına YAYINDAKİ model sayısı (URN-213, mega menü sayıları). Sayı, serinin BİRİNCİL yerleşimine (`katalog_aile.kategori_id`)
 * yazılır: bir seri tek kategoridedir, bu yüzden bir kategori ağacı toplanırken (kök = kendi serileri + alt kategorileri) aynı seri iki
 * kez sayılamaz; ikinci yerleşimler (kategori bağlantıları) sayıma girmez.
 *
 * TEK SORGU, GÖMÜLÜ KİMLİK: `katalog_aile` satırlarında `katalog_model(id)`; sayıyı dizi uzunluğu verir. Gömülü `katalog_model(count)`
 * kullanılamaz: canlıda (16 Aralık, anon anahtar) PostgREST'in gömülü sayım sorgusu 401 ve 42501 "permission denied for table katalog_model"
 * verdi. Sayımın kendisi yasak DEĞİLDİR: anon rol düz SQL'de `count(*)` yapabilir; hata yalnız PostgREST'in gömülü `ilişki(count)` biçiminde
 * çıkar (anon'un katalog_model'de yalnız kolon düzeyi SELECT izni var, M2 §11). Bu yüzden sayım `katalog_model(id)` ile, dizi uzunluğuyla
 * yapılır. Modelleri satır satır çekmek 1306 satırı bulur ve tek istekte 1000'de keser; seriler 105'tir, gömülü kimlik listesi ise ebeveyn
 * satır sayısını (seri) sınırlar, model sayısını değil. Hem seri hem model YAYINDA olmalıdır: ebeveyn süzgeci seriyi, `katalog_model.durum`
 * gömülü süzgeci modeli eler (ebeveyn satırı korunur, modeli kalmayan seri boş dizi olarak gelir). Sayfalama `SAYIM_SAYFA_BOYUTU` aralıklarıdır
 * ve TAM sırayladır: `sira`, `kod`, `id` (`id` benzersiz son anahtardır: sıra eşitliği iki sayfa arasında satır atlatmaz ya da tekrarlatmaz);
 * aynı seri iki sayfada görünürse (okuma sırasında ekleme) bir kez sayılır.
 *
 * Sonuç: modeli olan kategoriler, `kategori_id` sırasıyla (kararlı çıktı: önbellek girdisi bayt bayt aynı kalır). Veri yoksa boş liste;
 * hata `KatalogOkumaHatasi` (yarım sayım dönmez: bir sayfa düşerse bütün okuma düşer).
 *
 * SERİ KAPAĞI (menü tür fotoğrafının yedeği, prototipteki `tur()` düşüşü: kategori görseli, yoksa serinin görseli): AYNI sorguda `kapak_gorsel_yol`
 * da gelir (yeni sorgu yok; anon'un `katalog_aile.kapak_gorsel_yol` kolonunda SELECT izni var, 16 Aralık ölçüm). Kategorinin kapağı, serileri arasında
 * kategori sayfasındaki seri sırasıyla (`kategoriSerileri` ile aynı: `tur_sira` > 0 önce, 0 sonda; eşitlikte `sira`, `kod`, `id`) ilk DOLU olandır; seri yayında ve yayında modeli
 * olmalıdır (modeli kalmayan seri sayıma girmez, kapağıyla da temsil etmez). Boş ya da yalnız boşluktan oluşan kapak boştur. Model görseline
 * inilmez (ek okuma ister).
 *
 * SERİLER (URN-244, menünün "Kategoriler" seri kademesi): AYNI sorgudan her kategorinin kendi yayındaki ve modeli olan serileri de gelir (kimlik, kod, iki dilin ad ve
 * kısa adı, iki dilin slug'ı, ham kapak, model sayısı), tür sayfasındaki sırayla (`turSirasiylaDiz`). Yeni sorgu ve yeni kolon izni yok: hepsi `AILE_LISTE_KOLONLARI`
 * içindeki kolonlardır, bir istisna: `seri_kaydi->kisaAd` JSON yolu (yalnız kısa ad, ağır kayıt değil; seri sayfasıyla aynı ad çözücüsü için). Marka adı (ayrı tablo) menü okumasına ALINMAZ. Dil seçimi ve adres kurucudadır (`lib/katalog/menu`).
 *
 * TAZELEME: kapak seçimi serinin `sira`, `tur_sira` (KTL-225, URN-337: tür sayfasındaki sıra; 0 = sıra verilmemiş, sonda) ve `kod` değerine bağlıdır;
 * `esleme.ts` `MENU_AILE_ALANLARI` bu alanları da içerir (ALT-327, #3061), yani yalnız sırası değişen seri de `liste(menu)`yu tazeler.
 */
export async function kategoriModelSayilari(supabase: SupabaseClient<Database>): Promise<KatalogKategoriSayimi[]> {
  const sayilar = new Map<string, number>()
  const seriler = new Map<string, Array<{ tur_sira: number; seri: KatalogSayimSerisi }>>()
  const kapaklar = new Map<string, { yol: string; tur: number }>()
  const gorulen = new Set<string>()
  for (let bas = 0; ; bas += SAYIM_SAYFA_BOYUTU) {
    const sayfa = await listeOku(
      'katalog_aile',
      supabase
        .from('katalog_aile')
        .select(secim(AILE_SAYIM_KOLONLARI))
        .eq('durum', YAYINDA)
        .eq('katalog_model.durum', YAYINDA)
        .order('sira')
        .order('kod')
        .order('id')
        .range(bas, bas + SAYIM_SAYFA_BOYUTU - 1),
    )
    for (const aile of sayfa) {
      if (gorulen.has(aile.id)) continue
      gorulen.add(aile.id)
      const model = aile.katalog_model.length
      if (model === 0) continue
      sayilar.set(aile.kategori_id, (sayilar.get(aile.kategori_id) ?? 0) + model)
      seriler.set(aile.kategori_id, [
        ...(seriler.get(aile.kategori_id) ?? []),
        {
          tur_sira: aile.tur_sira,
          seri: {
            id: aile.id,
            kod: aile.kod,
            ad_tr: aile.ad_tr,
            ad_en: aile.ad_en,
            kisa_ad_tr: aile.kisa_ad_tr,
            kisa_ad_en: aile.kisa_ad_en,
            kisa_ad_kayit: aile.kisa_ad_kayit,
            slug_tr: aile.slug_tr,
            slug_en: aile.slug_en,
            kapak_gorsel_yol: aile.kapak_gorsel_yol,
            model_sayisi: model,
          },
        },
      ])
      // Sayfalar tek bir tam sıradadır (sira, kod, id); kategoride dolu kapak, tür sayfasındaki seri sırasıyla (`turSirasiylaDiz`: tur_sira > 0 önce, 0 sonda,
      // eşitlikte bu okuma sırası) ilk olandır: yalnız KESİN daha önde olan aday öncekinin yerini alır.
      if (aile.kapak_gorsel_yol !== null && aile.kapak_gorsel_yol.trim() !== '') {
        const tur = turAnahtari(aile.tur_sira)
        const onceki = kapaklar.get(aile.kategori_id)
        if (onceki === undefined || tur < onceki.tur) kapaklar.set(aile.kategori_id, { yol: aile.kapak_gorsel_yol, tur })
      }
    }
    if (sayfa.length < SAYIM_SAYFA_BOYUTU) break
  }
  return [...sayilar]
    .map(([kategori_id, model_sayisi]) => ({
      kategori_id,
      model_sayisi,
      kapak_gorsel_yol: kapaklar.get(kategori_id)?.yol ?? null,
      // Tür sayfasındaki seri sırası (`turSirasiylaDiz`): okuma sırası `sira, kod, id`dir, dizme kararlıdır. Sıralama anahtarı çıktıya sızmaz.
      seriler: turSirasiylaDiz(seriler.get(kategori_id) ?? []).map((x) => x.seri),
    }))
    .sort((a, b) => (a.kategori_id < b.kategori_id ? -1 : a.kategori_id > b.kategori_id ? 1 : 0))
}
