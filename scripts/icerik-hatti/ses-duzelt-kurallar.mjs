/**
 * OPS-796 / KTL-184: `noise_level_db_a` (gövde sesi, 3 m Lp, dB(A)) düzeltmesi — SAF kurallar (ağ yok, dosya yok). `ses-duzelt.mjs` bunları kullanır.
 * Veri: `ses-duzelt-veri.json` (19 Lineo Quiet modeli; şimdiki → katalog gövde değeri + sayfa). Yalnız `noise_level_db_a` alanına dokunur.
 */

export const ALANLAR = ['noise_level_db_a']

/** UnoPIM ses nesnesi (yedekteki biçim): dB → {unit, amount, family, base_data, base_unit, symbol}. */
export const unopimDeger = (db) => ({ unit: 'DECIBEL', amount: db.toFixed(4), family: 'Decibel', base_data: db.toFixed(6), base_unit: 'DECIBEL', symbol: 'dB' })

/** UnoPIM nesnesi, sayı ya da sayı metni → dB (okunamazsa null). */
export function dbOku(v) {
  if (v === null || v === undefined) return null
  const ham = typeof v === 'object' ? v.amount : v
  const n = Number(ham)
  return Number.isFinite(n) ? n : null
}

/** Veri dosyası iç tutarlılığı: yalnız izinli alan, simdi ≠ yeni, pozitif sayı, kaynak dolu. */
export function veriIhlalleri(veri) {
  const h = []
  const modeller = veri?.modeller ?? {}
  if (!Object.keys(modeller).length) h.push('modeller boş')
  for (const [sku, alanlar] of Object.entries(modeller)) {
    if (!/^[A-Z]{3}-[\w-]+$/.test(sku)) h.push(`${sku}: sku biçimi`)
    for (const [alan, d] of Object.entries(alanlar)) {
      if (!ALANLAR.includes(alan)) h.push(`${sku}.${alan}: izinli alan değil`)
      if (!(d.simdi > 0) || !(d.yeni > 0)) h.push(`${sku}.${alan}: simdi/yeni pozitif sayı olmalı`)
      if (d.simdi === d.yeni) h.push(`${sku}.${alan}: simdi = yeni (düzeltme değil)`)
      if (!d.kaynak) h.push(`${sku}.${alan}: kaynak yok`)
    }
  }
  return h
}

/**
 * Bir model için karar: her alan 'yazilacak' (okunan = simdi), 'zaten-yeni' (okunan = yeni) ya da 'bayat' (başka bir değer: biri
 * ölçümden sonra değiştirmiş, YAZILMAZ). `okunan`: alan → dB (null = alan yok).
 */
export function modelKarari(alanlar, okunan) {
  return Object.entries(alanlar).map(([alan, d]) => {
    const o = okunan[alan] ?? null
    const durum = o === d.yeni ? 'zaten-yeni' : o === d.simdi ? 'yazilacak' : 'bayat'
    return { alan, durum, okunan: o, simdi: d.simdi, yeni: d.yeni }
  })
}

/** Canlı teknik jsonb: yalnız noise_level_db_a sayısı değişir, başka anahtar ve sıra korunur (tam nesne geri gönderilir). */
export function canliTeknik(teknik, kararlar) {
  const yeni = { ...teknik }
  for (const k of kararlar) if (k.durum === 'yazilacak') yeni[k.alan] = k.yeni
  return yeni
}

/** İki teknik nesnesi arasında değişen anahtarlar. */
export const degisenAnahtarlar = (once, sonra) => [...new Set([...Object.keys(once ?? {}), ...Object.keys(sonra ?? {})])].filter((k) => JSON.stringify(once?.[k]) !== JSON.stringify(sonra?.[k]))

export function argumanlar(argv) {
  const a = { uygula: false }
  const DEGERLI = ['hedef', 'yedek', 'kiraci', 'veri', 'sadece']
  for (let i = 0; i < argv.length; i++) {
    const ad = argv[i].startsWith('--') ? argv[i].slice(2) : null
    if (ad === 'uygula') { a.uygula = true; continue }
    if (!ad || !DEGERLI.includes(ad)) throw new Error(`bilinmeyen argüman: ${argv[i]}`)
    const deger = argv[++i]
    if (!deger || deger.startsWith('--')) throw new Error(`--${ad} değer ister`)
    a[ad] = deger
  }
  if (!['unopim', 'canli'].includes(a.hedef)) throw new Error('--hedef unopim|canli zorunlu')
  if (!a.yedek) throw new Error('--yedek <dosya.json> zorunlu')
  if (a.hedef === 'canli' && !a.kiraci) throw new Error('--hedef canli için --kiraci <uuid> zorunlu')
  return a
}
