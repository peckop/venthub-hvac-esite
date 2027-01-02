#!/usr/bin/env node
/**
 * KTL-225 (OPS emri 23 Aralık): seri sırası. `katalog_aile.tur_sira` (tür sayfasındaki seri sırası) ve `katalog_aile.sira` (üst aile ızgarasındaki sıra) prototipin sırasına yazılır.
 * Kural: docs/standards/category-taxonomy-standard.md; kaynak: prototip `assets/veri/katalog-grup-2026-11-24b.json` (tür → seri listesi) ve `assets/icerik/aile/_aileler.json` (üst aile ızgarası).
 * Veri: `veri/katalog-aile-sira.json` ({tur: {kategori kodu: [seri kodları sıralı]}, izgara: {üst aile kodu: [seri kodları sıralı]}}; ölçüm 23 Aralık 2026). Değerler 10, 20, 30… (liste sırası × 10).
 * `tur_sira` yalnız tür listesinde olan seriye yazılır; `sira` yalnız ızgara listesinde olan seriye yazılır; listede olmayan seride ilgili kolon DEĞİŞMEZ (0 kalır).
 * Yazılan kolonlar yalnız `tur_sira` ve `sira` (katalog_aile). Sıra yazıcısı: 20261223110000_katalog_aile_tur_sira.sql (P listesi `sira,tur_sira`). Migration inmeden kuru koşu "MIGRATION YOK" der.
 * UnoPIM'e yazım YOK.
 *
 * OPS-ONAY-NO: 831
 * OPS-ONAY-MANIFEST-SHA256: f1fdd5d722c60d46442e7396c92503bd3c5aa2bd0f7d31f9bbe465ad86def525
 *
 * Tek yazım yolu `katalog_yukle` RPC'sidir (p_tablo katalog_aile, anahtar kod, P kolonları sira ve tur_sira). Varsayılan KURU KOŞU.
 * Yazım: `--yaz --beklenen-ozet <sha256>` + `_ops-onay.mjs` onayı (yalnız OPS penceresinde, Recep "yaz" dedikten sonra). Özet, veri dosyasının (LF'ye normalize) sha256'sıdır.
 * Önceki değer kilidi: seri canlıda yok / yayında değil / üst aile ya da kategori eşleşmiyor / `tur_sira` ya da `sira` ne 0 ne hedef ise HİÇBİRİ yazılmaz (biri paneli kullanmış olabilir).
 * Geri alma: `--geri-al <yedek.json> --yaz --beklenen-ozet <sha256>`; yedek her serinin tam önceki {sira, tur_sira} değeridir; geri alma kilidi: canlı değer yedek ya da hedef olmalı.
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/icerik-hatti/katalog-aile-sira.mjs --kiraci <uuid> --cikti <dizin> [--yaz --beklenen-ozet <sha256>] [--geri-al <yedek.json>]
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { betikIsNo, onayDurumu } from '../db/product-data/_ops-onay.mjs'
import { raporDenetle } from './katalog-vitrin-alanlari.mjs'

export const TABLO = 'katalog_aile'
export const KOLONLAR = ['sira', 'tur_sira']
const BURASI = dirname(fileURLToPath(import.meta.url))
export const VERI_YOLU = join(BURASI, 'veri', 'katalog-aile-sira.json')
const BETIK = fileURLToPath(import.meta.url)

export const sha = (s) => createHash('sha256').update(s).digest('hex')
export const ozet = (yol = VERI_YOLU) => sha(readFileSync(yol, 'utf8').replace(/\r\n/g, '\n'))
export const veriOku = (yol = VERI_YOLU) => JSON.parse(readFileSync(yol, 'utf8'))

/** kod → { tur: kategori kodu | null, tur_sira: n | null, ust: üst aile kodu | null, sira: n | null } (liste sırası × 10). */
export function paket(veri = veriOku()) {
  const p = new Map()
  const al = (kod) => (p.has(kod) ? p.get(kod) : p.set(kod, { tur: null, tur_sira: null, ust: null, sira: null }).get(kod))
  for (const [kat, liste] of Object.entries(veri.tur)) liste.forEach((kod, i) => Object.assign(al(kod), { tur: kat, tur_sira: (i + 1) * 10 }))
  for (const [ust, liste] of Object.entries(veri.izgara)) liste.forEach((kod, i) => Object.assign(al(kod), { ust, sira: (i + 1) * 10 }))
  return p
}

/** Paket iç tutarlılığı: bir seri tek türde ve tek üst ailede; liste boş değil; kod biçimi. */
export function paketDenetle(veri = veriOku()) {
  const h = []
  const gor = (ad, harita) => {
    const sayac = new Map()
    for (const [anahtar, liste] of Object.entries(harita)) {
      if (!liste.length) h.push(`${ad} ${anahtar}: boş liste`)
      if (new Set(liste).size !== liste.length) h.push(`${ad} ${anahtar}: listede tekrar var`)
      for (const kod of liste) {
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(kod)) h.push(`${ad} ${anahtar}: kod biçimi ${kod}`)
        sayac.set(kod, [...(sayac.get(kod) ?? []), anahtar])
      }
    }
    for (const [kod, yerler] of sayac) if (yerler.length > 1) h.push(`${ad}: ${kod} birden çok listede (${yerler.join(', ')})`)
  }
  gor('tur', veri.tur)
  gor('izgara', veri.izgara)
  return h
}

/** Önceki değer kilidi. `uzay`: { aile: katalog_aile satırları (tenant), kategoriKod: id → kod, ustKod: id → kod }. */
export function kilit(aileler, kategoriKod, ustKod, p = paket()) {
  const h = []
  if (aileler.length && !('tur_sira' in aileler[0])) return ['MIGRATION YOK: katalog_aile.tur_sira kolonu canlıda yok (20261223110000_katalog_aile_tur_sira.sql inmeden koşulamaz)']
  for (const [kod, t] of p) {
    const a = aileler.filter((x) => x.kod === kod)
    if (a.length !== 1) { h.push(`${kod}: canlıda ${a.length} satır (tam 1 beklenir)`); continue }
    const s = a[0]
    if (s.durum !== 'yayinda') h.push(`${kod}: durum ${s.durum}, yayında olmalı`)
    if (t.tur !== null && kategoriKod.get(s.kategori_id) !== t.tur) h.push(`${kod}: kategori ${kategoriKod.get(s.kategori_id)}, pakette ${t.tur}`)
    if (t.ust !== null && ustKod.get(s.ust_aile_id) !== t.ust) h.push(`${kod}: üst aile ${ustKod.get(s.ust_aile_id) ?? 'yok'}, pakette ${t.ust}`)
    if (t.tur_sira !== null && s.tur_sira !== 0 && s.tur_sira !== t.tur_sira) h.push(`${kod}: tur_sira ${s.tur_sira} (0 ya da hedef ${t.tur_sira} olmalı; değer değişmiş, yazılmaz)`)
    if (t.sira !== null && s.sira !== 0 && s.sira !== t.sira) h.push(`${kod}: sira ${s.sira} (0 ya da hedef ${t.sira} olmalı; değer değişmiş, yazılmaz)`)
  }
  return h
}

/**
 * RPC'ye giden satırlar: anahtar (kod) + iki kolon. Pakette olmayan kolon canlı değeriyle gider (değişmez). Geri alma: yedekteki değerler.
 * @param {Array<Record<string, any>>} aileler
 * @param {{ satirlar: Array<{ kod: string, sira: number, tur_sira: number }> } | undefined} [yedek]
 */
export function hedefSatirlar(aileler, yedek = undefined, p = paket()) {
  return [...p].map(([kod, t]) => {
    if (yedek) {
      const y = yedek.satirlar.find((s) => s.kod === kod)
      return { kod, sira: y.sira, tur_sira: y.tur_sira }
    }
    const s = aileler.find((x) => x.kod === kod)
    return { kod, sira: t.sira ?? s.sira, tur_sira: t.tur_sira ?? s.tur_sira }
  })
}

export function yazilacaklar(hedefler, aileler) {
  return hedefler.filter((x) => { const s = aileler.find((a) => a.kod === x.kod); return s.sira !== x.sira || s.tur_sira !== x.tur_sira })
}

/** Geri alma kilidi: canlı değer ya yedeğin aynısı (zaten geri alınmış) ya da paket hedefi olmalı. */
export function geriAlmaKilidi(aileler, yedek, p = paket()) {
  const h = []
  for (const [kod, t] of p) {
    const y = yedek.satirlar.find((s) => s.kod === kod)
    const c = aileler.find((s) => s.kod === kod)
    if (!y || !c) { h.push(`${kod}: yedekte ya da canlıda yok`); continue }
    const yedekteMi = c.sira === y.sira && c.tur_sira === y.tur_sira
    const hedefteMi = c.sira === (t.sira ?? y.sira) && c.tur_sira === (t.tur_sira ?? y.tur_sira)
    if (!yedekteMi && !hedefteMi) h.push(`${kod}: canlı sira/tur_sira ne yedek ne paket hedefi (paketten sonra değişmiş; geri alma yazılmaz)`)
  }
  return h
}

export function yedekDenetle(yedek, kiraci, p = paket()) {
  const h = []
  if (yedek.is !== 'ktl225' || yedek.kiraci !== kiraci) h.push('yedek dosyası bu iş ya da kiracı için değil')
  const s = yedek.satirlar ?? []
  if (s.map((x) => x.kod).sort().join() !== [...p.keys()].sort().join()) h.push(`yedek serileri paketin ${p.size} serisiyle aynı değil`)
  for (const x of s) {
    if (Object.keys(x).sort().join() !== 'kod,sira,tur_sira') h.push(`${x.kod}: yedek satırında kod, sira ve tur_sira dışında kolon var`)
    if (!Number.isInteger(x.sira) || !Number.isInteger(x.tur_sira)) h.push(`${x.kod}: yedek değerleri tamsayı değil`)
  }
  return h
}

export function yazimOnayi(a, env = process.env, betikYolu = BETIK) {
  if (!a.yaz) return
  const o = ozet()
  if (!a['beklenen-ozet']) throw new Error('YAZIM ONAYI YOK (--beklenen-ozet <sha256> zorunlu: OPS kartta onaylanan paket özetini verir)')
  if (a['beklenen-ozet'] !== o) throw new Error('YAZIM ONAYI YOK (verilen --beklenen-ozet bu paketin özetiyle eşleşmiyor: onaylanan paket değil)')
  const d = onayDurumu([a['geri-al'] ? '--rollback' : '--apply'], env, undefined, { isNo: betikIsNo(betikYolu) })
  if (!d.izin) throw new Error(`YAZIM ONAYI YOK (${d.sebep}): canlı yazım yalnız OPS penceresinde, Recep "yaz" dedikten sonra koşulur`)
  if (d.yol === 'anahtar') return
  const baslik = /^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*\r?$/m.exec(readFileSync(betikYolu, 'utf8'))?.[1]
  if (!baslik || baslik !== o) throw new Error('YAZIM ONAYI YOK (paket onaylı değil: veri dosyası özeti başlıktaki OPS-ONAY-MANIFEST-SHA256 ile eşleşmiyor; yeni içerik yeni onay ister)')
}

const DEGERLI = ['kiraci', 'cikti', 'geri-al', 'beklenen-ozet']
export function argumanlar(argv) {
  const a = { yaz: false }
  for (let i = 0; i < argv.length; i++) {
    const ad = argv[i].startsWith('--') ? argv[i].slice(2) : null
    if (ad === 'yaz') { a.yaz = true; continue }
    if (!ad || !DEGERLI.includes(ad)) throw new Error(`bilinmeyen argüman: ${argv[i]} (bayrak=değer biçimi yok; değer boşlukla yazılır)`)
    const deger = argv[++i]
    if (!deger || deger.startsWith('--')) throw new Error(`--${ad} değer ister`)
    a[ad] = deger
  }
  return a
}

/** Yazım sonrası: satır sayısı aynı; paket dışı her satır birebir; paket satırlarında yalnız sira, tur_sira (ve updated_at) değişti ve hedefte; `beklenen`: kod → {sira, tur_sira}. */
export function sonDenetim(once, sonra, beklenen) {
  const h = []
  const yeni = new Map(sonra.map((s) => [s.id, s]))
  if (once.length !== sonra.length) h.push(`tablo satır sayısı ${once.length} → ${sonra.length}`)
  for (const e of once) {
    const y = yeni.get(e.id)
    if (!y) { h.push(`${e.kod}: satır yok`); continue }
    const hedef = beklenen.get(e.kod)
    for (const k of Object.keys(e)) {
      if (k === 'updated_at') continue
      if (hedef !== undefined && KOLONLAR.includes(k)) {
        if (y[k] !== hedef[k]) h.push(`${e.kod}: ${k} ${y[k]}, beklenen ${hedef[k]}`)
        continue
      }
      if (JSON.stringify(e[k]) !== JSON.stringify(y[k])) h.push(`${e.kod}: beklenmeyen değişiklik (${k})`)
    }
  }
  return h
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  const { kiraci, cikti, yaz } = a
  const geriAl = a['geri-al']
  if (!kiraci || !cikti) throw new Error('Kullanım: --kiraci <uuid> --cikti <dizin> [--yaz --beklenen-ozet <sha256>] [--geri-al <yedek.json>]')
  const ph = paketDenetle()
  if (ph.length) throw new Error(`PAKET TUTARSIZ\n  ${ph.join('\n  ')}`)
  yazimOnayi(a)
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) throw new Error('SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const baslik = { apikey: anahtar, Authorization: `Bearer ${anahtar}`, 'Content-Type': 'application/json' }
  const istek = async (yol, secenek = {}, ek = {}) => {
    const r = await fetch(`${url}/rest/v1/${yol}`, { ...secenek, headers: { ...baslik, ...ek } })
    const g = await r.json().catch(() => null)
    if (!r.ok) throw new Error(`${yol.split('?')[0]}: HTTP ${r.status} ${g?.message ?? ''} ${g?.details ?? ''}`)
    return g
  }
  /** PostgREST 1000 satır sınırı: sayfalı okuma. */
  const oku = async (tablo, secim = '*') => {
    const hepsi = []
    for (let b = 0; ; b += 1000) {
      const s = await istek(`${tablo}?select=${secim}&tenant_id=eq.${encodeURIComponent(kiraci)}&order=kod`, {}, { Range: `${b}-${b + 999}` })
      hepsi.push(...s)
      if (s.length < 1000) return hepsi
    }
  }
  const yukle = (satirlar, kuru) => istek('rpc/katalog_yukle', {
    method: 'POST',
    body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: TABLO, p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
  })

  const p = paket()
  const yedekGirdi = geriAl ? JSON.parse(readFileSync(geriAl, 'utf8')) : undefined
  if (yedekGirdi) {
    const yh = yedekDenetle(yedekGirdi, kiraci, p)
    if (yh.length) throw new Error(`YEDEK BU PAKETİN YEDEĞİ DEĞİL (geri alma yapılmaz)\n  ${yh.join('\n  ')}`)
  }
  const once = await oku(TABLO)
  const kategoriKod = new Map((await oku('katalog_kategori', 'id,kod')).map((x) => [x.id, x.kod]))
  const ustKod = new Map((await oku('katalog_ust_aile', 'id,kod')).map((x) => [x.id, x.kod]))
  const k = yedekGirdi ? geriAlmaKilidi(once, yedekGirdi, p) : kilit(once, kategoriKod, ustKod, p)
  if (k.length) throw new Error(`${yedekGirdi ? 'GERİ ALMA KİLİDİ' : 'ÖNCEKİ DEĞER KİLİDİ'} (hiçbiri yazılmaz)\n  ${k.join('\n  ')}`)
  console.log(`Paket özeti (OPS-ONAY-MANIFEST-SHA256): ${ozet()}`)

  const hedefler = hedefSatirlar(once, yedekGirdi, p)
  const yazilacak = yazilacaklar(hedefler, once)
  console.log(`${geriAl ? 'GERİ ALMA' : 'HEDEF'}: ${hedefler.length} seri (canlıda farklı: ${yazilacak.length}) · ${yaz ? 'YAZIM' : 'KURU KOŞU'}`)
  const kuru = await yukle(hedefler, true)
  console.log(`RPC kuru koşu: ${JSON.stringify(kuru.ozet)}`)
  const sorun = raporDenetle(kuru, KOLONLAR, hedefler.length)
  if (sorun.length) throw new Error(`KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
  const degisenKolonlar = [...new Set((kuru.satirlar ?? []).flatMap((s) => Object.keys(s.fark ?? {})))].sort()
  console.log(`Kuru koşuda değişen kolonlar: ${degisenKolonlar.join(', ') || '(yok)'}`)
  if (!yaz) return console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.')
  if (!yazilacak.length) return console.log('Hedef değerler zaten canlıda; yedek alınmadı, hiçbir şey yazılmadı.')

  mkdirSync(cikti, { recursive: true })
  const damga = new Date().toISOString().replace(/[:.]/g, '-')
  let yedekDosyasi
  if (geriAl) {
    yedekDosyasi = geriAl
    console.log(`GERİ ALMA: yedek ${geriAl}; yeni yedek alınmaz.`)
  } else if (yazilacak.length < hedefler.length) {
    const ilk = readdirSync(cikti).filter((f) => /^yedek-ktl225-.*\.json$/.test(f)).sort()[0]
    if (!ilk) throw new Error(`KISMİ YAZIM: ${hedefler.length - yazilacak.length} seri zaten hedef durumda ama ${cikti} dizininde ilk yedek (yedek-ktl225-*.json) yok; yeni koşunun durumu yedek sayılmaz, yazılmadı.`)
    yedekDosyasi = join(cikti, ilk)
    console.log(`KISMİ YAZIM TAMAMLANIYOR: yazılacak ${yazilacak.length}/${hedefler.length}; geri alma için İLK yedek kullanılır: ${yedekDosyasi}`)
  } else {
    yedekDosyasi = join(cikti, `yedek-ktl225-${damga}.json`)
    writeFileSync(yedekDosyasi, JSON.stringify({ is: 'ktl225', kiraci, satirlar: [...p.keys()].map((kod) => { const s = once.find((x) => x.kod === kod); return { kod, sira: s.sira, tur_sira: s.tur_sira } }) }, null, 1))
    console.log(`Yedek: ${yedekDosyasi}`)
  }

  let sonuc
  try {
    sonuc = await yukle(yazilacak, false)
    const sonra = await oku(TABLO)
    const son = sonDenetim(once, sonra, new Map(hedefler.map((x) => [x.kod, x])))
    if (son.length) throw new Error(`YAZILDI ama son denetim uyarıyor\n  ${son.join('\n  ')}`)
  } catch (e) {
    throw new Error(`${e.message}\nDİKKAT: satırlar YAZILMIŞ OLABİLİR. Önce --yaz olmadan yeniden koşup mevcut değerleri okuyun. Geri alma yedeği: ${yedekDosyasi}`)
  }
  writeFileSync(join(cikti, `${geriAl ? 'geri-alma' : 'yazim'}-ktl225-${damga}.json`), JSON.stringify(sonuc, null, 1))
  console.log(`YAZILDI ve doğrulandı: ${JSON.stringify(sonuc.ozet)} · yalnız sira ve tur_sira (ve updated_at) değişti.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => { console.error(e.message); process.exit(1) })
}
