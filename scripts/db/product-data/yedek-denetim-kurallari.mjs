/**
 * Yedek ve geri alma için ORTAK SAF kurallar (OPS-875/874 paketleri ve `katalog-seri-kaydi-unopim.mjs` kullanır; ağ ve disk yok).
 * Güvenlik bulgusu: geri alma yolunda onaylanan paket özeti atlanabiliyor, yedek dosyasının içeriği denetlenmiyordu. Burada:
 *  1) yedek özeti = `--beklenen-ozet` = betik başlığındaki OPS-ONAY-MANIFEST-SHA256 (üçü aynı olmalı; yedek başka paketten ya da elle yazılmış olamaz);
 *  2) yedekteki her satır onaylı paketteki bir satırdır (anahtar eşleşir, çift yok) ve yedekteki ESKİ değer BOŞtur (bu paketler yalnız boş alana yazar;
 *     dolu bir "eski" değer, yedeğin bu betikten çıkmadığının işaretidir);
 *  3) geri alma yalnız canlı değer = onaylı yeni değer iken yazar; canlı değer yedektekiyle aynıysa iş yoktur; üçüncü bir değerse DURUR.
 */

/** @param {unknown} v */
const sirali = (v) => (Array.isArray(v) ? v.map(sirali) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sirali(v[k])])) : v)
export const jsonEsit = (x, y) => JSON.stringify(sirali(x ?? null)) === JSON.stringify(sirali(y ?? null))

/** Boş: null/undefined, boş nesne/dizi ya da yalnız boşluktan oluşan metin. */
export const bos = (v) => v === null || v === undefined || (Array.isArray(v) && v.length === 0) || (typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0) || (typeof v === 'string' && v.trim() === '')

/**
 * Yedek başlığı: özet üçlüsü eşit mi, kiracı ve iş doğru mu.
 * @param {{ ozet?: string, kiraci?: string, is?: string }} yedek yedekteki özet alanı, kiracı, iş adı
 * @param {{ beklenenOzet?: string, baslikOzeti?: string | null, kiraci: string, is?: string }} bekle
 * @returns {string[]} ihlaller (boş = geçerli)
 */
export function yedekBasligiDenetle(yedek, bekle) {
  const h = []
  if (!bekle.beklenenOzet) h.push('--beklenen-ozet verilmemiş (geri alma onaylanan paketin özetini ister)')
  if (!yedek?.ozet) h.push('yedekte paket özeti yok (bu betiğin yazdığı bir yedek değil)')
  if (yedek?.ozet && bekle.beklenenOzet && yedek.ozet !== bekle.beklenenOzet) h.push('yedekteki paket özeti verilen --beklenen-ozet ile eşleşmiyor')
  if (!bekle.baslikOzeti) h.push('betik başlığında OPS-ONAY-MANIFEST-SHA256 yok')
  if (bekle.baslikOzeti && bekle.beklenenOzet && bekle.baslikOzeti !== bekle.beklenenOzet) h.push('verilen --beklenen-ozet betik başlığındaki OPS-ONAY-MANIFEST-SHA256 ile eşleşmiyor')
  if (yedek?.kiraci !== bekle.kiraci) h.push(`yedeğin kiracısı ${yedek?.kiraci} onaylı kiracı değil`)
  if (bekle.is && yedek?.is !== bekle.is) h.push(`yedeğin işi ${yedek?.is} bu iş (${bekle.is}) değil`)
  return h
}

/**
 * Yedek satırları: hepsi onaylı paketten, çift yok, eski değer boş.
 * @param {{ anahtar: string, eski: unknown }[]} yedekSatirlar
 * @param {Set<string> | string[]} onayliAnahtarlar onaylı paketin anahtarları (sku/alan ya da kod)
 * @returns {string[]}
 */
export function yedekSatirlariDenetle(yedekSatirlar, onayliAnahtarlar) {
  const h = []
  const onayli = new Set(onayliAnahtarlar)
  if (!Array.isArray(yedekSatirlar) || !yedekSatirlar.length) return ['yedekte satır yok']
  const gorulen = new Set()
  for (const s of yedekSatirlar) {
    if (!onayli.has(s.anahtar)) h.push(`${s.anahtar}: onaylı pakette yok`)
    if (gorulen.has(s.anahtar)) h.push(`${s.anahtar}: yedekte iki kez`)
    gorulen.add(s.anahtar)
    if (!bos(s.eski)) h.push(`${s.anahtar}: yedekteki eski değer boş değil (bu paket yalnız boş alana yazar)`)
  }
  return h
}

/**
 * Geri alma kararı (bir hücre): 'geri' (canlı = onaylı yeni → yedeğe dön) · 'zaten-eski' (canlı = yedek: iş yok) · 'dur' (üçüncü değer: yazılmaz).
 * @param {unknown} canli
 * @param {unknown} yedekEski
 * @param {unknown} onayliYeni
 * @param {(a: unknown, b: unknown) => boolean} [esit]
 */
export function geriAlmaKarari(canli, yedekEski, onayliYeni, esit = jsonEsit) {
  if (esit(canli, onayliYeni)) return { eylem: 'geri' }
  if (esit(canli, yedekEski) || (bos(canli) && bos(yedekEski))) return { eylem: 'zaten-eski' }
  return { eylem: 'dur', neden: 'canlı değer ne yazılan onaylı değer ne yedekteki: sonradan değişmiş' }
}
