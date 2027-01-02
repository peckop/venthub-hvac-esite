import type { MegaMenuGrup, MegaMenuTur } from '@/components/ds/shell/MegaMenu'
import type { Dil } from '@/lib/dil'
import { GRUP_KADEMELERI } from '@/lib/katalog/sayfa/grup-kademe-tohum'
import { dilAdi, seriGorunenAdi, urunlerAdresi } from '@/lib/katalog/sayfa/icerik'
import { kasaSerisiMi } from '@/lib/katalog/sayfa/kasa-iliskisi'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogKategoriSayimi, KatalogSayimSerisi } from '@/lib/services/katalog/tipler'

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
 *  - SERİ KADEMESİ (URN-244, `MegaMenuTur.seriler`, telefondaki "Kategoriler" ağacı): tür 2 ya da daha çok seri taşıyorsa serileri de verilir; 1 seri ya da hiç yoksa alan
 *    YOKTUR (tür açılmaz, mevcut çıktı aynı kalır). Türün serileri = türün KENDİ serileri, ardından alt kategorilerinin serileri (ağaç sırası); kendi serisi
 *    tek tür olan kökte yalnız kökün kendi serileri. Yalnız yayında modeli olan seriler gelir (servis zaten böyle verir). Her seri: `id` = serinin kodu (dilden
 *    bağımsız), `ad` = `seriGorunenAdi` (kısa ad, yoksa `seri_kaydi.kisaAd`, yoksa ad; seri sayfasıyla aynı çözücü; boşsa seri DÜŞER, ödünç ad yok; marka ayrı tablodadır ve menü okumasında YOKTUR, bu yüzden `marka`
 *    verilmez), `model` = serinin yayındaki model sayısı, `href` = seri sayfası (rota tablosunda aile olarak çözülüyorsa), `foto` = seri kapağı (https kuralı).
 *    Sıra servisin sırasıdır: kategorinin kendi serileri tür sayfasındaki sırayla (`tur_sira` > 0 önce, 0 sonda; eşitlikte `sira`, `kod`, `id`).
 *  - KART GÖRSELİ KURALI (URN-269): görseli olmayan tür için görsel kendi görselinden sonra ilk serinin kapağıdır (`kartGorseli`, menüdeki TEK yer); kuralın son basamağı
 *    "ilk modelin görseli"dir ve menüde YOKTUR (model fotoğrafı ek okuma ister ve `liste(menu)` o tablonun olayını çekmez). Grup (kök) için menü fotoğraf taşımaz.
 *  - `ikon` ÜRETİLMEZ: DB `ikon` kolonu boştur ve simge dosyası adı kabukta grup kimliğinden eşlenir.
 *  - Kategori `kod`u gruba ve türe kimlik olur (dilden bağımsız; slug dile göre değişir).
 */

/** Bir kategorinin sayımı: kendi serilerindeki model sayısı ve (https kuralından geçmiş) seri kapağı. */
interface Sayim {
  model: number
  kapak: string | undefined
  /** Kategorinin kendi serileri (servis sırası); sayımda yoksa boş. */
  seriler: readonly KatalogSayimSerisi[]
}

/** Menüdeki bir seri satırı (tipi kabuğun `MegaMenuTur.seriler` öğesidir, burada kopyalanmaz). */
type MenuSerisi = NonNullable<MegaMenuTur['seriler']>[number]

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
  /** Düğümün KENDİ serileri (menü satırı olarak kurulmuş; adı o dilde boş seri yok). */
  seriler: MenuSerisi[]
  /** Kendi serileri, ardından sayısı olan altlarının serileri (ağaç sırası): türün seri kademesi. */
  tumSeriler: MenuSerisi[]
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
  const sayili = cocuklar.filter((c) => c.toplam > 0)
  const kapak = kartGorseli(kendiKapak, ...sayili.map((c) => c.kapak))
  // Seri satırları da yalnız modeli olan serilerden gelir (kapakla aynı koruma).
  const seriler = kendi > 0 ? (sayim?.seriler ?? []).flatMap((s) => seriKur(s, dil)) : []
  const tumSeriler = [...seriler, ...sayili.flatMap((c) => c.tumSeriler)]
  return { dugum, ad, kendi, toplam: cocuklar.reduce((t, c) => t + c.toplam, kendi), kendiKapak, kapak, seriler, tumSeriler, cocuklar }
}

/** Yalnız https adresi foto olur: boş, boşluklu, http, göreli ya da `javascript:` gibi şemalar `undefined`. */
function fotoAdresi(yol: string | null | undefined): string | undefined {
  const temiz = yol?.trim() ?? ''
  return /^https:\/\/\S+$/.test(temiz) ? temiz : undefined
}

/**
 * KART GÖRSELİ KURALI (URN-269), menüdeki TEK yer: adaylar öncelik sırasıyla (kendi görseli, ilk serinin kapağı) verilir, https kuralından geçen İLK olan kazanır; hiçbiri
 * geçmezse `undefined`. Kuralın "ilk modelin görseli" basamağı menüde yoktur (bkz. dosya başı).
 */
function kartGorseli(...adaylar: ReadonlyArray<string | null | undefined>): string | undefined {
  for (const aday of adaylar) {
    const foto = fotoAdresi(aday)
    if (foto !== undefined) return foto
  }
  return undefined
}

/** Seri satırı: o dilin kısa adı, yoksa o dilin adı (ikisi de boşsa seri menüye girmez); adres seri sayfasına çözülmüyorsa `href` yok; kapak https değilse `foto` yok. */
function seriKur(seri: KatalogSayimSerisi, dil: Dil): MenuSerisi[] {
  const ad = seriGorunenAdi(seri, seri.kisa_ad_kayit, dil)
  if (ad === null || !Number.isFinite(seri.model_sayisi) || seri.model_sayisi <= 0) return []
  // Kasa serisi (prototip `kart:false`, `katalog.js:127`): türün seri listesinde ve yan ağaçta satır olmaz; modelleri türün sayısında kalır (URN-377 B3).
  if (kasaSerisiMi(seri.kod)) return []
  const satir: MenuSerisi = { id: seri.kod.trim() === '' ? seri.id : seri.kod, ad, model: seri.model_sayisi }
  const href = urunlerAdresi(dil, dil === 'tr' ? seri.slug_tr : seri.slug_en, ['aile'])
  if (href !== undefined) satir.href = href
  const foto = fotoAdresi(seri.kapak_gorsel_yol)
  if (foto !== undefined) satir.foto = foto
  return [satir]
}

/** `yedek`: kategori görseli geçerli değilse düşülecek serinin kapağı (zaten https kuralından geçmiş). `seriler`: türün seri kademesi (2'den azsa verilmez). */
function turKur(hazir: HazirDugum, model: number, dil: Dil, yedek: string | undefined, seriler: readonly MenuSerisi[]): MegaMenuTur {
  const tur: MegaMenuTur = { id: hazir.dugum.kod, ad: hazir.ad, model }
  const href = urunlerAdresi(dil, slugDilde(hazir.dugum, dil), ['kategori'])
  if (href !== undefined) tur.href = href
  const foto = kartGorseli(hazir.dugum.gorsel_yol, yedek)
  if (foto !== undefined) tur.foto = foto
  if (seriler.length >= 2) tur.seriler = [...seriler]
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
      seriler: sayim.seriler ?? [],
    })
  }
  return harita
}

/**
 * ARA KADEME (URN-410; prototip `katalog.js` `agac` ve MegaMenu `kademe[]`: Aksesuarlar › Elektrik Aksesuarları / Mekanik Aksesuarlar). Kayıt `GRUP_KADEMELERI`
 * (canlı kategori ağacı düzdür, ara düğüm yoktur). Kademenin türleri menüdeki (sayısı olan) türlerdir, sıra ağaç sırasıdır; türü kalmayan kademe düşer. Menüdeki
 * HİÇBİR tür kademesiz kalmamalıdır: kademe başlıkları altında çizilmeyen tür menüden kaybolurdu, bu yüzden kayıt grubun görünen türlerinin hepsini kapsamıyorsa
 * kademe VERİLMEZ (düz liste; kayıtla ağaç ayrışırsa tür kaybı olmaz). Kademe sayısı türlerinin toplamıdır.
 */
function grupKademeleri(grupKodu: string, turler: readonly MegaMenuTur[], dil: Dil): MegaMenuGrup['kademe'] | undefined {
  const kayit = GRUP_KADEMELERI[grupKodu]
  if (kayit === undefined) return undefined
  const kademeler = kayit.flatMap((k) => {
    const uyeler = turler.filter((t) => k.turKodlari.includes(t.id))
    if (uyeler.length === 0) return []
    return [{ id: `kademe-${k.turKodlari[0] ?? ''}`, ad: dil === 'tr' ? k.ad.tr : k.ad.en, model: uyeler.reduce((toplam, t) => toplam + t.model, 0), turIds: uyeler.map((t) => t.id) }]
  })
  const kapsanan = new Set(kademeler.flatMap((k) => k.turIds))
  if (kademeler.length === 0 || turler.some((t) => !kapsanan.has(t.id))) return undefined
  return kademeler
}

export function menuGruplari(agac: readonly KategoriDugumu[], sayimlar: readonly KatalogKategoriSayimi[], dil: Dil): MegaMenuGrup[] {
  const sayilar = sayiHaritasi(sayimlar)
  const gruplar: MegaMenuGrup[] = []
  for (const kok of agac) {
    const hazir = hazirla(kok, dil, sayilar)
    if (hazir === null || hazir.toplam <= 0) continue
    const turler = hazir.cocuklar.filter((cocuk) => cocuk.toplam > 0).map((cocuk) => turKur(cocuk, cocuk.toplam, dil, cocuk.kapak, cocuk.tumSeriler))
    if (hazir.kendi > 0) turler.push(turKur(hazir, hazir.kendi, dil, hazir.kendiKapak, hazir.seriler))
    const grup: MegaMenuGrup = { id: hazir.dugum.kod, ad: hazir.ad, model: hazir.toplam, turler }
    const kademe = grupKademeleri(hazir.dugum.kod, turler, dil)
    if (kademe !== undefined) grup.kademe = kademe
    const href = urunlerAdresi(dil, slugDilde(hazir.dugum, dil), ['kategori'])
    if (href !== undefined) grup.href = href
    gruplar.push(grup)
  }
  return gruplar
}
