/**
 * OPS-911 · Genel veri paketi yazıcısının SAF kuralları (ağ yok, dosya yok). Yazıcı `veri-paketi-yaz.mjs`, veri `paketler/<ad>.json`.
 * Bir paket = tablo, hücre, beklenen eski değer, yeni değer, kaynak. Paket başına yeni program yazılmaz; yeni paket yalnız yeni veri dosyasıdır.
 * Kurallar KTL-238/270/300 yazıcılarından genelleştirildi (yalnız boş hücreye yaz, dolu-farklıya dokunma, geri almada sonradan değişene dokunma).
 */
export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'

/** Yazılabilir tablolar: anahtar kolonu, yazılabilir kolonlar, yayında şartı. Yeni tablo eklemek kod değişikliğidir (PR + OPS onayı). */
export const TABLOLAR = {
  katalog_model: { anahtar: 'sku', kolonlar: ['teknik'], yayindaSart: true, anahtarBicimi: /^[A-Z]{3}-[A-Za-z0-9-]+$/ },
  katalog_aile: { anahtar: 'kod', kolonlar: ['olcu_cizimi', 'seri_kaydi'], yayindaSart: false, anahtarBicimi: /^[a-z0-9-]+$/ },
  // KTL-306 D1b: hız kademesi eğrisi. Anahtar BİLEŞİKTİR: `<sku>#<kademe_no>` (model_id canlıda sku'dan çözülür); satır EKLENMEZ (kademe satırı canlıda yoksa 'canlida-yok'),
  // yayında şartı ebeveyn modele uygulanır. Eğri birimi m³/h ve Pa'dır (paket `alan_kurallari` açıklamasında ve kaynak alıntısında sabitlenir); yalnız egri_pq (basınç eğrisi).
  katalog_model_kademe: { anahtar: 'sku', kolonlar: ['egri_pq'], yayindaSart: true, bilesik: true, anahtarBicimi: /^[A-Z]{3}-[A-Za-z0-9-]+#[1-9][0-9]?$/ },
}

/** Bileşik anahtar `<sku>#<kademe_no>` → { sku, kademe_no } (yalnız `bilesik` tablolar); biçim dışıysa null. */
export function bilesikAyir(anahtar) {
  const m = /^([A-Z]{3}-[A-Za-z0-9-]+)#([1-9][0-9]?)$/.exec(String(anahtar ?? ''))
  return m ? { sku: m[1], kademe_no: Number(m[2]) } : null
}

export const PAKET_AD = /^[a-z0-9][a-z0-9-]{2,60}$/
const bos = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')
const nesne = (t) => (t && typeof t === 'object' && !Array.isArray(t) ? t : {})

/** 'teknik.voltage_v' → { kolon:'teknik', alan:'voltage_v' }; 'olcu_cizimi' → { kolon, alan:null } */
export function hucreAyir(hucre) {
  const p = String(hucre ?? '').split('.')
  if (p.length > 2 || !p[0] || (p.length === 2 && !p[1])) return null
  return { kolon: p[0], alan: p[1] ?? null }
}

/** jsonb değerlerini anahtar sırasından bağımsız karşılaştırır (KTL-184); sayı/metin ayrımı korunur, "1,5" sayıya çevrilmez. */
export function jsonbEsit(a, b) {
  if (a === b) return true
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => jsonbEsit(x, b[i]))
  const ka = Object.keys(a)
  const kb = Object.keys(b)
  return ka.length === kb.length && ka.every((k) => Object.hasOwn(b, k) && jsonbEsit(a[k], b[k]))
}

/** Sayı ya da metin eşitliği: ikisi de sayıya çevrilebiliyorsa sayı olarak (KTL-238), nesnelerde jsonbEsit. */
export function degerEsit(a, b) {
  if (a === undefined || a === null || b === undefined || b === null) return false
  if (typeof a === 'object' || typeof b === 'object') return jsonbEsit(a, b)
  const na = typeof a === 'number' ? a : typeof a === 'string' && a.trim() !== '' ? Number(a.replace(',', '.')) : NaN
  const nb = typeof b === 'number' ? b : typeof b === 'string' && b.trim() !== '' ? Number(b.replace(',', '.')) : NaN
  if (Number.isFinite(na) && Number.isFinite(nb)) return na === nb
  return String(a) === String(b)
}

export const katalogSayilari = (metin) => [...String(metin ?? '').matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(',', '.')))

/** @returns {string[]} ihlaller (boş = geçerli) */
export function paketIhlalleri(p) {
  const h = []
  if (!PAKET_AD.test(p?.paket ?? '')) h.push('paket adı geçersiz')
  if (!/^\d{1,4}$/.test(String(p?.onay_no ?? ''))) h.push('onay_no (OPS iş numarası) yok ya da geçersiz')
  if (p?.kiraci !== ONAYLI_KIRACI) h.push(`kiracı ${p?.kiraci} onaylı kiracı değil`)
  // §6.9: prototipten okuyan paket kaynak dosya özetini taşır; taşımıyorsa nedenini yazar (örn. yalnız PDF'ten okunan değer)
  const kd = p?.kaynak_dosyalar
  if (!Array.isArray(kd)) h.push('kaynak_dosyalar yok (liste zorunlu; prototipten okumuyorsa boş liste + kaynak_dosyasiz_gerekce)')
  else if (kd.length === 0 && bos(p?.kaynak_dosyasiz_gerekce)) h.push('kaynak_dosyalar boş: kaynak_dosyasiz_gerekce yazılmamış')
  else for (const [i, k] of kd.entries()) if (typeof k?.yol !== 'string' || !/^[0-9a-f]{64}$/.test(k?.sha256 ?? '')) h.push(`kaynak_dosyalar[${i}]: yol ya da 64 haneli sha256 eksik`)
  const kurallar = p?.alan_kurallari ?? {}
  const gorulen = new Set()
  const sayim = {}
  const hedefler = new Set()
  for (const [i, s] of (p?.satirlar ?? []).entries()) {
    const ad = `${s?.tablo}/${s?.anahtar}.${s?.hucre}`
    const t = TABLOLAR[s?.tablo]
    if (!t) { h.push(`satır ${i}: tablo "${s?.tablo}" bu programda yazılamaz`); continue }
    if (!t.anahtarBicimi.test(String(s.anahtar ?? ''))) h.push(`${ad}: anahtar biçimi geçersiz`)
    const hc = hucreAyir(s.hucre)
    if (!hc || !t.kolonlar.includes(hc.kolon)) { h.push(`${ad}: hücre bu tabloda yazılamaz (izinli kolonlar: ${t.kolonlar.join(', ')})`); continue }
    if (hc.alan && TABLOLAR[s.tablo].bilesik) { h.push(`${ad}: ${s.tablo} kolonları bütün olarak yazılır (alt alan "${hc.alan}" yazılamaz)`); continue }
    const kural = kurallar[`${s.tablo}.${s.hucre}`]
    if (!kural) { h.push(`${ad}: alan_kurallari içinde "${s.tablo}.${s.hucre}" kuralı yok`); continue }
    if (!('beklenen_eski' in s)) h.push(`${ad}: beklenen_eski yazılmamış (boş hücre için açıkça null)`)
    if (kural.tur === 'sayi') {
      if (typeof s.yeni !== 'number' || !Number.isFinite(s.yeni)) h.push(`${ad}: sayı olmalı (${JSON.stringify(s.yeni)})`)
      else if ((kural.min != null && s.yeni < kural.min) || (kural.max != null && s.yeni > kural.max)) h.push(`${ad}: ${s.yeni} izinli aralık [${kural.min}, ${kural.max}] dışında`)
    } else if (kural.tur === 'metin') {
      if (typeof s.yeni !== 'string' || !s.yeni || s.yeni.trim() !== s.yeni) h.push(`${ad}: dolu, kırpılmış metin olmalı`)
      else if (kural.secenek && !kural.secenek.includes(s.yeni)) h.push(`${ad}: izinli değerlerden değil (${kural.secenek.join(', ')})`)
    } else if (kural.tur === 'dizi') {
      // KTL-306 D1b: eğri noktaları [x, y]; en az min_nokta (varsayılan 3) nokta, sonlu sayılar, x kesin artan, negatif yok (katalog_yukle yalnız çift ve artan x'i denetler)
      const en = kural.min_nokta ?? 3
      const gecerli = Array.isArray(s.yeni) && s.yeni.length >= en && s.yeni.every((n) => Array.isArray(n) && n.length === 2 && n.every((v) => typeof v === 'number' && Number.isFinite(v)))
      if (!gecerli) h.push(`${ad}: en az ${en} noktalı, [x, y] sayı çiftlerinden oluşan dizi olmalı`)
      else {
        if (!s.yeni.every((n, k) => k === 0 || n[0] > s.yeni[k - 1][0])) h.push(`${ad}: x değerleri kesin artan olmalı`)
        if (s.yeni.some((n) => n[0] < 0 || n[1] < 0)) h.push(`${ad}: negatif değer var`)
      }
    } else if (kural.tur === 'nesne') {
      if (!s.yeni || typeof s.yeni !== 'object') h.push(`${ad}: nesne olmalı`)
    } else h.push(`${ad}: kural türü bilinmiyor (${kural.tur})`)
    if (bos(s.kaynak) || String(s.kaynak).length < 10) h.push(`${ad}: kaynak (belge, sayfa) yazılmamış`)
    if (bos(s.alinti)) h.push(`${ad}: alıntı (kaynaktaki ham değer) yok`)
    if (kural.dogrulama === 'sayi-katalog-metninde' && !katalogSayilari(s.katalog_metni).some((n) => Math.abs(n - s.yeni) < 1e-9)) h.push(`${ad}: ${s.yeni} katalog metnindeki sayılar arasında değil (${s.katalog_metni})`)
    if (gorulen.has(ad)) h.push(`${ad}: iki kez`)
    gorulen.add(ad)
    sayim[`${s.tablo}.${s.hucre}`] = (sayim[`${s.tablo}.${s.hucre}`] ?? 0) + 1
    hedefler.add(`${s.tablo}/${s.anahtar}`)
  }
  if (!gorulen.size) h.push('paket boş')
  const bs = p?.beklenen_sayim
  if (!bs || typeof bs !== 'object') h.push('beklenen_sayim yok (onaylı hücre sayımı zorunlu)')
  else {
    for (const k of new Set([...Object.keys(bs), ...Object.keys(sayim)])) if ((sayim[k] ?? 0) !== bs[k]) h.push(`${k}: ${sayim[k] ?? 0} değer, onaylı sayım ${bs[k] ?? 0}`)
  }
  if (hedefler.size !== p?.beklenen_hedef) h.push(`hedef (tablo/anahtar) sayısı ${hedefler.size}, onaylı ${p?.beklenen_hedef}`)
  return h
}

/** Canlı kolon değeri ↔ satır. Yalnız BOŞ (ya da beklenen eski değerdeki) hücreye yazılır; başka dolu değer ezilmez. */
export function hucreKarari(kolonDegeri, satir) {
  const { alan } = hucreAyir(satir.hucre)
  const mevcut = alan ? nesne(kolonDegeri)[alan] : kolonDegeri
  if (degerEsit(mevcut, satir.yeni)) return { durum: 'zaten-yeni', onceki: mevcut ?? null }
  const uygun = satir.beklenen_eski === null ? bos(mevcut) : degerEsit(mevcut, satir.beklenen_eski)
  if (!uygun) return { durum: 'dolu-farkli', onceki: mevcut ?? null }
  return { durum: 'yazilacak', onceki: mevcut ?? null, yeniKolon: alan ? { ...nesne(kolonDegeri), [alan]: satir.yeni } : satir.yeni }
}

/** Geri alma: yazılan değer yerindeyse beklenen eski değere (boşsa alanı çıkararak / kolonu null yaparak) döner; değişmişse dokunulmaz. */
export function hucreGeriAl(kolonDegeri, satir) {
  const { alan } = hucreAyir(satir.hucre)
  const mevcut = alan ? nesne(kolonDegeri)[alan] : kolonDegeri
  if (!degerEsit(mevcut, satir.yeni)) return { durum: 'atla' }
  if (alan) {
    const { [alan]: _cikan, ...kalan } = nesne(kolonDegeri)
    return { durum: 'geri', yeniKolon: satir.beklenen_eski === null ? kalan : { ...kalan, [alan]: satir.beklenen_eski } }
  }
  return { durum: 'geri', yeniKolon: satir.beklenen_eski }
}

/** Kuru koşu RPC yanıtı denetimi (yalnız güncelleme, yalnız izinli kolon). */
export function rpcDenetle(rapor, adet, { izinli }) {
  const h = []
  const o = rapor?.ozet ?? {}
  if (!rapor?.ok || o.hata) {
    for (const s of rapor?.satirlar ?? []) if (s.hatalar?.length) h.push(`satır ${s.sira}: ${s.hatalar.join('; ')}`)
    if (!h.length) h.push(`rapor başarısız: ${JSON.stringify(o)}`)
  }
  if (o.toplam !== adet) h.push(`satır sayısı ${o.toplam}, beklenen ${adet}`)
  if (o.sil) h.push(`${o.sil} satır siliniyor`)
  if (o.ekle) h.push(`${o.ekle} satır ekleniyor (yalnız güncelleme beklenir)`)
  // KTL-306 D1b denetim bulgusu: panel kaynaklı ebeveynin satırı RPC'de sessizce 'atlandi' olur (hata değil); kuru koşu yalancı yeşil vermesin
  if (o.atlandi) h.push(`${o.atlandi} satır atlanıyor (katalog_yukle yazmayacak: ebeveyn model panel kaynaklı olabilir)`)
  for (const s of rapor?.satirlar ?? []) {
    const fazla = Object.keys(s.fark ?? {}).filter((k) => !izinli.includes(k))
    if (fazla.length) h.push(`satır ${s.sira}: hedef dışı kolon değişiyor: ${fazla.join(', ')}`)
  }
  return h
}
