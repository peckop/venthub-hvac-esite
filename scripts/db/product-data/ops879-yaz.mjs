#!/usr/bin/env node
/**
 * KTL-260: prototip seri içeriğini (Venthub New `seri-kaydi-*.json`) canlı `katalog_aile.seri_kaydi`'ya YALNIZ BOŞ anahtarlara ekler.
 * Başka hiçbir kolona, canlıda dolu hiçbir anahtara dokunmaz. Kurallar `ops879-kurallar.mjs`:
 * izinli anahtarlar bloklar/sss/hangisi/ozet/kaynak/kisaAd (kisaAd yalnız kisa_ad kolonları boşsa); iç notlar ve olcuCizimi/kullanim yazılmaz;
 * doğruluk kapısından çıkan seri/anahtar `ops879-haric.json` içindedir ve eklenmez; dolu ama prototipten farklı anahtar yazılmaz, listelenir.
 *
 * OPS-ONAY-NO: 879
 * OPS-ONAY-MANIFEST-SHA256: bab27d8046182b901cec81c0de4fb4ad974df0eb021ef73c50eef818678e1edb
 * KAYNAK-DIZIN-SHA256: 20d463a3d9a5dc5142da2d471d13f9ad32fece65513239cb3f37b56738e6f7b3
 * HARIC-SHA256: bb3a5ad38f227de672f47d887b9338e5e1818af8cca30041675b171548a502a3
 *
 * Tek canlı yazım yolu `katalog_yukle` RPC'sidir (karar 413). Varsayılan KURU KOŞU; yazım ve geri alma bayrakları yalnız OPS penceresinde,
 * Recep "yaz" dedikten sonra. Yazımdan önce yedek dosyası yazılır; geri alma: `--geri-al <yedek.json>` + yazım bayrağı.
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ops879-yaz.mjs --kiraci <uuid> --kaynak <seri-icerik dizini> --cikti <dizin>
 *        [yazım bayrağı | --geri-al <yedek.json>] [--beklenen-ozet <sha256>]
 * Ortam: SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL), SUPABASE_SERVICE_ROLE_KEY.
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { betikIsNo, onayDurumu } from './_ops-onay.mjs'
import { geriAlmaKarari, yedekBasligiDenetle } from './yedek-denetim-kurallari.mjs'
import { baglama, dizinOzeti, eklemePlani, paketOzeti, yedekSatirlariniDenetle } from './ops879-kurallar.mjs'
import { atlandiDurdur, atlandiHatalari } from './atlandi-denetimi.mjs'

const BETIK = fileURLToPath(import.meta.url)
const HARIC_YOLU = join(BETIK, '..', 'ops879-haric.json')
const KOLON = ['seri_kaydi']
const DEGERLI = ['kiraci', 'kaynak', 'cikti', 'geri-al', 'beklenen-ozet']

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
/** Depodan okunan metin dosyasının özeti: satır sonu LF'ye normalize (git CRLF/LF farkı özeti değiştirmez). */
export const haricOzeti = (bayt) => sha(Buffer.from(bayt.toString('utf8').replace(/\r\n/g, '\n'), 'utf8'))
const sirali = (v) => (Array.isArray(v) ? v.map(sirali) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sirali(v[k])])) : v)
export const jsonEsit = (x, y) => JSON.stringify(sirali(x ?? null)) === JSON.stringify(sirali(y ?? null))
const baslikDegeri = (ad, dosya = BETIK) => new RegExp(String.raw`^[ \t]*\*[ \t]*${ad}:[ \t]*([0-9a-f]{64})[ \t]*$`, 'm').exec(readFileSync(dosya, 'utf8'))?.[1] ?? null

/** Yazım onayı: paketin, kaynak dizinin ve hariç dosyasının özeti başlıktakiyle aynı, OPS onay izni var. Kuru koşu onay istemez. */
export function yazimOnayi(a, ozet, kaynakSha, haricSha, env = process.env, betikYolu = BETIK) {
  if (!a.yaz) return
  const geri = Boolean(a['geri-al'])
  if (!geri) {
    if (!a['beklenen-ozet']) throw new Error('YAZIM ONAYI YOK (--beklenen-ozet <sha256> zorunlu: OPS kartta onaylanan paket özetini verir)')
    if (a['beklenen-ozet'] !== ozet) throw new Error('YAZIM ONAYI YOK (verilen --beklenen-ozet bu paketin özetiyle eşleşmiyor)')
  }
  const d = onayDurumu([geri ? '--rollback' : '--apply'], env, undefined, { isNo: betikIsNo(betikYolu) })
  if (!d.izin) throw new Error(`YAZIM ONAYI YOK (${d.sebep}): canlı yazım yalnız OPS penceresinde, Recep "yaz" dedikten sonra koşulur`)
  if (d.yol === 'anahtar') return
  if (geri) return // geri almada özet üçlüsü ve yedek içeriği main'de denetlenir
  if (baslikDegeri('OPS-ONAY-MANIFEST-SHA256', betikYolu) !== ozet) throw new Error('YAZIM ONAYI YOK (başlıktaki OPS-ONAY-MANIFEST-SHA256 paket özetiyle eşleşmiyor)')
  if (baslikDegeri('KAYNAK-DIZIN-SHA256', betikYolu) !== kaynakSha) throw new Error('YAZIM ONAYI YOK (başlıktaki KAYNAK-DIZIN-SHA256 kaynak dizinle eşleşmiyor)')
  if (baslikDegeri('HARIC-SHA256', betikYolu) !== haricSha) throw new Error('YAZIM ONAYI YOK (başlıktaki HARIC-SHA256 hariç dosyasıyla eşleşmiyor)')
}

/** Geri alma yedeği: başlık üçlüsü (ortak kurallar) + satırlar (eski = yazılandan eklenenler çıkarılmış hâl). */
export function yedekGeriAlmayaUygun(y, kiraci, beklenenOzet, betikYolu = BETIK) {
  const h = [...yedekBasligiDenetle({ ozet: y?.ozet, kiraci: y?.kiraci, is: y?.is }, { beklenenOzet, baslikOzeti: baslikDegeri('OPS-ONAY-MANIFEST-SHA256', betikYolu), kiraci, is: 'seri-kaydi-prototip' })]
  h.push(...yedekSatirlariniDenetle(y))
  if (y?.yazilan?.length && y?.ozet && paketOzeti(y.yazilan, y.kaynakSha, y.haricSha) !== y.ozet) h.push('yedekteki yazılan paket özetiyle uyuşmuyor (yedek değiştirilmiş)')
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
export function sonDenetim(once, sonra, hedef, eklenen = new Map()) {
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
    if (istenen.has(e.kod)) {
      for (const k of KOLON) if (!jsonEsit(y[k], istenen.get(e.kod)[k])) h.push(`${e.kod}: ${k} yazılmamış`)
      // KTL-265: yalnız eklenen anahtarlar değişti kanıtı: öteki anahtarlar yazım öncesi değerinde, fazladan anahtar yok.
      const ek = eklenen.get(e.kod)
      if (ek) {
        const onceKayit = e.seri_kaydi && typeof e.seri_kaydi === 'object' ? e.seri_kaydi : {}
        const sonraKayit = y.seri_kaydi && typeof y.seri_kaydi === 'object' ? y.seri_kaydi : {}
        for (const k of Object.keys(onceKayit)) if (!jsonEsit(onceKayit[k], sonraKayit[k])) h.push(`${e.kod}: eklenen dışı anahtar değişti (${k})`)
        for (const k of Object.keys(sonraKayit)) if (!(k in onceKayit) && !ek.includes(k)) h.push(`${e.kod}: eklenmesi beklenmeyen anahtar (${k})`)
        for (const k of ek) if (k in onceKayit) h.push(`${e.kod}: eklenen anahtar zaten doluydu (${k})`)
      }
    }
  }
  return h
}

/** Kaynak dizini okur: _dizin.json + seri-kaydi-*.json (dosya başına anahtar → kayıt). */
export function kaynakOku(dizinYolu) {
  const dosyalar = readdirSync(dizinYolu).filter((f) => f === '_dizin.json' || /^seri-kaydi-.*\.json$/.test(f)).map((ad) => ({ ad, bayt: readFileSync(join(dizinYolu, ad)) }))
  const dizin = JSON.parse(dosyalar.find((d) => d.ad === '_dizin.json').bayt.toString('utf8'))
  const dosyaKayit = new Map()
  for (const d of dosyalar) {
    if (d.ad === '_dizin.json') continue
    const o = JSON.parse(d.bayt.toString('utf8'))
    for (const [k, v] of Object.entries(o)) {
      if (dosyaKayit.has(k)) throw new Error(`aynı anahtar iki dosyada: ${k}`)
      dosyaKayit.set(k, { dosya: d.ad, kayit: v })
    }
  }
  return { dizin, dosyaKayit, kaynakSha: dizinOzeti(dosyalar) }
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  const { kiraci, kaynak, cikti, yaz } = a
  if (!kiraci || !cikti || (!kaynak && !a['geri-al'])) throw new Error('Kullanım: --kiraci <uuid> --kaynak <seri-icerik dizini> --cikti <dizin> [yazım bayrağı | --geri-al <yedek.json>] [--beklenen-ozet <sha256>]')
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
    if (y.tablo !== 'katalog_aile' || y.kiraci !== kiraci || y.is !== 'seri-kaydi-prototip' || !y.satirlar?.length) throw new Error('yedek dosyası bu iş ya da kiracı için değil')
    const bozuk = y.satirlar.filter((s) => !s.kod || !mevcut.has(s.kod) || !('seri_kaydi' in s))
    if (bozuk.length) throw new Error(`yedek satırı geçersiz ya da canlıda yok: ${bozuk.map((s) => s.kod).join(', ')}`)
    yazimOnayi(a, '', '', '')
    const ihlal = yedekGeriAlmayaUygun(y, kiraci, a['beklenen-ozet'])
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

  const haricBayt = readFileSync(HARIC_YOLU)
  const haricSha = haricOzeti(haricBayt)
  const haric = JSON.parse(haricBayt.toString('utf8'))
  const { dizin, dosyaKayit, kaynakSha } = kaynakOku(kaynak)
  const kodlar = new Set(once.filter((s) => s.durum === 'yayinda').map((s) => s.kod))
  const { bagli, baglanamayan, cift } = baglama(dizin, dosyaKayit, kodlar)
  if (cift.length) throw new Error(`aynı canlı koda iki kayıt bağlandı: ${cift.join(', ')}`)
  const plan = eklemePlani(once, bagli, haric)
  const ozet = paketOzeti(plan.hedef, kaynakSha, haricSha)
  console.log(`Kaynak dizin sha256: ${kaynakSha}`)
  console.log(`Hariç dosyası sha256: ${haricSha}`)
  console.log(`Paket özeti (OPS-ONAY-MANIFEST-SHA256): ${ozet}`)
  console.log(`BAĞLI ${bagli.length} · BAĞLANAMAYAN ${baglanamayan.length} · HEDEF ${plan.hedef.length} seri · DOLU AMA FARKLI (yazılmaz) ${plan.farkli.length} anahtar · ATLANAN ${plan.atlanan.length}`)
  mkdirSync(cikti, { recursive: true })
  writeFileSync(join(cikti, 'seri-kaydi-prototip-plan.json'), JSON.stringify({ kaynakSha, haricSha, ozet, baglanamayan, farkli: plan.farkli, atlanan: plan.atlanan, hedef: plan.hedef }, null, 1))
  const say = {}
  for (const s of plan.hedef) for (const x of s.eklenen) say[x] = (say[x] ?? 0) + 1
  console.log(`EKLENEN ANAHTAR SAYIMI ${JSON.stringify(say)}`)
  for (const b of baglanamayan) console.log(`  BAĞLANAMADI: ${b.anahtar} (${b.dosya})`)
  for (const f of plan.farkli) console.log(`  DOLU AMA FARKLI (dokunulmaz): ${f.kod} · ${f.anahtar}`)
  for (const s of plan.atlanan) console.log(`  ATLANDI: ${s.kod} · ${s.anahtar} (${s.sebep})`)
  yazimOnayi(a, ozet, kaynakSha, haricSha)
  if (!plan.hedef.length) return console.log('Fark yok; hiçbir şey yazılmadı.')

  const hedef = plan.hedef.map((s) => ({ kod: s.kod, seri_kaydi: s.seri_kaydi }))
  const kuru = await yukle(hedef, true)
  console.log(`RPC kuru koşu: ${JSON.stringify(kuru.ozet)}`)
  const sorun = raporDenetle(kuru, hedef.length)
  if (sorun.length) throw new Error(`KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
  if (!yaz) return console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.')
  if (kuru.ozet.degismez === hedef.length) return console.log('Hedef değerler zaten canlıda; yedek alınmadı, hiçbir şey yazılmadı.')
  // Eklenen anahtarların canlıda hâlâ boş olduğunu yazımdan hemen önce yeniden doğrula (plan ile yazım arası sonradan değişiklik).
  // KTL-265: canlı YENİDEN okunur. Hedef kolon bütün değiştirdiği için (merge yok) plan anından beri satırın hiçbir anahtarı değişmemiş olmalı; değişmişse DUR (başka paketin yazdığı ezilmez).
  const taze = await oku()
  const tazeMevcut = new Map(taze.map((s) => [s.kod, s]))
  const kaymis = plan.hedef.filter((s) => !jsonEsit(tazeMevcut.get(s.kod)?.seri_kaydi ?? null, s.eski))
  if (kaymis.length) throw new Error(`CANLI DEĞİŞMİŞ (plan anından beri seri_kaydi farklı; HİÇBİR ŞEY yazılmadı, yeniden koşup özeti yenileyin): ${kaymis.map((s) => s.kod).join(', ')}`)
  const cakisan = plan.hedef.filter((s) => s.eklenen.some((x) => !jsonEsit(tazeMevcut.get(s.kod).seri_kaydi?.[x] ?? null, null)))
  if (cakisan.length) throw new Error(`DOLU anahtarın üstüne yazılmaz: ${cakisan.map((s) => s.kod).join(', ')}`)
  const eklenenHaritasi = new Map(plan.hedef.map((s) => [s.kod, s.eklenen]))

  const damga = new Date().toISOString().replace(/[:.]/g, '-')
  const yedekDosyasi = join(cikti, `yedek-katalog_aile-seri-kaydi-prototip-${damga}.json`)
  writeFileSync(yedekDosyasi, JSON.stringify({ is: 'seri-kaydi-prototip', tablo: 'katalog_aile', kiraci, ozet, kaynakSha, haricSha, yazilan: plan.hedef.map((s) => ({ kod: s.kod, seri_kaydi: s.seri_kaydi, eklenen: s.eklenen })), satirlar: plan.hedef.map((s) => ({ kod: s.kod, seri_kaydi: tazeMevcut.get(s.kod).seri_kaydi ?? null })) }, null, 1))
  console.log(`Yedek: ${yedekDosyasi}`)
  let r
  let son
  try {
    r = await yukle(hedef, false)
    writeFileSync(join(cikti, `yazim-katalog_aile-prototip-${damga}.json`), JSON.stringify(r, null, 1))
    son = sonDenetim(taze, await oku(), hedef, eklenenHaritasi)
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
