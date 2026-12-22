#!/usr/bin/env node
/**
 * KTL-175: Lineo Quiet (AC, 12 model: 3 kademe Min / Orta / Maks) ve Quiet ES (EC, 7 model: 4 kademe 4 V / 6 V / 8 V / 10 V)
 * hız kademelerini katalog_model_kademe'ye yazar (toplam 64 satır): kademe başına güç, akım, devir, debi, basınç ve ses (Lw ve Lp:
 * emiş, üfleme, gövde). T'li AC modelleri (VRT-17190..17194) kardeş modelle aynı basılı satırı paylaşır. Kaynak: Vortice LINEO range kataloğu s.12 ve s.18 (lineo-quiet-kademe-veri.json,
 * kaynak dizini metninden çıkarıldı, sayfa görüntüsüyle karşılaştırıldı). Başka tabloya ve başka kolona dokunmaz.
 *
 * Basılı tablonun kendi içinde tutarsız hücreleri (hız arttıkça artmayan devir/debi, mmH2O ile uyuşmayan Pa) YAZILMAZ; alan boş kalır
 * ve veri dosyasındaki `kaynakHatalari` listesinde durur. Düzeltme kararı verilmez.
 *
 * Tek yazım yolu `katalog_yukle` RPC'sidir (karar 413). Varsayılan KURU KOŞU; `--yaz` olmadan satır yazılmaz.
 * Yazımdan önce mevcut kademe satırlarının yedeği yazılır. Geri alma: `--geri-al <yedek.json> --yaz`: var olan 19 satır eski
 * (boş) değerine döner, yeni açılan satırlar `durum = arsiv` olur (satır silme veritabanında engelli; arşiv satırı vitrinde görünmez).
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/icerik-hatti/katalog-lineo-quiet-kademe.mjs --kiraci <uuid> --cikti <dizin> [--yaz] [--geri-al <yedek.json>]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const BURASI = dirname(fileURLToPath(import.meta.url))
export const TABLO = 'katalog_model_kademe'
/** Yazılan kolonlar (iş anahtarı model_id + kademe_no dışında). */
export const KOLONLAR = ['etiket_tr', 'etiket_en', 'guc_w', 'akim_a', 'devir_dk', 'debi_m3h', 'basinc_pa', 'ses_lp_dba', 'ses_lw', 'ses_lp', 'egri_pq', 'egri_pw', 'basinc_turu', 'kalite', 'kaynak', 'durum']
/** Eğriye ait kolonlar: canlıda tek eğri `kademe_no = 1` satırında durur ve en yüksek hıza (Quiet: Maks, Quiet ES: 10 V) aittir; paket onu son kademe satırına (3. ya da 4.) taşır. */
const EGRI = ['egri_pq', 'egri_pw', 'basinc_turu', 'kalite']

export const veriOku = (yol = join(BURASI, 'lineo-quiet-kademe-veri.json')) => JSON.parse(readFileSync(yol, 'utf8'))

/**
 * Pakete girecek satırlar. `modelKimlikleri`: sku → katalog_model.id. Kaynakta boş kalan alan (null) pakette de yoktur.
 * ses_lp_dba = kademenin en yüksek Lp'si (emiş, üfleme, gövde arasından en büyüğü): prototipin ürün sayfası kapağı
 * (templates/urun/Urun.dc.html, `lpMax`) aynı kuralla "ilk kademe – son kademe" aralığını yazar; site min–max'ı bu kolondan alır.
 *
 * EĞRİ TAŞIMASI: canlıda her modelin tek eğrisi `kademe_no = 1` satırındadır; eğrinin son noktası 10 V debisine denk gelir
 * (VRT-17178: 368 ↔ 370 m³/h; VRT-17169: 2623 ↔ 2560 m³/h), yani en düşük hızın değil en yüksek hızın eğrisidir. Kademe numaraları artan hız
 * sırasıyla (1 = en düşük … son = en yüksek) kurulduğu için eğri son kademe satırına yazılır, 1. satırdan silinir; eğrinin eski kaynağı `kaynak.egri_kaynak`ta kalır.
 * `mevcut`: canlıdaki kademe satırları (model_id, kademe_no, eğri kolonları, kaynak).
 */
export function satirlariKur(veri, modelKimlikleri, mevcut = []) {
  const eksik = Object.keys(veri.modeller).filter((sku) => !modelKimlikleri[sku])
  if (eksik.length) throw new Error(`canlıda olmayan model: ${eksik.join(', ')}`)
  const kaynak = { tur: 'kitapcik_tablo', ref: veri.kaynak.belge, pdf_hash: veri.kaynak.pdf_hash }
  const eskiEgri = new Map(mevcut.filter((s) => s.kademe_no === 1 && s.egri_pq).map((s) => [s.model_id, s]))
  return Object.entries(veri.modeller).flatMap(([sku, m]) => m.kademe.map((k) => {
    const id = modelKimlikleri[sku]
    const eski = eskiEgri.get(id)
    const s = {
      model_id: id, kademe_no: k.kademe_no, etiket_tr: k.etiket, etiket_en: k.etiket_en ?? k.etiket,
      ses_lp_dba: Math.max(k.ses_lp.emis, k.ses_lp.ufleme, k.ses_lp.govde), ses_lw: k.ses_lw, ses_lp: k.ses_lp, kaynak, durum: 'yayinda',
    }
    for (const a of ['guc_w', 'akim_a', 'devir_dk', 'debi_m3h', 'basinc_pa']) if (k[a] !== null && k[a] !== undefined) s[a] = k[a]
    if (eski && k.kademe_no === 1) for (const a of EGRI) s[a] = null
    if (eski && k.kademe_no === m.kademe.length) {
      for (const a of EGRI) s[a] = eski[a] ?? null
      s.kaynak = { ...kaynak, egri_kaynak: eski.kaynak }
    }
    // Yeniden koşuda eğri zaten son kademe satırındadır: satırın kaynağı olduğu gibi kalır (idempotent).
    const yerlesik = mevcut.find((x) => x.model_id === id && x.kademe_no === m.kademe.length && x.egri_pq)
    if (!eski && yerlesik && k.kademe_no === m.kademe.length) s.kaynak = yerlesik.kaynak
    return s
  }))
}

const anahtar = (s) => `${s.model_id}#${s.kademe_no}`

/** Geri alma satırları: var olan satır yedekteki değerine, yeni satır arşive. `mevcut` yazımdan ÖNCEKİ satırlardır. */
export function geriAlmaSatirlari(hedef, yedekSatirlar) {
  const eski = new Map(yedekSatirlar.map((s) => [anahtar(s), s]))
  return hedef.map((h) => {
    const e = eski.get(anahtar(h))
    if (!e) return { model_id: h.model_id, kademe_no: h.kademe_no, kaynak: h.kaynak, durum: 'arsiv' }
    return { model_id: h.model_id, kademe_no: h.kademe_no, ...Object.fromEntries(KOLONLAR.map((k) => [k, e[k] ?? null])) }
  })
}

/** Kuru koşu raporu beklenen biçimde mi: yalnız paketteki satırlar, 0 hata, silme yok, hedef dışı kolon yok. */
export function raporDenetle(rapor, adet, mevcutAdet) {
  const h = []
  const o = rapor.ozet ?? {}
  if (!rapor.ok || o.hata) {
    for (const s of rapor.satirlar ?? []) if (s.hatalar?.length) h.push(`satır ${s.sira}: ${s.hatalar.join('; ')}`)
    if (!h.length) h.push(`rapor başarısız: ${JSON.stringify(o)}`)
  }
  if (o.toplam !== adet) h.push(`satır sayısı ${o.toplam}, beklenen ${adet}`)
  if (o.sil) h.push(`${o.sil} satır siliniyor`)
  if (o.ekle !== undefined && o.ekle > adet - mevcutAdet) h.push(`${o.ekle} satır ekleniyor, beklenen en çok ${adet - mevcutAdet}`)
  const izinli = new Set(KOLONLAR)
  for (const s of rapor.satirlar ?? []) {
    const fazla = Object.keys(s.fark ?? {}).filter((k) => !izinli.has(k) && k !== 'model_id' && k !== 'kademe_no')
    if (fazla.length) h.push(`satır ${s.sira}: hedef dışı kolon değişiyor: ${fazla.join(', ')}`)
  }
  return h
}

/** Yazım sonrası: yazılmayan satırlar ve yazılan satırların dışındaki kolonlar değişmemiş olmalı. */
export function sonDenetim(once, sonra, hedef) {
  const h = []
  const yeni = new Map(sonra.map((s) => [anahtar(s), s]))
  const hedefAnahtar = new Set(hedef.map(anahtar))
  for (const e of once) {
    const y = yeni.get(anahtar(e))
    if (!y) { h.push(`${anahtar(e)}: satır yok`); continue }
    if (hedefAnahtar.has(anahtar(e))) continue
    for (const k of Object.keys(e)) if (k !== 'updated_at' && JSON.stringify(e[k]) !== JSON.stringify(y[k])) h.push(`${anahtar(e)}: beklenmeyen değişiklik (${k})`)
  }
  for (const t of hedef) {
    const y = yeni.get(anahtar(t))
    if (!y) { h.push(`${anahtar(t)}: yazılmamış`); continue }
    for (const k of KOLONLAR) if (k in t && JSON.stringify(y[k]) !== JSON.stringify(t[k])) h.push(`${anahtar(t)}: ${k} istenen değerde değil`)
  }
  return h
}

const DEGERLI = ['kiraci', 'cikti', 'geri-al', 'veri']

export function argumanlar(argv) {
  const a = { yaz: false }
  for (let i = 0; i < argv.length; i++) {
    const ad = argv[i].startsWith('--') ? argv[i].slice(2) : null
    if (ad === 'yaz') { a.yaz = true; continue }
    if (!ad || !DEGERLI.includes(ad)) throw new Error(`bilinmeyen argüman: ${argv[i]}`)
    const deger = argv[++i]
    if (!deger || deger.startsWith('--')) throw new Error(`--${ad} değer ister`)
    a[ad] = deger
  }
  return a
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  const { kiraci, cikti, yaz } = a
  if (!kiraci || !cikti) throw new Error('Kullanım: --kiraci <uuid> --cikti <dizin> [--yaz] [--geri-al <yedek.json>]')
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const anahtarSr = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtarSr) throw new Error('SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const baslik = { apikey: anahtarSr, Authorization: `Bearer ${anahtarSr}`, 'Content-Type': 'application/json' }
  const istek = async (yol, secenek = {}) => {
    const r = await fetch(`${url}/rest/v1/${yol}`, { ...secenek, headers: baslik, signal: AbortSignal.timeout(20000) })
    const g = await r.json().catch(() => null)
    if (!r.ok) throw new Error(`${yol.split('?')[0]}: HTTP ${r.status} ${g?.message ?? ''} ${g?.details ?? ''}`)
    return g
  }
  const yukle = (satirlar, kuru) => istek('rpc/katalog_yukle', {
    method: 'POST',
    body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: TABLO, p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
  })
  const veri = veriOku(a.veri)
  const skular = Object.keys(veri.modeller)
  const modeller = await istek(`katalog_model?select=id,sku,durum&tenant_id=eq.${encodeURIComponent(kiraci)}&sku=in.(${skular.join(',')})`)
  const kimlik = Object.fromEntries(modeller.map((m) => [m.sku, m.id]))
  const yayinda = modeller.filter((m) => m.durum !== 'yayinda').map((m) => m.sku)
  if (yayinda.length) throw new Error(`model yayında değil: ${yayinda.join(', ')}`)
  const ids = modeller.map((m) => m.id).join(',')
  const oku = () => istek(`${TABLO}?select=*&tenant_id=eq.${encodeURIComponent(kiraci)}&model_id=in.(${ids})&order=model_id,kademe_no`)
  const once = await oku()
  const hedefIleri = satirlariKur(veri, kimlik, once)
  const geriAl = a['geri-al']
  let hedef = hedefIleri
  if (geriAl) {
    const y = JSON.parse(readFileSync(geriAl, 'utf8'))
    if (y.tablo !== TABLO || y.kiraci !== kiraci || !Array.isArray(y.satirlar)) throw new Error('yedek dosyası bu iş ya da kiracı için değil')
    hedef = geriAlmaSatirlari(hedefIleri, y.satirlar)
  }
  const mevcutAnahtar = new Set(once.map(anahtar))
  const mevcutAdet = hedef.filter((s) => mevcutAnahtar.has(anahtar(s))).length

  console.log(`${geriAl ? 'GERİ ALMA' : 'HEDEF'}: ${TABLO} · ${hedef.length} satır (${mevcutAdet} güncelleme, ${hedef.length - mevcutAdet} yeni) · ${yaz ? 'YAZIM' : 'KURU KOŞU'}`)
  const kuru = await yukle(hedef, true)
  console.log(`RPC kuru koşu: ${JSON.stringify(kuru.ozet)}`)
  const sorun = raporDenetle(kuru, hedef.length, mevcutAdet)
  if (sorun.length) throw new Error(`KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
  if (!yaz) return console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.')
  if (kuru.ozet.degismez === hedef.length) return console.log('Hedef değerler zaten canlıda; yedek alınmadı, hiçbir şey yazılmadı.')

  mkdirSync(cikti, { recursive: true })
  const damga = new Date().toISOString().replace(/[:.]/g, '-')
  const yedekDosyasi = join(cikti, `yedek-${TABLO}-${damga}.json`)
  if (!geriAl) writeFileSync(yedekDosyasi, JSON.stringify({ tablo: TABLO, kiraci, satirlar: once.map((s) => ({ model_id: s.model_id, kademe_no: s.kademe_no, ...Object.fromEntries(KOLONLAR.map((k) => [k, s[k]])) })) }, null, 1))
  console.log(geriAl ? 'Geri alma: yedek yeniden yazılmadı.' : `Yedek: ${yedekDosyasi}`)
  let r
  let son
  try {
    r = await yukle(hedef, false)
    writeFileSync(join(cikti, `yazim-${TABLO}-${damga}.json`), JSON.stringify(r, null, 1))
    son = sonDenetim(once, await oku(), hedef)
  } catch (e) {
    throw new Error(`${e.message}\nDİKKAT: satırlar YAZILMIŞ OLABİLİR. Önce --yaz olmadan yeniden koşup canlı durumu okuyun. Geri alma yedeği: ${yedekDosyasi}`)
  }
  if (son.length) throw new Error(`YAZILDI ama son denetim uyarıyor (yedek: ${yedekDosyasi})\n  ${son.join('\n  ')}`)
  console.log(`YAZILDI ve doğrulandı: ${JSON.stringify(r.ozet)}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => { console.error(e.message); process.exit(1) })
}
