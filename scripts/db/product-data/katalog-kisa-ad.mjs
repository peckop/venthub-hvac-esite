#!/usr/bin/env node
/**
 * OPS-ONAY-NO: 814
 * OPS-ONAY-MANIFEST-SHA256: e2f878aa45b0e693946ef10ca91d39c3b08dc49718426e1a855fd4ebb9671268
 * KTL-194: `katalog_aile.kisa_ad_tr` / `kisa_ad_en` kolonlarını prototipin kısa seri adlarıyla doldurur, YALNIZ BOŞ alana.
 * Kaynak: `katalog-kisa-ad-manifest.json` (prototip kart-dili-veri seri[].kisa / kisaEn; anahtar = katalog_aile.kod). Prototipte olmayan seri
 * uydurulmaz, raporda listelenir. Dolu alan (aynı ya da farklı değer) EZİLMEZ; farklıysa raporlanır. Başka kolona dokunmaz.
 * Tek yazım yolu `katalog_yukle` RPC'sidir (karar 413). Varsayılan KURU KOŞU; `--apply` yalnız OPS penceresinde, Recep "yaz" dedikten
 * sonra ve `_ops-onay.mjs` kapısından geçerek koşulur (bu pencere koşmaz).
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/katalog-kisa-ad.mjs --kiraci <uuid> --cikti <dizin> [--apply] [--rollback <yedek.json>] [--beklenen-ozet <sha256>]
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { betikIsNo, onayDurumu } from './_ops-onay.mjs'
import { atlandiDurdur, atlandiHatalari } from './atlandi-denetimi.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
export const TABLO = 'katalog_aile'
export const KOLONLAR = ['kisa_ad_tr', 'kisa_ad_en']
/** Yazılı onayın (OPS-ONAY-NO) geçtiği tek kiracı; başka kiracıya yazım yalnız anahtar yoluyla olur. */
export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'

export const veriOku = (yol = join(BURASI, 'katalog-kisa-ad-manifest.json')) => JSON.parse(readFileSync(yol, 'utf8'))

const bos = (v) => v === null || v === undefined || (typeof v === 'string' && !v.trim())

/** Manifest biçimi: her seri için tr ve en dolu, tek satırlık, 40 karakteri geçmeyen metin. Bozuksa hata listesi döner. */
export function manifestDenetle(m) {
  const h = []
  const s = m?.seriler
  if (!s || typeof s !== 'object' || !Object.keys(s).length) return ['seriler: dolu nesne olmalı']
  for (const [kod, v] of Object.entries(s)) {
    for (const d of ['tr', 'en']) {
      if (typeof v?.[d] !== 'string' || !v[d].trim()) h.push(`${kod}.${d}: dolu metin olmalı`)
      else if (v[d] !== v[d].trim() || /[\r\n]/.test(v[d]) || v[d].length > 40) h.push(`${kod}.${d}: kırpılmış, tek satır, en çok 40 karakter olmalı`)
    }
  }
  return h
}

/**
 * Canlı satırlar ve manifestten plan. Boş alan → yaz; dolu aynı → değişmez; dolu farklı → çakışma (YAZILMAZ).
 * Bir seride iki kolondan yalnız boş olan(lar) pakete girer; tam teknik değil yalnız bu iki kolon gönderilir.
 * @param {{kod: string, kisa_ad_tr?: string|null, kisa_ad_en?: string|null}[]} canli
 */
export function planKur(canli, manifest) {
  const satirlar = []
  const degismez = []
  const cakisma = []
  const canlidaYok = []
  const kodlar = new Set(canli.map((c) => c.kod))
  for (const kod of Object.keys(manifest.seriler)) if (!kodlar.has(kod)) canlidaYok.push(kod)
  for (const c of canli) {
    const m = manifest.seriler[c.kod]
    if (!m) continue
    const satir = { kod: c.kod }
    let yaziliyor = false
    for (const [kolon, dil] of [['kisa_ad_tr', 'tr'], ['kisa_ad_en', 'en']]) {
      if (bos(c[kolon])) { satir[kolon] = m[dil]; yaziliyor = true } else if (c[kolon] === m[dil]) degismez.push(`${c.kod}.${kolon}`)
      else cakisma.push({ kod: c.kod, kolon, canli: c[kolon], manifest: m[dil] })
    }
    if (yaziliyor) satirlar.push(satir)
  }
  const manifestDisi = canli.filter((c) => !manifest.seriler[c.kod] && bos(c.kisa_ad_tr) && bos(c.kisa_ad_en)).map((c) => c.kod)
  return { satirlar, degismez, cakisma, canlidaYok, manifestDisi }
}

/** Kuru koşu raporu: yalnız güncelleme, 0 hata, silme/ekleme yok, hedef dışı kolon yok. */
export function raporDenetle(rapor, adet) {
  const h = []
  const o = rapor.ozet ?? {}
  if (!rapor.ok || o.hata) {
    for (const s of rapor.satirlar ?? []) if (s.hatalar?.length) h.push(`satır ${s.sira}: ${s.hatalar.join('; ')}`)
    if (!h.length) h.push(`rapor başarısız: ${JSON.stringify(o)}`)
  }
  if (o.toplam !== adet) h.push(`satır sayısı ${o.toplam}, beklenen ${adet}`)
  h.push(...atlandiHatalari(o))
  if (o.sil) h.push(`${o.sil} satır siliniyor`)
  if (o.ekle) h.push(`${o.ekle} satır ekleniyor (yalnız güncelleme beklenir)`)
  for (const s of rapor.satirlar ?? []) {
    const fazla = Object.keys(s.fark ?? {}).filter((k) => !KOLONLAR.includes(k) && k !== 'kod')
    if (fazla.length) h.push(`satır ${s.sira}: hedef dışı kolon değişiyor: ${fazla.join(', ')}`)
  }
  return h
}

const BETIK = fileURLToPath(import.meta.url)
const MANIFEST_YOLU = join(BURASI, 'katalog-kisa-ad-manifest.json')
const ozet = (x) => createHash('sha256').update(x).digest('hex')
/** Manifest özeti satır sonundan bağımsız (CRLF → LF), başlıktaki OPS-ONAY-MANIFEST-SHA256 ile aynı hesap. */
export const manifestOzeti = (yol = MANIFEST_YOLU) => ozet(readFileSync(yol, 'utf8').replace(/\r\n/g, '\n'))

/**
 * Yazım onayı yazımın yapıldığı işlevde aranır; kuru koşu onay istemez. Yazılı onay yolunda (OPS-804) onay ONAYLI PAKETE bağlanır:
 * diskteki sabit manifestin özeti başlıktaki OPS-ONAY-MANIFEST-SHA256 ile aynı olmalı; geri almada yedek bu manifestin yazımından
 * olmalı, yazılan değerler manifesttekiyle aynı ve önceki değerler boş olmalı (paket yalnız boş alana yazar).
 * `--beklenen-ozet <sha256>` --apply/--rollback için ZORUNLU (OPS, karttaki özetle koşar): diskteki manifestin özeti bununla aynı olmalı; yoksa ya da farklıysa iki onay yolunda da durur.
 * @param {{ apply?: boolean, rollback?: string, kiraci?: string, beklenenOzet?: string }} a
 * @param {Record<string, string | undefined>} [env]
 * @param {string} [manifestYolu]
 */
export function yazimOnayi(a, env = process.env, manifestYolu = MANIFEST_YOLU) {
  if (!a.apply && !a.rollback) return
  // ZORUNLU (OPS kararı 22 Aralık): özet verilmeden --apply/--rollback koşmaz; kuru koşu özet istemez
  if (a.beklenenOzet === undefined) throw new Error('YAZIM ONAYI YOK (--beklenen-ozet <sha256> zorunlu: OPS kartta onaylanan manifest özetini verir)')
  if (a.beklenenOzet !== manifestOzeti(manifestYolu)) {
    throw new Error('YAZIM ONAYI YOK (verilen --beklenen-ozet diskteki manifestin özetiyle eşleşmiyor: onaylanan paket değil)')
  }
  const d = onayDurumu([a.rollback ? '--rollback' : '--apply'], env, undefined, { isNo: betikIsNo(BETIK) })
  if (!d.izin) throw new Error(`YAZIM ONAYI YOK (${d.sebep}): canlı yazım yalnız OPS penceresinde, Recep "yaz" dedikten sonra koşulur`)
  if (d.yol === 'anahtar') return
  if (a.kiraci !== ONAYLI_KIRACI) throw new Error(`YAZIM ONAYI YOK (yazılı onay yalnız onaylı kiracı için geçer: ${ONAYLI_KIRACI})`)
  const beklenen = /^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(readFileSync(BETIK, 'utf8'))?.[1]
  if (!beklenen || beklenen !== manifestOzeti(manifestYolu)) {
    throw new Error('YAZIM ONAYI YOK (manifest onaylı pakette değil: diskteki katalog-kisa-ad-manifest.json özeti başlıktaki OPS-ONAY-MANIFEST-SHA256 ile eşleşmiyor; yeni içerik yeni onay ister)')
  }
  const manifest = JSON.parse(readFileSync(manifestYolu, 'utf8'))
  const ihlal = manifestDenetle(manifest)
  if (ihlal.length) throw new Error(`YAZIM ONAYI YOK (manifest ihlali: ${ihlal.join('; ')})`)
  if (a.rollback) {
    const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
    if (y.manifestSha256 !== beklenen) throw new Error('YAZIM ONAYI YOK (yedek bu manifestin yazımından değil)')
    for (const s of y.yazilan ?? []) {
      const m = manifest.seriler[s.kod]
      if (!m) throw new Error(`YAZIM ONAYI YOK (yedekteki ${s.kod} manifestte yok)`)
      const onceki = (y.satirlar ?? []).find((x) => x.kod === s.kod)
      for (const [kolon, dil] of [['kisa_ad_tr', 'tr'], ['kisa_ad_en', 'en']]) {
        if (!(kolon in s)) continue
        if (s[kolon] !== m[dil]) throw new Error(`YAZIM ONAYI YOK (yedekteki ${s.kod}.${kolon} değeri manifestteki değerle eşleşmiyor)`)
        if (!bos(onceki?.[kolon])) throw new Error(`YAZIM ONAYI YOK (yedekteki ${s.kod}.${kolon} önceki değeri boş değil: bu paket yalnız boş alana yazar)`)
      }
    }
  }
}

const DEGERLI = ['kiraci', 'cikti', 'rollback', 'beklenen-ozet']
export function argumanlar(argv) {
  const a = { apply: false }
  for (let i = 0; i < argv.length; i++) {
    const ad = argv[i].startsWith('--') ? argv[i].slice(2) : null
    if (ad === 'apply') { a.apply = true; continue }
    if (!ad || !DEGERLI.includes(ad)) throw new Error(`bilinmeyen argüman: ${argv[i]}`)
    const deger = argv[++i]
    if (!deger || deger.startsWith('--')) throw new Error(`--${ad} değer ister`)
    a[ad === 'beklenen-ozet' ? 'beklenenOzet' : ad] = deger
  }
  return a
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  const { kiraci, cikti, apply } = a
  if (!kiraci || !cikti) throw new Error('Kullanım: --kiraci <uuid> --cikti <dizin> [--apply] [--rollback <yedek.json>]')
  yazimOnayi(a)
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) throw new Error('SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const baslik = { apikey: anahtar, Authorization: `Bearer ${anahtar}`, 'Content-Type': 'application/json' }
  const istek = async (yol, secenek = {}) => {
    const r = await fetch(`${url}/rest/v1/${yol}`, { ...secenek, headers: baslik, signal: AbortSignal.timeout(20000) })
    const g = await r.json().catch(() => null)
    if (!r.ok) throw new Error(`${yol.split('?')[0]}: HTTP ${r.status} ${g?.message ?? ''}`)
    return g
  }
  const yukle = (satirlar, kuru) => istek('rpc/katalog_yukle', {
    method: 'POST',
    body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: TABLO, p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
  })
  const oku = () => istek(`${TABLO}?select=id,kod,${KOLONLAR.join(',')}&tenant_id=eq.${encodeURIComponent(kiraci)}&limit=1000`)
  const once = await oku()
  const geriAl = a.rollback
  let satirlar
  if (geriAl) {
    const y = JSON.parse(readFileSync(geriAl, 'utf8'))
    if (y.tablo !== TABLO || y.kiraci !== kiraci || !Array.isArray(y.satirlar)) throw new Error('yedek dosyası bu iş ya da kiracı için değil')
    // Geri alma yalnız bu paketin yazdığı alanı çevirir; değer sonradan değiştiyse dokunmaz.
    const imza = new Map(y.yazilan.map((s) => [s.kod, s]))
    satirlar = []
    for (const s of y.satirlar) {
      const yazilan = imza.get(s.kod)
      const simdi = once.find((x) => x.kod === s.kod)
      if (!yazilan || !simdi) continue
      const satir = { kod: s.kod }
      for (const k of KOLONLAR) if (k in yazilan && simdi[k] === yazilan[k]) satir[k] = s[k] ?? null
      if (Object.keys(satir).length > 1) satirlar.push(satir)
    }
  } else {
    const manifest = veriOku()
    const bozuk = manifestDenetle(manifest)
    if (bozuk.length) throw new Error(`manifest bozuk:\n  ${bozuk.join('\n  ')}`)
    const p = planKur(once, manifest)
    satirlar = p.satirlar
    console.log(`PLAN: ${p.satirlar.length} seri yazılacak · ${p.degismez.length} alan zaten aynı · ${p.cakisma.length} dolu-farklı (yazılmaz) · manifestte olup canlıda olmayan ${p.canlidaYok.length} · prototipte kısa adı olmayan ${p.manifestDisi.length}`)
    if (p.cakisma.length) console.log(`ÇAKIŞMA (dolu alan ezilmez):\n  ${p.cakisma.map((c) => `${c.kod}.${c.kolon}: canlı "${c.canli}" ≠ manifest "${c.manifest}"`).join('\n  ')}`)
    if (p.canlidaYok.length) console.log(`CANLIDA YOK: ${p.canlidaYok.join(', ')}`)
    if (p.manifestDisi.length) console.log(`PROTOTİPTE KISA AD YOK (uydurulmadı): ${p.manifestDisi.join(', ')}`)
  }
  console.log(`${geriAl ? 'GERİ ALMA' : 'HEDEF'}: ${TABLO} · ${satirlar.length} satır · ${apply || geriAl ? 'YAZIM' : 'KURU KOŞU'}`)
  if (!satirlar.length) return console.log('Yazılacak satır yok.')
  const kuru = await yukle(satirlar, true)
  console.log(`RPC kuru koşu: ${JSON.stringify(kuru.ozet)}`)
  const sorun = raporDenetle(kuru, satirlar.length)
  if (sorun.length) throw new Error(`KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
  if (!apply && !geriAl) return console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.')

  mkdirSync(cikti, { recursive: true })
  const damga = new Date().toISOString().replace(/[:.]/g, '-')
  const yedek = join(cikti, `yedek-${TABLO}-kisa-ad-${damga}.json`)
  if (!geriAl) writeFileSync(yedek, JSON.stringify({ tablo: TABLO, kiraci, manifestSha256: manifestOzeti(), satirlar: once.filter((x) => satirlar.some((s) => s.kod === x.kod)), yazilan: satirlar }, null, 1))
  console.log(geriAl ? 'Geri alma: yedek yeniden yazılmadı.' : `Yedek: ${yedek}`)
  const r = await yukle(satirlar, false)
  writeFileSync(join(cikti, `yazim-${TABLO}-kisa-ad-${damga}.json`), JSON.stringify(r, null, 1))
  const sonra = await oku()
  const yanlis = satirlar.filter((s) => KOLONLAR.some((k) => k in s && sonra.find((x) => x.kod === s.kod)?.[k] !== s[k]))
  if (yanlis.length) throw new Error(`YAZILDI ama ${yanlis.length} satır istenen değerde değil (yedek: ${yedek})`)
  atlandiDurdur(r.ozet)
  console.log(`YAZILDI ve doğrulandı: ${JSON.stringify(r.ozet)}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => { console.error(e.message); process.exit(1) })
}
