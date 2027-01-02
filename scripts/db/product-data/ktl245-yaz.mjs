#!/usr/bin/env node
/**
 * KTL-245 · OPS-854: Vortice CA V0 "Extra EU" dört modeli (VRT-16034/16044/16054/16064) yeni sitede taslağa çekilir; AVE-11569 slug'ı 2L'ye düzeltilir.
 * Kaynak: Vortice 191875 s.37 yıldızlı satırlar (yalnız Extra EU pazarı, ErP 2018 uyumsuz); Türkiye'de ErP 2018 şartı SGM 2021/18 ile 1 Ekim 2021'den beri geçerli.
 * UnoPIM'e DOKUNULMAZ. Her satır eski değer KİLİTLİdir. Tek canlı yazım yolu `katalog_yukle` (karar 413). Varsayılan KURU KOŞU.
 * `--apply`/`--rollback` yalnız OPS penceresinde, Recep "yaz" dedikten sonra; `--adim taslak|slug` ile adımlar ayrı koşulabilir (varsayılan ikisi, önce taslak).
 * SLUG ADIMI: `katalog_yukle` yayındaki satırın slug'ını değiştirmez (kuru koşu ölçüldü). Bu yüzden AVE-11569 üç ayrı çağrıyla geçer:
 * yayında → taslak, taslakta slug, taslak → yayında; durum veritabanından okunur, yarıda kesilirse yeniden koşu kaldığı yerden sürer.
 * ARA ADIM HATASI: üç aşama tek koşuda yürür; herhangi biri patlarsa betik AVE-11569'u otomatik eski hâle (yayında, eski slug) döndürür (`slugGeriDon`).
 * KARAR (OPS): taslağa çekilen dört modelin adresi yönlendirilmez, 404 verir (durum geçici olabilir; yeni site dizinde değil).
 * Slug adımı yayındaki bir adresi değiştirir: eski AVE-11569 adresi için 308 ALTYAPI'nın işidir (adres.json üretimi); yazımdan önce haber verilir.
 * Veri `ktl245-manifest.json`, kurallar `ktl245-kurallar.mjs`.
 * OPS-ONAY-NO: 854
 * OPS-ONAY-MANIFEST-SHA256: 4f33d313813ac7cd31fd4037156313c8dcd3e281e7207180fdb7871091e7a082
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ktl245-yaz.mjs --cikti <dizin> [--adim taslak|slug] [--apply | --rollback <yedek.json>] [--beklenen-ozet <sha256>]
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { betikIsNo, onayDurumu } from './_ops-onay.mjs'
import { rpcDenetle } from './ktl239-kurallar.mjs'
import { geriAlKarari, hedefKarari, manifestIhlalleri, slugAsamasi, slugGeriAsamasi } from './ktl245-kurallar.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
const BETIK = fileURLToPath(import.meta.url)
const MANIFEST = join(BURASI, 'ktl245-manifest.json')
const sha = (x) => createHash('sha256').update(typeof x === 'string' ? x : JSON.stringify(x)).digest('hex')
const damga = () => new Date().toISOString().replace(/[:.]/g, '-')
export const manifestOzeti = () => sha(readFileSync(MANIFEST, 'utf8').replace(/\r\n/g, '\n'))

export function argumanlar(argv) {
  const a = { apply: false }
  for (let i = 0; i < argv.length; i++) {
    const ad = argv[i].startsWith('--') ? argv[i].slice(2) : null
    if (ad === 'apply') { a.apply = true; continue }
    if (!ad || !['cikti', 'rollback', 'beklenen-ozet', 'adim'].includes(ad)) throw new Error(`bilinmeyen argüman: ${argv[i]}`)
    const d = argv[++i]
    if (!d || d.startsWith('--')) throw new Error(`--${ad} değer ister`)
    a[ad] = d
  }
  if (a.adim && !['taslak', 'slug'].includes(a.adim)) throw new Error('--adim taslak ya da slug olmalı')
  return a
}

export function yazimOnayi(a, env = process.env) {
  if (!a.apply && !a.rollback) return
  if (!a['beklenen-ozet']) throw new Error('YAZIM ONAYI YOK (--beklenen-ozet <sha256> zorunlu: OPS kartta onaylanan manifest özetini verir)')
  const disk = manifestOzeti()
  if (a['beklenen-ozet'] !== disk) throw new Error('YAZIM ONAYI YOK (verilen --beklenen-ozet diskteki manifestin özetiyle eşleşmiyor: onaylanan paket değil)')
  const d = onayDurumu([a.rollback ? '--rollback' : '--apply'], env, undefined, { isNo: betikIsNo(BETIK) })
  if (!d.izin) throw new Error(`YAZIM ONAYI YOK (${d.sebep}): canlı yazım yalnız OPS penceresinde, Recep "yaz" dedikten sonra koşulur`)
  if (d.yol === 'anahtar') return
  const beklenen = /^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(readFileSync(BETIK, 'utf8'))?.[1]
  if (!beklenen || beklenen !== disk) throw new Error('YAZIM ONAYI YOK (manifest onaylı pakette değil: diskteki manifest özeti betik başlığındaki OPS-ONAY-MANIFEST-SHA256 ile eşleşmiyor; yeni içerik yeni onay ister)')
  if (a.rollback && JSON.parse(readFileSync(a.rollback, 'utf8')).manifestSha256 !== beklenen) throw new Error('YAZIM ONAYI YOK (yedek bu manifestin yazımından değil)')
}

/**
 * Slug geçişini ters sırayla eski hâle döndürür (geri alma ve ara adım hatası için). `oku(sku)` satırı, `yaz(satir)` tek RPC çağrısını verir (enjekte: testte sahte).
 * Hâl ne eski ne yeni ise DURUR ('hata' döner, hiçbir şey yazmaz).
 * @returns {Promise<'bitti' | 'hata'>}
 */
export async function slugGeriDon({ sku, eski, yeni, oku, yaz }) {
  for (let adim = 0; adim < 3; adim++) {
    const asama = slugGeriAsamasi(await oku(sku), eski, yeni)
    if (asama === 'bitti' || asama === 'hata') return asama
    await yaz(asama === 'taslak-yap' ? { sku, durum: 'taslak' } : asama === 'slug-eski' ? { sku, ...eski } : { sku, durum: 'yayinda' })
  }
  return slugGeriAsamasi(await oku(sku), eski, yeni) === 'bitti' ? 'bitti' : 'hata'
}

export async function main(argv, env = process.env) {
  const a = argumanlar(argv)
  if (!a.cikti) throw Object.assign(new Error('Kullanım: ktl245-yaz.mjs --cikti <dizin> [--adim taslak|slug] [--apply | --rollback <yedek.json>] [--beklenen-ozet <sha256>]'), { kod: 2 })
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'))
  const ihlal = manifestIhlalleri(manifest)
  if (ihlal.length) { console.error(`⛔ MANIFEST İHLALİ (${ihlal.length}) — HİÇ YAZILMADI:\n  ${ihlal.join('\n  ')}`); return 3 }
  console.log(`MANIFEST ${MANIFEST} · temiz`)
  yazimOnayi(a, env)
  const url = env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) throw new Error('SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const kiraci = manifest.kiraci
  const baslik = { apikey: anahtar, Authorization: `Bearer ${anahtar}`, 'Content-Type': 'application/json' }
  const istek = async (yol, secenek = {}) => {
    const r = await fetch(`${url}/rest/v1/${yol}`, { ...secenek, headers: baslik, signal: AbortSignal.timeout(30000) })
    const g = await r.json().catch(() => null)
    if (!r.ok) throw new Error(`${yol.split('?')[0]}: HTTP ${r.status} ${g?.message ?? ''}`)
    return g
  }
  const yukle = (satirlar, kuru) => istek('rpc/katalog_yukle', { method: 'POST', body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: 'katalog_model', p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }) })
  const oku = async (skular) => {
    const out = new Map()
    for (const m of await istek(`katalog_model?select=sku,durum,slug_tr,slug_en&tenant_id=eq.${encodeURIComponent(kiraci)}&sku=in.(${skular.join(',')})`)) out.set(m.sku, m)
    return out
  }
  /** Tek çağrı: kuru koşu temiz değilse yazmaz. */
  const yaz = async (sat, izinli) => {
    const sorun = rpcDenetle(await yukle(sat, true), sat.length, { izinli })
    if (sorun.length) throw new Error(`KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
    return yukle(sat, false)
  }
  const ozet = manifestOzeti()
  mkdirSync(a.cikti, { recursive: true })
  const durumSat = manifest.satirlar.filter((s) => s.adim === 'taslak' && (!a.adim || a.adim === 'taslak'))
  const slugSat = manifest.satirlar.filter((s) => s.adim === 'slug' && (!a.adim || a.adim === 'slug'))
  const slugHedef = (sku, yon) => Object.fromEntries(slugSat.filter((s) => s.sku === sku).map((s) => [s.alan, s[yon]]))
  const slugSkular = [...new Set(slugSat.map((s) => s.sku))]

  /* ── geri alma ── */
  if (a.rollback) {
    const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
    if (y.kiraci !== kiraci) throw new Error('yedek dosyası bu iş için değil')
    const atlanan = []
    let geri = 0
    const simdi = await oku([...new Set([...durumSat, ...slugSat].map((s) => s.sku))])
    const durumGeri = []
    for (const x of y.satirlar.filter((q) => q.alan === 'durum' && durumSat.some((s) => s.sku === q.sku))) {
      const s = durumSat.find((q) => q.sku === x.sku)
      const k = geriAlKarari(simdi.get(x.sku)?.durum, s)
      if (k.eylem === 'geri') durumGeri.push({ sku: x.sku, durum: s.eski })
      else atlanan.push({ sku: x.sku, alan: 'durum', neden: k.neden })
    }
    if (durumGeri.length) { await yaz(durumGeri, ['durum']); geri += durumGeri.length }
    for (const sku of slugSkular) {
      const eski = slugHedef(sku, 'eski')
      const yeni = slugHedef(sku, 'yeni')
      const son = await slugGeriDon({ sku, eski, yeni, oku: async (s) => (await oku([s])).get(s), yaz: (satir) => yaz([satir], ['durum', 'slug_tr', 'slug_en']) })
      if (son === 'hata') atlanan.push({ sku, alan: 'slug', neden: 'beklenmeyen hâl (ne eski ne yeni)' })
      else geri += 1
    }
    writeFileSync(join(a.cikti, `geri-alma-ktl245-${damga()}.json`), JSON.stringify({ atlanan }, null, 1))
    console.log(`GERİ ALMA TAMAM · ${geri} model · atlanan ${atlanan.length}`)
    return 0
  }

  /* ── taslak adımı (tek çağrı) ── */
  let kod = 0
  const yedekSatir = []
  if (durumSat.length) {
    const mevcut = await oku([...new Set(durumSat.map((s) => s.sku))])
    const rapor = []
    const sat = []
    for (const s of durumSat) {
      const m = mevcut.get(s.sku)
      if (!m) { rapor.push({ sku: s.sku, alan: s.alan, durum: 'canlida-yok' }); continue }
      const k = hedefKarari(m.durum, s)
      rapor.push({ sku: s.sku, alan: s.alan, durum: k.durum, onceki: k.onceki ?? null })
      if (k.durum === 'yazilacak') { sat.push({ sku: s.sku, durum: s.yeni }); yedekSatir.push({ sku: s.sku, alan: 'durum', onceki: k.onceki }) }
    }
    const sayim = rapor.reduce((t, r) => { t[r.durum] = (t[r.durum] ?? 0) + 1; return t }, {})
    console.log(`TASLAK ADIMI · ${durumSat.length} satır · ${sat.length} model yazılacak · SAYIM ${JSON.stringify(sayim)}`)
    const durdur = rapor.filter((r) => ['canlida-yok', 'beklenmeyen'].includes(r.durum))
    if (durdur.length) { console.error(`⛔ ÖN KOŞUL İHLALİ (${durdur.length}) — HİÇ YAZILMADI: ${durdur.map((r) => `${r.sku}(${r.durum}: ${JSON.stringify(r.onceki)})`).join(', ')}`); return 3 }
    if (sat.length) {
      const sorun = rpcDenetle(await yukle(sat, true), sat.length, { izinli: ['durum'] })
      if (sorun.length) { console.error(`⛔ KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`); return 3 }
      console.log('taslak adımı: RPC kuru koşu temiz')
    }
    if (a.apply && sat.length) {
      const yedek = join(a.cikti, `yedek-ktl245-${damga()}.json`)
      writeFileSync(yedek, JSON.stringify({ kiraci, manifestSha256: ozet, satirlar: yedekSatir }, null, 1))
      console.log(`Yedek (yazımdan önce): ${yedek}`)
      writeFileSync(join(a.cikti, `yazim-ktl245-taslak-${damga()}.json`), JSON.stringify(await yukle(sat, false), null, 1))
      const sonra = await oku(sat.map((x) => x.sku))
      const yanlis = durumSat.filter((s) => hedefKarari(sonra.get(s.sku)?.durum, s).durum !== 'zaten-yeni').map((s) => s.sku)
      if (yanlis.length) { console.error(`⛔ YAZILDI ama beklenen hâlde değil: ${yanlis.join(', ')} · geri al: --rollback ${yedek}`); return 1 }
      console.log(`taslak adımı YAZILDI ve doğrulandı. GERİ ALMA: node scripts/db/product-data/ktl245-yaz.mjs --cikti ${a.cikti} --rollback ${yedek} --beklenen-ozet ${ozet}`)
    }
  }

  /* ── slug adımı (üç çağrı, kaldığı yerden sürer) ── */
  for (const sku of slugSkular) {
    const eski = slugHedef(sku, 'eski')
    const yeni = slugHedef(sku, 'yeni')
    const m0 = (await oku([sku])).get(sku)
    if (!m0) { console.error(`⛔ ${sku} canlıda yok — slug adımı HİÇ YAZILMADI`); return 3 }
    const asama0 = slugAsamasi(m0, eski, yeni)
    console.log(`SLUG ADIMI ${sku} · şimdi ${JSON.stringify(m0)} · sıradaki aşama: ${asama0}`)
    if (asama0 === 'hata') { console.error(`⛔ ${sku} beklenmeyen hâl (ne eski ne yeni slug ve durum) — HİÇ YAZILMADI`); return 3 }
    if (asama0 === 'bitti') continue
    if (!a.apply) {
      if (asama0 === 'taslak-yap') { const sorun = rpcDenetle(await yukle([{ sku, durum: 'taslak' }], true), 1, { izinli: ['durum'] }); console.log(sorun.length ? `  aşama 1 kuru koşu REDDEDİLDİ: ${sorun.join('; ')}` : '  aşama 1 (taslağa çek) kuru koşu temiz; aşama 2 (slug) ve 3 (yayına al) aşama 1 yazılınca denenir') }
      continue
    }
    writeFileSync(join(a.cikti, `yedek-ktl245-slug-${sku}-${damga()}.json`), JSON.stringify({ kiraci, manifestSha256: ozet, satirlar: slugSat.filter((s) => s.sku === sku).map((s) => ({ sku, alan: s.alan, onceki: m0[s.alan] })).concat([{ sku, alan: 'durum', onceki: m0.durum }]) }, null, 1))
    try {
      for (let adim = 0; adim < 3; adim++) {
        const m = (await oku([sku])).get(sku)
        const asama = slugAsamasi(m, eski, yeni)
        if (asama === 'bitti') break
        if (asama === 'hata') throw new Error(`ara adımda beklenmeyen hâl ${JSON.stringify(m)}`)
        await yaz([asama === 'taslak-yap' ? { sku, durum: 'taslak' } : asama === 'slug-yaz' ? { sku, ...yeni } : { sku, durum: 'yayinda' }], ['durum', 'slug_tr', 'slug_en'])
        console.log(`  ${sku} aşama ${asama} yazıldı`)
      }
    } catch (e) {
      console.error(`⛔ ${sku} slug geçişi yarıda kesildi (${e.message}) — eski hâle DÖNÜLÜYOR`)
      const don = await slugGeriDon({ sku, eski, yeni, oku: async (s) => (await oku([s])).get(s), yaz: (satir) => yaz([satir], ['durum', 'slug_tr', 'slug_en']) }).catch((h) => `hata: ${h.message}`)
      console.error(don === 'bitti' ? `  ${sku} eski hâle döndü (yayında, eski slug)` : `  ⛔ ${sku} OTOMATİK DÖNÜŞ BAŞARISIZ (${don}): elle bak, durum ${JSON.stringify((await oku([sku])).get(sku))}`)
      return 1
    }
    const son = (await oku([sku])).get(sku)
    if (slugAsamasi(son, eski, yeni) !== 'bitti') { console.error(`⛔ ${sku} bitiş hâli beklenen değil ${JSON.stringify(son)} · geri al: --adim slug --rollback <yedek>`); return 1 }
    console.log(`slug adımı ${sku} YAZILDI ve doğrulandı (yayında, yeni slug).`)
  }
  if (!a.apply) console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.')
  return kod
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
