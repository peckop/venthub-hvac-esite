/**
 * KTL-297 (OPS onay 903) · Özellik sözlüğü etiket adlarını prototipin HVAC teknik alan sözlüğüne çeken paket: SAF kurallar (ağ ve dosya yok; testli).
 * Kaynak: prototip `assets/veri/teknik-alanlar-2026-11-03.json` (Recep 11-03 sözlüğü: alan başına tr/en). Kapsam: prototipte YALNIZ BİR anahtara bağlı alanlar (çakışmasız: aynı etiketi paylaşan
 * iki anahtar yoktur, bir model sayfasında iki satır aynı adı taşıyamaz) + "Ölçü ve ağırlık" grup adı. Çok anahtarlı etiketler (Debi, Basınç, Güç, Akım, Besleme, Ses basıncı Lp, Çalışma sıcaklığı, ATEX)
 * sözlükte DEĞİŞMEZ; birleştirme kuralı Ürün kodundadır. "Yalıtım / ısıl sınıf" adı YAZILMAZ (OPS: prototip yanlış etiketliyor). Yalnız etiket_tr / etiket_en yazılır; başka kolon değişmez.
 * Geri alma: değer yazılan değerdeyse eski değere döner; sonradan değişene dokunulmaz.
 */
export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
export const ALANLAR = ['etiket_tr', 'etiket_en']
/** Çakışmasız (tek anahtarlı) prototip alanlarının canlı anahtarları; yeni bir anahtar eklemek yeni onay ister. */
export const IZINLI_ANAHTAR = [
  'rpm_max', 'airflow_speed_max_ms', 'humidity_removed_l_24h', 'thermal_efficiency_pct', 'permissible_motor_power_w', 'rated_output_current_a',
  'motor_type', 'motor_poles', 'diameter_mm', 'blade_diameter_mm', 'tank_capacity_l', 'ip_rating', 'filter_classes', 'compatible_model',
]
export const IZINLI_GRUP = ['olcu']
/** Yazılması YASAK adlar (OPS kararı). */
export const YASAK_ETIKET = ['Yalıtım / ısıl sınıf', 'Insulation / thermal class']
const bos = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')
const ayni = (a, b) => (bos(a) && bos(b)) || String(a).trim() === String(b).trim()

/** Beklenen sayımlar manifestle sabitlenir (`m.beklenen`: { ozellik, grup }). */
export function manifestIhlalleri(m) {
  const h = []
  if (m?.kiraci !== ONAYLI_KIRACI) h.push(`kiracı ${m?.kiraci} onaylı kiracı değil`)
  const gorulen = new Set()
  const say = { ozellik: 0, grup: 0 }
  for (const d of m?.degisiklikler ?? []) {
    const ad = `${d?.tablo}.${d?.anahtar}.${d?.alan}`
    const grup = d?.tablo === 'katalog_ozellik_grup'
    if (!grup && d?.tablo !== 'katalog_ozellik') h.push(`${ad}: izinli tablo değil`)
    if (!ALANLAR.includes(d?.alan)) h.push(`${ad}: yalnız etiket_tr / etiket_en yazılır`)
    if (grup ? !IZINLI_GRUP.includes(d?.anahtar) : !IZINLI_ANAHTAR.includes(d?.anahtar)) h.push(`${ad}: onaylı kümede değil`)
    if (typeof d?.deger !== 'string' || d.deger.trim() === '' || d.deger.length > 80) h.push(`${ad}: değer boş ya da 80 karakterden uzun`)
    if (YASAK_ETIKET.includes(d?.deger)) h.push(`${ad}: "${d.deger}" adı yazılmaz (OPS kararı)`)
    if (bos(d?.onceki)) h.push(`${ad}: önceki değer yok (geri alma için zorunlu)`)
    if (ayni(d?.onceki, d?.deger)) h.push(`${ad}: değer zaten aynı (değişiklik değil)`)
    if (bos(d?.kaynak) || String(d.kaynak).length < 10) h.push(`${ad}: kaynak yazılmamış`)
    if (gorulen.has(ad)) h.push(`${ad}: iki kez`)
    gorulen.add(ad)
    say[grup ? 'grup' : 'ozellik']++
  }
  // çakışmasızlık: aynı tablodaki aynı alan için yeni değerler birbirinden farklı
  const degerler = new Map()
  for (const d of m?.degisiklikler ?? []) {
    const a = `${d?.tablo}|${d?.alan}|${String(d?.deger).trim().toLowerCase()}`
    if (degerler.has(a)) h.push(`${d.tablo}.${d.alan}: "${d.deger}" iki anahtara verilmiş (${degerler.get(a)}, ${d.anahtar})`)
    degerler.set(a, d.anahtar)
  }
  for (const k of ['ozellik', 'grup']) if (say[k] !== (m?.beklenen?.[k] ?? -1)) h.push(`${k}: ${say[k]} değişiklik, onaylı sayım ${m?.beklenen?.[k]}`)
  if (!(m?.degisiklikler ?? []).length) h.push('paket boş')
  return h
}

/** satir: canlı sözlük satırı (ya da undefined). 'yok' | 'zaten-yeni' | 'yazilacak' | 'dolu-farkli' (sözlük sonradan değişmiş: yazım DURUR). */
export function karar(satir, d) {
  if (!satir) return { durum: 'yok' }
  if (ayni(satir[d.alan], d.deger)) return { durum: 'zaten-yeni', onceki: satir[d.alan] }
  if (ayni(satir[d.alan], d.onceki)) return { durum: 'yazilacak', onceki: satir[d.alan] }
  return { durum: 'dolu-farkli', onceki: satir[d.alan] }
}

/** Geri alma: yazılan değer yerindeyse eski değere döner. */
export function geriAl(satir, d) {
  return satir && ayni(satir[d.alan], d.deger) ? { durum: 'geri', deger: d.onceki } : { durum: 'atla' }
}

/** Dilim denetimi (kuru koşu raporu): satır sayısı, ekle/güncelle sayısı, hedef dışı kolon değişmez. */
export function dilimDenetle(rapor, { toplam, ekle, guncelle }, izinli) {
  const h = []
  const o = rapor?.ozet ?? {}
  if (!rapor?.ok || o.hata) {
    for (const s of rapor?.satirlar ?? []) if (s.hatalar?.length) h.push(`satır ${s.sira}: ${s.hatalar.join('; ')}`)
    if (!h.length) h.push(`rapor başarısız: ${JSON.stringify(o)}`)
  }
  if (o.toplam !== toplam) h.push(`satır sayısı ${o.toplam}, beklenen ${toplam}`)
  if (o.sil) h.push(`${o.sil} satır siliniyor`)
  if ((o.ekle ?? 0) !== ekle) h.push(`${o.ekle ?? 0} satır ekleniyor, beklenen ${ekle}`)
  if ((o.guncelle ?? 0) !== guncelle) h.push(`${o.guncelle ?? 0} satır güncelleniyor, beklenen ${guncelle}`)
  if (o.degismez) h.push(`${o.degismez} satır değişmiyor (plan canlıyla uyuşmuyor)`)
  const serbest = new Set([...izinli, 'kod', 'anahtar'])
  for (const s of rapor?.satirlar ?? []) {
    const fazla = Object.keys(s.fark ?? {}).filter((k) => !serbest.has(k))
    if (fazla.length) h.push(`satır ${s.sira}: hedef dışı kolon değişiyor: ${fazla.join(', ')}`)
  }
  return h
}

/** Yazım sonrası denetim: yalnız hedef (satır, alan) çiftleri değişti; satır sayısı aynı; başka kolon değişmedi. once/sonra: Map(anahtar → satır). */
export function sonDenetim(once, sonra, hedefler, kolonlar) {
  const h = []
  if (once.size !== sonra.size) h.push(`satır sayısı ${sonra.size}, önceki ${once.size}`)
  for (const [k, e] of once) {
    const y = sonra.get(k)
    if (!y) { h.push(`${k}: satır yok oldu`); continue }
    for (const a of kolonlar) if (!ayni(e[a], y[a]) && !hedefler.has(`${k}|${a}`)) h.push(`${k}.${a}: hedef dışı değişiklik (${JSON.stringify(e[a] ?? null)} → ${JSON.stringify(y[a] ?? null)})`)
  }
  return h
}
