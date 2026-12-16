import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import type { Dil } from '@/lib/dil'
import { YAYINDA, listeOku, secim, slugKolonu, tekilOku } from './sorgu'
import { AILE_KOLONLARI, AILE_SAYIM_KOLONLARI, type KatalogAile, type KatalogKategoriSayimi } from './tipler'

/**
 * Sayım okumasının sayfa boyutu. PostgREST tek istekte en çok 1000 satır döndürür ve fazlasını SESSİZCE keser (hata vermez); 500, o
 * sınırın (ve daha düşük bir `db-max-rows` ayarının) altında kalır, yani "sayfa doluysa devam" kuralı kesilmiş sayfayı tam sanmaz.
 */
const SAYIM_SAYFA_BOYUTU = 500

/**
 * Adres parçasından (slug, dile göre) seriyi (vitrin birimi, `katalog_aile`) bulur. Kategori, marka ve üst aile
 * ilişkileri kimlik olarak gelir; çağıran ilgili servisle çözer. Boş slug sorgu atmaz.
 */
export async function aileGetir(supabase: SupabaseClient<Database>, slug: string, dil: Dil): Promise<KatalogAile | null> {
  if (slug === '') return null
  return tekilOku(
    'katalog_aile',
    supabase.from('katalog_aile').select(secim(AILE_KOLONLARI)).eq(slugKolonu(dil), slug).eq('durum', YAYINDA).maybeSingle(),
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
  return listeOku(
    'katalog_aile',
    supabase.from('katalog_aile').select(secim(AILE_KOLONLARI)).eq('kategori_id', kategoriId).eq('durum', YAYINDA).order('sira').order('kod'),
  )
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
 * kategori sayfasındaki seri sırasıyla (`kategoriSerileri` ile aynı: `sira`, `kod`; eşitlikte `id`) ilk DOLU olandır; seri yayında ve yayında modeli
 * olmalıdır (modeli kalmayan seri sayıma girmez, kapağıyla da temsil etmez). Boş ya da yalnız boşluktan oluşan kapak boştur. Model görseline
 * inilmez (ek okuma ister).
 *
 * TAZELEME: kapak seçimi serinin `sira` ve `kod` değerine bağlıdır, ama `esleme.ts` `MENU_AILE_ALANLARI` bu iki alanı henüz içermez (ALT-313 P3 listesi
 * yalnız `kategori_id`, `kapak_gorsel_yol`, `durum` ve kiracıdır): yalnız bu alanlardan biri değişen `katalog_aile` güncellemesi `liste(menu)`yu çekmez, kapak
 * başka bir menü olayına ya da 24 saatlik emniyet süresine kadar eski sıraya göre kalır. Liste genişleyince bu not silinir.
 */
export async function kategoriModelSayilari(supabase: SupabaseClient<Database>): Promise<KatalogKategoriSayimi[]> {
  const sayilar = new Map<string, number>()
  const kapaklar = new Map<string, string>()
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
      // Sayfalar tek bir tam sıradadır (sira, kod, id): kategoride ilk görülen dolu kapak, o sırayla ilktir.
      if (!kapaklar.has(aile.kategori_id) && aile.kapak_gorsel_yol !== null && aile.kapak_gorsel_yol.trim() !== '') {
        kapaklar.set(aile.kategori_id, aile.kapak_gorsel_yol)
      }
    }
    if (sayfa.length < SAYIM_SAYFA_BOYUTU) break
  }
  return [...sayilar]
    .map(([kategori_id, model_sayisi]) => ({ kategori_id, model_sayisi, kapak_gorsel_yol: kapaklar.get(kategori_id) ?? null }))
    .sort((a, b) => (a.kategori_id < b.kategori_id ? -1 : a.kategori_id > b.kategori_id ? 1 : 0))
}
