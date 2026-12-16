import type { MegaMenuGrup, MegaMenuTur } from '@/components/ds/shell/MegaMenu'
import type { Dil } from '@/lib/dil'
import { dilAdi, urunlerAdresi } from '@/lib/katalog/sayfa/icerik'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogKategoriSayimi } from '@/lib/services/katalog/tipler'

/**
 * Ürünler mega menüsünün verisi (URN-213). SAF: kategori ağacı ve kategori başına model sayısı girer, kabuğun beklediği
 * `MegaMenuGrup[]` çıkar (tip `components/ds/shell/MegaMenu.tsx`ten gelir, burada kopyalanmaz). Görünen metin ÜRETİLMEZ: yalnız
 * veritabanındaki adlar (o dilin kolonu) ve sayılar taşınır; "n model" gibi cümleleri bileşen sözlükten kurar.
 *
 * SAYININ TANIMI (prototip `templates/_kart/katalog.js`, `tur()` ve `grup()`): tür sayısı o türdeki YAYINDAKİ modellerin toplamıdır
 * (seri satırı değil, model; `d.n` = serilerin model sayısı toplamı), grup sayısı görünen türlerin toplamıdır (`turler.reduce`).
 * Yeni sitede tür = alt kategori, grup = kök kategori ve sayı, serinin birincil yerleşimine (`katalog_aile.kategori_id`) yazılmış model
 * sayısıdır (`kategoriModelSayilari`): bir seri tek kategoridedir, ağaç yukarı toplanırken hiçbir seri iki kez girmez.
 *
 * KURALLAR
 *  - Sıra ağaçtaki sıradır (`kategoriAgaci`: kademe, sıra, kod).
 *  - Ad o dilin kolonudur (`dilAdi`); boşsa düğüm menüye GİRMEZ ve sayısı da toplamdan düşer (başka dilden ödünç yok).
 *  - Sayısı 0 olan tür ve grup girmez (prototip `grupKur`: n > 0): boş kart, boş sayfaya götürürdü.
 *  - Alt kategorisi olmayan (ya da yalnız kendi serileri olan) kök, kendi serilerinden TEK tür kurar (prototipteki `grup-tur` düzeyi:
 *    Jet Fanlar, Ex-Proof Fanlar...). Hem kendi serisi hem alt kategorisi olan kökte kendi serileri SON tür olur; böylece grup sayısı
 *    görünen türlerin toplamına eşit kalır ve menüden ulaşılamayan model olmaz.
 *  - Adres, `urunlerAdresi` ile yalnız rota tablosunda aynı dilde ve kategori olarak çözülüyorsa verilir (tabloda olmayan adres 404
 *    verirdi); çözülmüyorsa `href` alanı hiç yoktur.
 *  - Fotoğraf `gorsel_yol`dan gelir ve yalnız https adresiyse verilir; boşsa ya da başka bir şemadaysa `foto` alanı yoktur. Tür fotoğrafı
 *    için seriye ya da modele geri düşülmez (prototipte `tur()` düşerdi; yeni sitede yazılı kural "boşsa alan yok").
 *  - `ikon` ÜRETİLMEZ: DB `ikon` kolonu boştur ve simge dosyası adı kabukta grup kimliğinden eşlenir.
 *  - Kategori `kod`u gruba ve türe kimlik olur (dilden bağımsız; slug dile göre değişir).
 */

/** Adı o dilde dolu bir düğümün hesaplanmış hâli (adı boş düğüm hiç kurulmaz). */
interface HazirDugum {
  dugum: KategoriDugumu
  ad: string
  /** Düğümün KENDİ serilerindeki model sayısı. */
  kendi: number
  /** Kendi + (adı dolu) altlarının toplamı. */
  toplam: number
  cocuklar: HazirDugum[]
}

const slugDilde = (dugum: KategoriDugumu, dil: Dil): string | null => (dil === 'tr' ? dugum.slug_tr : dugum.slug_en)

function hazirla(dugum: KategoriDugumu, dil: Dil, sayilar: ReadonlyMap<string, number>): HazirDugum | null {
  const ad = dilAdi(dugum.ad_tr, dugum.ad_en, dil)
  if (ad === null) return null
  const cocuklar: HazirDugum[] = []
  for (const cocuk of dugum.cocuklar) {
    const hazir = hazirla(cocuk, dil, sayilar)
    if (hazir !== null) cocuklar.push(hazir)
  }
  const kendi = sayilar.get(dugum.id) ?? 0
  return { dugum, ad, kendi, toplam: cocuklar.reduce((t, c) => t + c.toplam, kendi), cocuklar }
}

/** Yalnız https adresi foto olur: boş, boşluklu, http, göreli ya da `javascript:` gibi şemalar `undefined`. */
function fotoAdresi(yol: string | null): string | undefined {
  const temiz = yol?.trim() ?? ''
  return /^https:\/\/\S+$/.test(temiz) ? temiz : undefined
}

function turKur(hazir: HazirDugum, model: number, dil: Dil): MegaMenuTur {
  const tur: MegaMenuTur = { id: hazir.dugum.kod, ad: hazir.ad, model }
  const href = urunlerAdresi(dil, slugDilde(hazir.dugum, dil), ['kategori'])
  if (href !== undefined) tur.href = href
  const foto = fotoAdresi(hazir.dugum.gorsel_yol)
  if (foto !== undefined) tur.foto = foto
  return tur
}

/** Kategori sayımı kimlik başına TEK sayıdır: aynı kimlik iki kez gelirse ilki geçerlidir (ikisi toplanıp çift sayılmaz). Sayı olmayan ya da negatif değer 0'dır. */
function sayiHaritasi(sayimlar: readonly KatalogKategoriSayimi[]): Map<string, number> {
  const harita = new Map<string, number>()
  for (const sayim of sayimlar) {
    if (harita.has(sayim.kategori_id)) continue
    harita.set(sayim.kategori_id, Number.isFinite(sayim.model_sayisi) ? Math.max(0, sayim.model_sayisi) : 0)
  }
  return harita
}

export function menuGruplari(agac: readonly KategoriDugumu[], sayimlar: readonly KatalogKategoriSayimi[], dil: Dil): MegaMenuGrup[] {
  const sayilar = sayiHaritasi(sayimlar)
  const gruplar: MegaMenuGrup[] = []
  for (const kok of agac) {
    const hazir = hazirla(kok, dil, sayilar)
    if (hazir === null || hazir.toplam <= 0) continue
    const turler = hazir.cocuklar.filter((cocuk) => cocuk.toplam > 0).map((cocuk) => turKur(cocuk, cocuk.toplam, dil))
    if (hazir.kendi > 0) turler.push(turKur(hazir, hazir.kendi, dil))
    const grup: MegaMenuGrup = { id: hazir.dugum.kod, ad: hazir.ad, model: hazir.toplam, turler }
    const href = urunlerAdresi(dil, slugDilde(hazir.dugum, dil), ['kategori'])
    if (href !== undefined) grup.href = href
    gruplar.push(grup)
  }
  return gruplar
}
