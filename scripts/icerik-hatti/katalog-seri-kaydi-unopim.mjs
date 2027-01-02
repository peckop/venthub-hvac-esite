#!/usr/bin/env node
/**
 * KTL-251: boş seri kayıtlarını (katalog_aile.seri_kaydi) UnoPIM dökümünden yazar. Başka hiçbir kolona dokunmaz.
 * Kaynak: UnoPIM tam dökümü (`--dokum`, sha256'sı aşağıda SABİT). Dönüşüm kuralları `katalog-seri-kaydi-unopim-kurallar.mjs`:
 * short_description <li>"Etiket: değer" → ozet[]; description <h3>/<p> → hangisi[], "(s.N)" atılır; "Kaynak: …" → kaynak; kisaAd = aile kısa adı.
 * Dolu seri_kaydi'ya dokunulmaz; UnoPIM'de seri içinde birden çok metin olan seri ayrı listelenir, yazılmaz.
 *
 * OPS-ONAY-NO: 872
 * OPS-ONAY-MANIFEST-SHA256: c610a268e15a4f8249fc2d396702f835f96658539626164afdfcf66ace58961d
 * UNOPIM-DOKUM-SHA256: 5dec90c72abcd5ca37f01f8e9171bc2a8b6cc1ea2b878eb77f7bd67c28e1fcb5
 *
 * Tek canlı yazım yolu `katalog_yukle` RPC'sidir (karar 413). Varsayılan KURU KOŞU; yazım ve geri alma bayrakları yalnız OPS penceresinde,
 * Recep "yaz" dedikten sonra. Yazımdan önce yedek dosyası yazılır; geri alma: `--geri-al <yedek.json>` + yazım bayrağı.
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/icerik-hatti/katalog-seri-kaydi-unopim.mjs --kiraci <uuid> --dokum <unopim-tam-dokum.json> --cikti <dizin>
 *        [yazım bayrağı | --geri-al <yedek.json>] [--beklenen-ozet <sha256>]
 * Ortam: SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL), SUPABASE_SERVICE_ROLE_KEY.
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { betikIsNo, onayDurumu } from '../db/product-data/_ops-onay.mjs'
import { geriAlmaKarari, yedekBasligiDenetle, yedekSatirlariDenetle } from '../db/product-data/yedek-denetim-kurallari.mjs'
import { bosMu, paketOzeti, seriKaydiPlani } from './katalog-seri-kaydi-unopim-kurallar.mjs'
import { atlandiDurdur, atlandiHatalari } from '../db/product-data/atlandi-denetimi.mjs'

const BETIK = fileURLToPath(import.meta.url)
const KOLON = ['seri_kaydi']
const DEGERLI = ['kiraci', 'dokum', 'cikti', 'geri-al', 'beklenen-ozet']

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

const sha = (b) => createHash('sha256').update(b).digest('hex')
const sirali = (v) => (Array.isArray(v) ? v.map(sirali) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sirali(v[k])])) : v)
export const jsonEsit = (x, y) => JSON.stringify(sirali(x)) === JSON.stringify(sirali(y))
const baslikDegeri = (ad, dosya = BETIK) => new RegExp(String.raw`^[ \t]*\*[ \t]*${ad}:[ \t]*([0-9a-f]{64})[ \t]*$`, 'm').exec(readFileSync(dosya, 'utf8'))?.[1] ?? null

/** Yazım onayı: dökümün ve paketin özeti başlıktakiyle aynı, OPS onay izni var. Kuru koşu onay istemez. */
export function yazimOnayi(a, ozet, dokumSha, env = process.env, betikYolu = BETIK) {
  if (!a.yaz) return
  const geri = Boolean(a['geri-al'])
  if (!geri) {
    if (!a['beklenen-ozet']) throw new Error('YAZIM ONAYI YOK (--beklenen-ozet <sha256> zorunlu: OPS kartta onaylanan paket özetini verir)')
    if (a['beklenen-ozet'] !== ozet) throw new Error('YAZIM ONAYI YOK (verilen --beklenen-ozet bu paketin özetiyle eşleşmiyor)')
  }
  const d = onayDurumu([geri ? '--rollback' : '--apply'], env, undefined, { isNo: betikIsNo(betikYolu) })
  if (!d.izin) throw new Error(`YAZIM ONAYI YOK (${d.sebep}): canlı yazım yalnız OPS penceresinde, Recep "yaz" dedikten sonra koşulur`)
  if (d.yol === 'anahtar') return
  if (geri) return // geri almada özet üçlüsü ve yedek içeriği main'de ortak kurallarla denetlenir (yedekGeriAlmayaUygun)
  if (baslikDegeri('OPS-ONAY-MANIFEST-SHA256', betikYolu) !== ozet) throw new Error('YAZIM ONAYI YOK (başlıktaki OPS-ONAY-MANIFEST-SHA256 paket özetiyle eşleşmiyor)')
  if (baslikDegeri('UNOPIM-DOKUM-SHA256', betikYolu) !== dokumSha) throw new Error('YAZIM ONAYI YOK (başlıktaki UNOPIM-DOKUM-SHA256 dökümle eşleşmiyor)')
}

/**
 * Geri alma yedeği: yedek özeti = --beklenen-ozet = betik başlığındaki OPS-ONAY-MANIFEST-SHA256; yedekteki kodlar yazılan (onaylı) paketten, eski seri_kaydi boş;
 * yazılan paketin özeti yedekteki özetle yeniden hesaplanınca aynı (yedek elle değiştirilmemiş). Ortak kurallar: `../db/product-data/yedek-denetim-kurallari.mjs`.
 * @returns {string[]} ihlaller
 */
export function yedekGeriAlmayaUygun(y, kiraci, beklenenOzet, betikYolu = BETIK) {
  const h = [...yedekBasligiDenetle({ ozet: y?.ozet, kiraci: y?.kiraci, is: y?.is }, { beklenenOzet, baslikOzeti: baslikDegeri('OPS-ONAY-MANIFEST-SHA256', betikYolu), kiraci, is: 'seri-kaydi' })]
  const yazilan = Array.isArray(y?.yazilan) ? y.yazilan : []
  if (!yazilan.length) h.push('yedekte yazılan (onaylı) paket yok')
  else if (y?.ozet && paketOzeti(yazilan, y.dokumSha) !== y.ozet) h.push('yedekteki yazılan paket özetiyle uyuşmuyor (yedek değiştirilmiş)')
  h.push(...yedekSatirlariDenetle((y?.satirlar ?? []).map((s) => ({ anahtar: s.kod, eski: s.seri_kaydi })), yazilan.map((s) => s.kod)))
  return h
}

/** Kuru koşu raporu yalnız hedef kolonu, yalnız mevcut satırda değiştiriyor olmalı. */
export function raporDenetle(rapor, adet) {
  const h = []
  const o = rapor.ozet ?? {}
  if (!rapor.ok || o.hata) {
    for (const s of rapor.satirlar ?? []) if (s.hatalar?.length) h.push(`satır ${s.sira}: ${s.hatalar.join('; ')}`)
    if (!h.length) h.push(`rapor başarısız: ${JSON.stringify(o)}`)
  }
  if (o.toplam !== adet) h.push(`satır sayısı ${o.toplam}, beklenen ${adet}`)
  h.push(...atlandiHatalari(o))
  if (o.ekle) h.push(`${o.ekle} satır EKLENİYOR (yalnız güncelleme beklenir)`)
  if (o.sil) h.push(`${o.sil} satır siliniyor`)
  for (const s of rapor.satirlar ?? []) {
    const fazla = Object.keys(s.fark ?? {}).filter((k) => !KOLON.includes(k))
    if (fazla.length) h.push(`satır ${s.sira}: hedef dışı kolon değişiyor: ${fazla.join(', ')}`)
  }
  return h
}

/** Yazım sonrası: hedef kolon istenen değerde; updated_at dışında hiçbir kolon ve hiçbir diğer satır değişmemiş. */
export function sonDenetim(once, sonra, hedef) {
  const h = []
  const yeni = new Map(sonra.map((s) => [s.id, s]))
  const istenen = new Map(hedef.map((s) => [s.kod, s]))
  if (once.length !== sonra.length) h.push(`tablo satır sayısı ${once.length} → ${sonra.length}`)
  for (const e of once) {
    const y = yeni.get(e.id)
    if (!y) { h.push(`${e.kod}: satır yok`); continue }
    for (const k of Object.keys(e)) {
      if (k === 'updated_at' || (KOLON.includes(k) && istenen.has(e.kod))) continue
      if (!jsonEsit(e[k], y[k])) h.push(`${e.kod}: beklenmeyen değişiklik (${k})`)
    }
    if (istenen.has(e.kod)) for (const k of KOLON) if (!jsonEsit(y[k], istenen.get(e.kod)[k])) h.push(`${e.kod}: ${k} yazılmamış`)
  }
  return h
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  const { kiraci, dokum, cikti, yaz } = a
  if (!kiraci || !cikti || (!dokum && !a['geri-al'])) throw new Error('Kullanım: --kiraci <uuid> --dokum <unopim-tam-dokum.json> --cikti <dizin> [yazım bayrağı | --geri-al <yedek.json>] [--beklenen-ozet <sha256>]')
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) throw new Error('SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const baslik = { apikey: anahtar, Authorization: `Bearer ${anahtar}`, 'Content-Type': 'application/json' }
  const istek = async (yol, secenek = {}) => {
    const r = await fetch(`${url}/rest/v1/${yol}`, { ...secenek, headers: baslik })
    const g = await r.json().catch(() => null)
    if (!r.ok) throw new Error(`${yol.split('?')[0]}: HTTP ${r.status} ${g?.message ?? ''} ${g?.details ?? ''}`)
    return g
  }
  const hepsi = async (yol) => {
    const out = []
    for (let o = 0; ; o += 1000) {
      const r = await fetch(`${url}/rest/v1/${yol}`, { headers: { ...baslik, Range: `${o}-${o + 999}` } })
      const g = await r.json()
      if (!Array.isArray(g)) throw new Error(`${yol.split('?')[0]}: HTTP ${r.status} ${g?.message ?? ''}`)
      out.push(...g)
      if (g.length < 1000) return out
    }
  }
  const k = encodeURIComponent(kiraci)
  const oku = () => hepsi(`katalog_aile?select=*&tenant_id=eq.${k}&order=kod`)
  const yukle = (satirlar, kuru) => istek('rpc/katalog_yukle', { method: 'POST', body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: 'katalog_aile', p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }) })

  const once = await oku()
  const mevcut = new Map(once.map((s) => [s.kod, s]))

  if (a['geri-al']) {
    const y = JSON.parse(readFileSync(a['geri-al'], 'utf8'))
    if (y.tablo !== 'katalog_aile' || y.kiraci !== kiraci || y.is !== 'seri-kaydi' || !y.satirlar?.length) throw new Error('yedek dosyası bu iş ya da kiracı için değil')
    const bozuk = y.satirlar.filter((s) => !s.kod || !mevcut.has(s.kod) || !('seri_kaydi' in s))
    if (bozuk.length) throw new Error(`yedek satırı geçersiz ya da canlıda yok: ${bozuk.map((s) => s.kod).join(', ')}`)
    yazimOnayi(a, '', '')
    const ihlal = yedekGeriAlmayaUygun(y, kiraci, a['beklenen-ozet'])
    if (ihlal.length) throw new Error(`YEDEK REDDEDİLDİ\n  ${ihlal.join('\n  ')}`)
    const yazilanMap = new Map(y.yazilan.map((s) => [s.kod, s.seri_kaydi]))
    const dur = y.satirlar.filter((s) => geriAlmaKarari(mevcut.get(s.kod).seri_kaydi, s.seri_kaydi, yazilanMap.get(s.kod), jsonEsit).eylem === 'dur').map((s) => s.kod)
    if (dur.length) throw new Error(`GERİ ALMA DURDURULDU (canlı değer ne yazılan ne yedekteki: sonradan değişmiş; HİÇBİR ŞEY yazılmadı): ${dur.join(', ')}`)
    const geri = y.satirlar.filter((s) => geriAlmaKarari(mevcut.get(s.kod).seri_kaydi, s.seri_kaydi, yazilanMap.get(s.kod), jsonEsit).eylem === 'geri').map((s) => ({ kod: s.kod, seri_kaydi: s.seri_kaydi }))
    if (!geri.length) return console.log('GERİ ALMA: canlı değerler zaten yedekteki (eski) hâlde; yazılacak bir şey yok.')
    const kuru = await yukle(geri, true)
    const sorun = raporDenetle(kuru, geri.length)
    if (sorun.length) throw new Error(`GERİ ALMA KURU KOŞUSU REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
    console.log(`GERİ ALMA: ${geri.length} satır · ${yaz ? 'YAZIM' : 'KURU KOŞU'} · ${JSON.stringify(kuru.ozet)}`)
    if (!yaz) return
    const r = await yukle(geri, false)
    const son = sonDenetim(once, await oku(), geri)
    if (son.length) throw new Error(`GERİ ALINDI ama son denetim uyarıyor\n  ${son.join('\n  ')}`)
    return console.log(`GERİ ALINDI ve doğrulandı: ${JSON.stringify(r.ozet)}`)
  }

  const dokumBayt = readFileSync(dokum)
  const dokumSha = sha(dokumBayt)
  const urunler = JSON.parse(dokumBayt.toString('utf8'))
  const unopim = new Map(urunler.map((p) => [p.sku, typeof p.values === 'string' ? JSON.parse(p.values) : p.values]))
  const modeller = await hepsi(`katalog_model?select=sku,aile_id&tenant_id=eq.${k}&durum=eq.yayinda&order=id`)
  const uyeler = new Map()
  for (const m of modeller) uyeler.set(m.aile_id, [...(uyeler.get(m.aile_id) ?? []), m.sku])

  const plan = seriKaydiPlani(once, uyeler, unopim)
  const ozet = paketOzeti(plan.hedef, dokumSha)
  console.log(`UnoPIM dökümü sha256: ${dokumSha}`)
  console.log(`Paket özeti (OPS-ONAY-MANIFEST-SHA256): ${ozet}`)
  console.log(`HEDEF ${plan.hedef.length} seri · DOLU (dokunulmaz) ${plan.dolu.length} · ÇOK METİNLİ (yazılmaz) ${plan.cokMetinli.length} · BELİRSİZ ${plan.belirsiz.length} · UnoPIM'DE YOK ${plan.yok.length}`)
  mkdirSync(cikti, { recursive: true })
  writeFileSync(join(cikti, 'seri-kaydi-plan.json'), JSON.stringify({ dokumSha, ozet, ...plan }, null, 1))
  for (const s of plan.hedef) console.log(`  ${s.kod}: ${s.uyeSayisi}/${s.skuSayisi} modelde aynı kayıt · özet ${s.seri_kaydi.ozet.length} madde · hangisi ${s.seri_kaydi.hangisi.length} bölüm · kisaAd ${s.seri_kaydi.kisaAd ? 'var' : 'yok'}`)
  for (const s of plan.cokMetinli) console.log(`  ÇOK METİNLİ (yazılmaz): ${s.kod} kısa tr ${s.trS}/en ${s.enS} · uzun tr ${s.trD}/en ${s.enD} · ${s.uye} model`)
  for (const s of plan.belirsiz) console.log(`  BELİRSİZ (yazılmaz): ${s.kod}: ${s.sebep}`)
  for (const s of plan.yok) console.log(`  UnoPIM'DE METİN YOK: ${s.kod}`)
  yazimOnayi(a, ozet, dokumSha)
  if (!plan.hedef.length) return console.log('Fark yok; hiçbir şey yazılmadı.')

  const hedef = plan.hedef.map((s) => ({ kod: s.kod, seri_kaydi: s.seri_kaydi }))
  const kuru = await yukle(hedef, true)
  console.log(`RPC kuru koşu: ${JSON.stringify(kuru.ozet)}`)
  const sorun = raporDenetle(kuru, hedef.length)
  if (sorun.length) throw new Error(`KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
  if (!yaz) return console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.')
  if (kuru.ozet.degismez === hedef.length) return console.log('Hedef değerler zaten canlıda; yedek alınmadı, hiçbir şey yazılmadı.')
  const doluOlan = hedef.filter((s) => !bosMu(mevcut.get(s.kod).seri_kaydi))
  if (doluOlan.length) throw new Error(`DOLU seri_kaydi'nın üstüne yazılmaz: ${doluOlan.map((s) => s.kod).join(', ')}`)

  const damga = new Date().toISOString().replace(/[:.]/g, '-')
  const yedekDosyasi = join(cikti, `yedek-katalog_aile-seri-kaydi-${damga}.json`)
  writeFileSync(yedekDosyasi, JSON.stringify({ is: 'seri-kaydi', tablo: 'katalog_aile', kiraci, ozet, dokumSha, yazilan: hedef.map((s) => ({ kod: s.kod, seri_kaydi: s.seri_kaydi })), satirlar: hedef.map((s) => ({ kod: s.kod, seri_kaydi: mevcut.get(s.kod).seri_kaydi ?? null })) }, null, 1))
  console.log(`Yedek: ${yedekDosyasi}`)
  let r
  let son
  try {
    r = await yukle(hedef, false)
    writeFileSync(join(cikti, `yazim-katalog_aile-${damga}.json`), JSON.stringify(r, null, 1))
    son = sonDenetim(once, await oku(), hedef)
  } catch (e) {
    throw new Error(`${e.message}\nDİKKAT: satırlar YAZILMIŞ OLABİLİR. Önce yazım bayrağı olmadan yeniden koşup mevcut değerleri okuyun. Geri alma yedeği: ${yedekDosyasi}`)
  }
  if (son.length) throw new Error(`YAZILDI ama son denetim uyarıyor (yedek: ${yedekDosyasi})\n  ${son.join('\n  ')}`)
  atlandiDurdur(r.ozet)
  console.log(`YAZILDI ve doğrulandı: ${JSON.stringify(r.ozet)} · yalnız seri_kaydi (ve updated_at) değişti.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e.message); process.exit(1) })
}
