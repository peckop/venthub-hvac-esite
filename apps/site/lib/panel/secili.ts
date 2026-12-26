import type { PanelMenuOge, PanelModulKaydi } from '@/components/kabuk'

/** `/<dil>[/m]/panel/…` adresinin `/panel` ve sonrası: dil ve mobil varyant önekinden bağımsız karşılaştırma. Sorgu ve sondaki `/` düşer. */
function panelYolu(adres: string): string {
  const yolBolumu = adres.split('?')[0] ?? adres
  const sira = yolBolumu.indexOf('/panel')
  const yol = sira < 0 ? yolBolumu : yolBolumu.slice(sira)
  return yol.length > 1 ? yol.replace(/\/+$/, '') : yol
}

/** Menü bağlantısının (`/tr/panel/urunler?seviye=seri`) sorgu parametreleri; sorgusuz bağlantıda boş. */
function hrefSorgusu(href: string): URLSearchParams {
  const sira = href.indexOf('?')
  return new URLSearchParams(sira < 0 ? '' : href.slice(sira + 1))
}

/**
 * Bir menü bağlantısının geçerli sayfaya uygunluk puanı: yol eşleşmiyorsa `-1`. Bağlantının sorgusu varsa HER parametresi geçerli sorguda
 * aynı değerle bulunmalıdır, yoksa `-1` (sorgulu satır yalnız kendi kipinde seçilir); eşleşirse puan, eşleşen parametre sayısıdır. Böylece
 * `urunler`, `seriler` (`?seviye=seri`) ve `site-urunler` (`?kip=site`) aynı yolu paylaşınca en özgül satır seçilir; sorgusuz bağlantı puan 0 alır.
 */
function puan(href: string, yol: string, onek: boolean, sorgu: URLSearchParams): number {
  const h = panelYolu(href)
  // Kök (`/panel`, ölçüm tabanında `/panel-olcum`: Masa) hiçbir alt sayfayı sahiplenmez.
  const yolUyar = h === yol || (onek && h !== '/panel' && h !== '/panel-olcum' && yol.startsWith(`${h}/`))
  if (!yolUyar) return -1
  let sayi = 0
  for (const [ad, deger] of hrefSorgusu(href)) {
    // Sorgulu satır yalnız kendi sayfasının kipidir; alt sayfayı (ürün kartı) sahiplenmez.
    if (h !== yol || sorgu.get(ad) !== deger) return -1
    sayi += 1
  }
  return sayi
}

interface Aday {
  id: string
  puan: number
}

function adaylariTopla(ogeler: readonly PanelMenuOge[], yol: string, onek: boolean, sorgu: URLSearchParams, hedef: Aday[]): void {
  for (const oge of ogeler) {
    if (oge.href !== undefined) {
      const p = puan(oge.href, yol, onek, sorgu)
      if (p >= 0) hedef.push({ id: oge.id, puan: p })
    }
    if (oge.alti !== undefined) adaylariTopla(oge.alti, yol, onek, sorgu, hedef)
  }
}

/**
 * Geçerli adresin menü kimliği (`ModuleShell` `secili`): Masa, bir menü sayfası ya da hiçbiri (`undefined`; kabuk ilk modülü açar).
 * Düzen sunucuda adresi bilmez; istemci sarmalayıcı `usePathname` ve `useSearchParams` ile bunu çağırır. `sorgu` (`seviye=seri`) verilmezse boş sayılır.
 * Birden çok satır aynı yolu paylaşırsa sorgusu geçerli sorguyla uyuşan en özgül satır seçilir; eşit puanda menü sırasındaki ilki kazanır.
 */
export function seciliKimlik(adres: string | null | undefined, moduller: readonly PanelModulKaydi[], sorgu: string | URLSearchParams = ''): string | undefined {
  if (typeof adres !== 'string') return undefined
  const yol = panelYolu(adres)
  const parametreler = new URLSearchParams(typeof sorgu === 'string' ? sorgu : sorgu.toString())
  // Önce birebir adres; yoksa alt sayfa (ürün kartı gibi) üst menü satırını seçili gösterir.
  for (const onek of [false, true]) {
    const adaylar: Aday[] = []
    for (const modul of moduller) {
      // Menülü modülün kendi `href`i (Ayarlar simgesi → Firma bilgileri) yalnız giriş kısayoludur; sayfayı menü satırı sahiplenir (kendi kimliğiyle seçili).
      if (modul.href !== undefined && !modul.menu?.length) {
        const p = puan(modul.href, yol, onek, parametreler)
        if (p >= 0) adaylar.push({ id: modul.id, puan: p })
      }
      if (modul.menu) adaylariTopla(modul.menu, yol, onek, parametreler, adaylar)
    }
    let en: Aday | undefined
    for (const aday of adaylar) if (en === undefined || aday.puan > en.puan) en = aday
    if (en !== undefined) return en.id
  }
  return undefined
}
