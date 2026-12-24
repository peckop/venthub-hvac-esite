#!/usr/bin/env node
/**
 * Onay 874 (kart KTL-253): 12 serinin seri metni (katalog_aile.seri_kaydi) UnoPIM dökümünden, YALNIZ BOŞ kayda. Başka hiçbir kolona dokunmaz.
 * Başlıksız seri metni → ozetMetin.metin (+ ozet[] + kaynak); h3 başlıklı seri (seat) → hangisi[]. Ortak grup metnidir; istisna modeller raporlanır.
 * Dönüşüm kuralları `katalog-seri-metni-unopim-kurallar.mjs`. Dolu seri_kaydi'ya dokunulmaz. UnoPIM'e yazım yoktur.
 *
 * OPS-ONAY-NO: 874
 * OPS-ONAY-MANIFEST-SHA256: 1c53bac47734bb732631cd32312676c61be3d818a3574119bd03b45eac82a43d
 * UNOPIM-DOKUM-SHA256: 5dec90c72abcd5ca37f01f8e9171bc2a8b6cc1ea2b878eb77f7bd67c28e1fcb5
 *
 * Tek canlı yazım yolu `katalog_yukle` RPC'sidir (karar 413). Varsayılan KURU KOŞU; yazım ve geri alma bayrakları yalnız OPS penceresinde,
 * Recep "yaz" dedikten sonra. Yedek yazımdan önce alınır (paket özeti ve yazılan hedefler dahil); geri alma: `--geri-al <yedek.json>` + yazım bayrağı + `--beklenen-ozet`.
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/icerik-hatti/katalog-seri-metni-unopim.mjs --kiraci <uuid> --dokum <unopim-tam-dokum.json> --cikti <dizin>
 *        [yazım bayrağı | --geri-al <yedek.json>] [--beklenen-ozet <sha256>]
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { geriAlmaKarari } from '../db/product-data/yedek-denetim-kurallari.mjs'
import { argumanlar, jsonEsit, raporDenetle, sonDenetim, yazimOnayi, yedekGeriAlmayaUygun } from './katalog-seri-kaydi-unopim.mjs'
import { bosMu } from './katalog-seri-kaydi-unopim-kurallar.mjs'
import { paketOzeti, seriMetniPlani } from './katalog-seri-metni-unopim-kurallar.mjs'

const BETIK = fileURLToPath(import.meta.url)
const sha = (b) => createHash('sha256').update(b).digest('hex')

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
    yazimOnayi(a, '', '', process.env, BETIK)
    const ihlal = yedekGeriAlmayaUygun(y, kiraci, a['beklenen-ozet'], BETIK)
    if (ihlal.length) throw new Error(`YEDEK REDDEDİLDİ\n  ${ihlal.join('\n  ')}`)
    const yazilanMap = new Map(y.yazilan.map((s) => [s.kod, s.seri_kaydi]))
    const karar = y.satirlar.map((s) => ({ s, k: geriAlmaKarari(mevcut.get(s.kod).seri_kaydi, s.seri_kaydi, yazilanMap.get(s.kod), jsonEsit) }))
    const dur = karar.filter((x) => x.k.eylem === 'dur').map((x) => x.s.kod)
    if (dur.length) throw new Error(`GERİ ALMA DURDURULDU (canlı değer ne yazılan ne yedekteki: sonradan değişmiş; HİÇBİR ŞEY yazılmadı): ${dur.join(', ')}`)
    const geri = karar.filter((x) => x.k.eylem === 'geri').map((x) => ({ kod: x.s.kod, seri_kaydi: x.s.seri_kaydi }))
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

  const plan = seriMetniPlani(once, uyeler, unopim)
  const ozet = paketOzeti(plan.hedef, dokumSha)
  console.log(`UnoPIM dökümü sha256: ${dokumSha}`)
  console.log(`Paket özeti (OPS-ONAY-MANIFEST-SHA256): ${ozet}`)
  console.log(`HEDEF ${plan.hedef.length} seri · DOLU (dokunulmaz) ${plan.dolu.length} · BELİRSİZ ${plan.belirsiz.length} · UnoPIM'DE YOK ${plan.yok.length}`)
  mkdirSync(cikti, { recursive: true })
  writeFileSync(join(cikti, 'seri-metni-plan.json'), JSON.stringify({ dokumSha, ozet, ...plan }, null, 1))
  for (const s of plan.hedef) console.log(`  ${s.kod} [${s.tur}]: ${s.ortakModel}/${s.uyeSayisi} modelde aynı metin · kısa metinli ${s.kisaMetinli} · istisna ${s.istisna.length ? s.istisna.join(',') : '—'} · metinsiz ${s.metinsiz.length}`)
  for (const s of plan.belirsiz) console.log(`  BELİRSİZ (yazılmaz): ${s.kod}: ${s.sebep}`)
  for (const s of plan.haric) console.log(`  PAKETE GİRMEZ (yanlış değer): ${s.kod}: ${s.sebep}`)
  for (const s of plan.yok) console.log(`  UnoPIM'DE METİN YOK: ${s.kod}`)
  yazimOnayi(a, ozet, dokumSha, process.env, BETIK)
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
  const yedekDosyasi = join(cikti, `yedek-katalog_aile-seri-metni-${damga}.json`)
  writeFileSync(yedekDosyasi, JSON.stringify({ is: 'seri-kaydi', tablo: 'katalog_aile', kiraci, ozet, dokumSha, yazilan: hedef, satirlar: hedef.map((s) => ({ kod: s.kod, seri_kaydi: mevcut.get(s.kod).seri_kaydi ?? null })) }, null, 1))
  console.log(`Yedek: ${yedekDosyasi}`)
  let r
  let son
  try {
    r = await yukle(hedef, false)
    writeFileSync(join(cikti, `yazim-katalog_aile-seri-metni-${damga}.json`), JSON.stringify(r, null, 1))
    son = sonDenetim(once, await oku(), hedef)
  } catch (e) {
    throw new Error(`${e.message}\nDİKKAT: satırlar YAZILMIŞ OLABİLİR. Önce yazım bayrağı olmadan yeniden koşup mevcut değerleri okuyun. Geri alma yedeği: ${yedekDosyasi}`)
  }
  if (son.length) throw new Error(`YAZILDI ama son denetim uyarıyor (yedek: ${yedekDosyasi})\n  ${son.join('\n  ')}`)
  console.log(`YAZILDI ve doğrulandı: ${JSON.stringify(r.ozet)} · yalnız seri_kaydi (ve updated_at) değişti.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e.message); process.exit(1) })
}
