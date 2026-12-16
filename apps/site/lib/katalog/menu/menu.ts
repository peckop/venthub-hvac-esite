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
 *  - TÜR FOTOĞRAFI prototipteki düşüş zincirini izler (`katalog.js` `tur()`: elle seçilmiş görsel, kategori görseli, serinin görseli, model görseli):
 *    1. kategorinin `gorsel_yol`u; 2. yoksa o kategorinin yayındaki serileri arasında kategori sayfasındaki sırayla (`sira`, `kod`, `id`) ilk dolu `kapak_gorsel_yol` (sayım okumasından gelir,
 *    `KatalogKategoriSayimi.kapak_gorsel_yol`). Model görseline İNİLMEZ (ek okuma ister). İki adres de yalnız https ise geçer: boş, boşluklu, http,
 *    göreli ya da başka şemada olan değer "yok" sayılır ve zincir sıradakine düşer; ikisi de geçersizse `foto` alanı hiç yoktur. Kategori görseli
 *    geçerliyse seri kapağı kullanılmaz. Üçüncü kademe altlar türe toplandığı gibi kapağı da toplanır: türün kendi serisinde kapak yoksa adı dolu ve
 *    sayısı olan altların ilk kapağı (ağaç sırası). Kökün kendi serilerinden kurulan tür yalnız kökün kendi serilerinin kapağını kullanır.
 *  - `ikon` ÜRETİLMEZ: DB `ikon` kolonu boştur ve simge dosyası adı kabukta grup kimliğinden eşlenir.
 *  - Kategori `kod`u gruba ve türe kimlik olur (dilden bağımsız; slug dile göre değişir).
 */

/** Bir kategorinin sayımı: kendi serilerindeki model sayısı ve (https kuralından geçmiş) seri kapağı. */
interface Sayim {
  model: number
  kapak: string | undefined
}

/** Adı o dilde dolu bir düğümün hesaplanmış hâli (adı boş düğüm hiç kurulmaz). */
interface HazirDugum {
  dugum: KategoriDugumu
  ad: string
  /** Düğümün KENDİ serilerindeki model sayısı. */
  kendi: number
  /** Kendi + (adı dolu) altlarının toplamı. */
  toplam: number
  /** Düğümün KENDİ serilerinin (geçerli https) kapağı; kendi serisi yoksa yok. */
  kendiKapak: string | undefined
  /** Tür fotoğrafı yedeği: kendi serilerinin kapağı, yoksa sayısı olan altlarının ilk kapağı (ağaç sırası). */
  kapak: string | undefined
  cocuklar: HazirDugum[]
}

const slugDilde = (dugum: KategoriDugumu, dil: Dil): string | null => (dil === 'tr' ? dugum.slug_tr : dugum.slug_en)

function hazirla(dugum: KategoriDugumu, dil: Dil, sayilar: ReadonlyMap<string, Sayim>): HazirDugum | null {
  const ad = dilAdi(dugum.ad_tr, dugum.ad_en, dil)
  if (ad === null) return null
  const cocuklar: HazirDugum[] = []
  for (const cocuk of dugum.cocuklar) {
    const hazir = hazirla(cocuk, dil, sayilar)
    if (hazir !== null) cocuklar.push(hazir)
  }
  const sayim = sayilar.get(dugum.id)
  const kendi = sayim?.model ?? 0
  // Kapak yalnız modeli olan serilerden gelir (servis de böyle verir); elle kurulmuş "0 model, kapak var" girdisi türü temsil etmez.
  const kendiKapak = kendi > 0 ? sayim?.kapak : undefined
  const kapak = kendiKapak ?? cocuklar.find((c) => c.toplam > 0 && c.kapak !== undefined)?.kapak
  return { dugum, ad, kendi, toplam: cocuklar.reduce((t, c) => t + c.toplam, kendi), kendiKapak, kapak, cocuklar }
}

/** Yalnız https adresi foto olur: boş, boşluklu, http, göreli ya da `javascript:` gibi şemalar `undefined`. */
function fotoAdresi(yol: string | null): string | undefined {
  const temiz = yol?.trim() ?? ''
  return /^https:\/\/\S+$/.test(temiz) ? temiz : undefined
}

/** `yedek`: kategori görseli geçerli değilse düşülecek serinin kapağı (zaten https kuralından geçmiş). */
function turKur(hazir: HazirDugum, model: number, dil: Dil, yedek: string | undefined): MegaMenuTur {
  const tur: MegaMenuTur = { id: hazir.dugum.kod, ad: hazir.ad, model }
  const href = urunlerAdresi(dil, slugDilde(hazir.dugum, dil), ['kategori'])
  if (href !== undefined) tur.href = href
  const foto = fotoAdresi(hazir.dugum.gorsel_yol) ?? yedek
  if (foto !== undefined) tur.foto = foto
  return tur
}

/**
 * Kategori sayımı kimlik başına TEK kayıttır: aynı kimlik iki kez gelirse ilki geçerlidir (sayılar toplanıp çift sayılmaz, kapak da ilkinindir).
 * Sayı olmayan ya da negatif değer 0'dır. Seri kapağı burada https kuralından geçirilir (kategori görseliyle aynı kural).
 */
function sayiHaritasi(sayimlar: readonly KatalogKategoriSayimi[]): Map<string, Sayim> {
  const harita = new Map<string, Sayim>()
  for (const sayim of sayimlar) {
    if (harita.has(sayim.kategori_id)) continue
    harita.set(sayim.kategori_id, {
      model: Number.isFinite(sayim.model_sayisi) ? Math.max(0, sayim.model_sayisi) : 0,
      kapak: fotoAdresi(sayim.kapak_gorsel_yol),
    })
  }
  return harita
}

export function menuGruplari(agac: readonly KategoriDugumu[], sayimlar: readonly KatalogKategoriSayimi[], dil: Dil): MegaMenuGrup[] {
  const sayilar = sayiHaritasi(sayimlar)
  const gruplar: MegaMenuGrup[] = []
  for (const kok of agac) {
    const hazir = hazirla(kok, dil, sayilar)
    if (hazir === null || hazir.toplam <= 0) continue
    const turler = hazir.cocuklar.filter((cocuk) => cocuk.toplam > 0).map((cocuk) => turKur(cocuk, cocuk.toplam, dil, cocuk.kapak))
    if (hazir.kendi > 0) turler.push(turKur(hazir, hazir.kendi, dil, hazir.kendiKapak))
    const grup: MegaMenuGrup = { id: hazir.dugum.kod, ad: hazir.ad, model: hazir.toplam, turler }
    const href = urunlerAdresi(dil, slugDilde(hazir.dugum, dil), ['kategori'])
    if (href !== undefined) grup.href = href
    gruplar.push(grup)
  }
  return gruplar
}
