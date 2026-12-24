#!/usr/bin/env node
/**
 * KTL-270 (OPS-887) · Prototip teknik değerleri: canlı `katalog_model.teknik` içinde BOŞ olan hücrelere değer (28 anahtar, 1475 değer, 665 model; anahtar başına sayım kurallar dosyasında).
 * Kaynak: Venthub New prototip GÜNCEL kopya `C:/tmp/ops653/site/vitrin/assets/veri/teknik-degerler-2026-11-03.json`, dosya sha256 5fa9d852e01436da86d21ecd5b7fae83fbadca393ec3da1f47f7590b4fcb830d (Design İçerik föy satırları; yeni site ürün verisinin iki kaynağından biri). Kaynak PDF'i OKUNMADI; paketin doğruluğu
 * prototip dosyasına dayanır, onay kararı bunu bilerek verilir (manifestteki "kaynak", "not" ve "donusum_kurallari" alanları aynısını yazar). Dolu hücreye dokunulmaz; yazılmayan değerler
 * gerekçesiyle ayrı listededir (notlar klasörü).
 * Sözlük: `noise_lwa_db` ("Ses gücü LwA", dB(A)) `katalog_ozellik`te yoktur; manifestin `ozellik_sozluk` satırı yazım sırasında ÖNCE eklenir (yeni satır; geri alma: SQL, aşağıda), ardından model değerleri.
 * Kuru koşuda sözlükte olmayan anahtarın değerleri RPC'ye gönderilmez ("sozluk-bekliyor" diye raporlanır); yazımda sözlük eklenir, sonra tüm değerler kuru koşudan geçip yazılır.
 * Tek yazım yolu `katalog_yukle` RPC'si (karar 413). Varsayılan KURU KOŞU; yazım ve geri alma bayrakları yalnız OPS penceresinde,
 * Recep "yaz" dedikten sonra, `--beklenen-ozet <sha256>` ve `_ops-onay.mjs` kapısıyla koşulur (bu pencere koşmaz).
 * Veri: `ktl270-prototip-teknik-manifest.json`; kurallar (saf, testli): `ktl270-prototip-teknik-kurallar.mjs` (yazma/geri alma kararı KTL-238 kuralları).
 * Yöntem `ktl238-yaz.mjs`'in model_teknik bölümüdür. UnoPIM'e yazım yok.
 * Geri alma: model değerleri geri alma bayrağıyla (yedek yerindeyse alanı çıkarır); sözlük satırı için SQL (OPS koşar), önce hiçbir modelde noise_lwa_db kalmamalı:
 *   delete from katalog_ozellik where tenant_id = 'd3b07384-d113-495f-a558-8c38634e0000' and anahtar = 'noise_lwa_db' and kaynak = 'design-ozellik-sozlugu';
 * OPS-ONAY-NO: 887
 * OPS-ONAY-MANIFEST-SHA256: 559f059030e3b2c1acf623f3e46616d0594e0b368d772ca247d01c9e1a57f8b9
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ktl270-prototip-teknik-yaz.mjs --cikti <dizin> [yazım bayrağı | geri alma bayrağı <yedek.json>] [--beklenen-ozet <sha256>]
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { betikIsNo, onayDurumu } from './_ops-onay.mjs'
import { manifestIhlalleri, rpcDenetle, SOZLUK_ALANLARI, teknikGeriAl, teknikKarari } from './ktl270-prototip-teknik-kurallar.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
const BETIK = fileURLToPath(import.meta.url)
const MANIFEST_YOLU = join(BURASI, 'ktl270-prototip-teknik-manifest.json')
const sha = (x) => createHash('sha256').update(x).digest('hex')
const damga = () => new Date().toISOString().replace(/[:.]/g, '-')

/** Sözlük kuru koşusu: hata yok, hepsi EKLENİYOR (yeni satır), silme ve mevcut satır güncellemesi yok. */
export function sozlukRaporDenetle(rapor, beklenenEkle) {
  const h = []
  const o = rapor?.ozet ?? {}
  if (!rapor?.ok || o.hata) {
    for (const s of rapor?.satirlar ?? []) if (s.hatalar?.length) h.push(`satır ${s.sira}: ${s.hatalar.join('; ')}`)
    if (!h.length) h.push(`rapor başarısız: ${JSON.stringify(o)}`)
  }
  if (o.toplam !== beklenenEkle) h.push(`satır sayısı ${o.toplam}, beklenen ${beklenenEkle}`)
  if ((o.ekle ?? 0) !== beklenenEkle) h.push(`ekle ${o.ekle ?? 0}, beklenen ${beklenenEkle}`)
  if (o.sil) h.push(`${o.sil} satır siliniyor`)
  if (o.guncelle) h.push(`${o.guncelle} mevcut satır güncelleniyor`)
  return h
}

export const manifestOzeti =(yol = MANIFEST_YOLU) => sha(readFileSync(yol, 'utf8').replace(/\r\n/g, '\n'))

export function argumanlar(argv) {
  const a = { apply: false }
  const degerli = ['cikti', 'rollback', 'beklenen-ozet']
  for (let i = 0; i < argv.length; i++) {
    const ad = argv[i].startsWith('--') ? argv[i].slice(2) : null
    if (ad === 'apply') { a.apply = true; continue }
    if (!ad || !degerli.includes(ad)) throw new Error(`bilinmeyen argüman: ${argv[i]}`)
    const d = argv[++i]
    if (!d || d.startsWith('--')) throw new Error(`--${ad} değer ister`)
    a[ad] = d
  }
  return a
}

/** Yazım onayı yazımın yapıldığı işlevde aranır; kuru koşu onay istemez. */
export function yazimOnayi(a, env = process.env, manifestYolu = MANIFEST_YOLU) {
  if (!a.apply && !a.rollback) return
  if (!a['beklenen-ozet']) throw new Error('YAZIM ONAYI YOK (--beklenen-ozet <sha256> zorunlu: OPS kartta onaylanan manifest özetini verir)')
  const disk = manifestOzeti(manifestYolu)
  if (a['beklenen-ozet'] !== disk) throw new Error('YAZIM ONAYI YOK (verilen --beklenen-ozet diskteki manifestin özetiyle eşleşmiyor: onaylanan paket değil)')
  const d = onayDurumu([a.rollback ? '--rollback' : '--apply'], env, undefined, { isNo: betikIsNo(BETIK) })
  if (!d.izin) throw new Error(`YAZIM ONAYI YOK (${d.sebep}): canlı yazım yalnız OPS penceresinde, Recep "yaz" dedikten sonra koşulur`)
  if (a.rollback) {
    // yedek yalnız seçim yapar; geri alınacak değerler MANİFESTTEN gelir
    const m = JSON.parse(readFileSync(manifestYolu, 'utf8'))
    const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
    const ihlal = (y.model ?? []).filter((x) => !m.model_teknik?.some((s) => s.sku === x.sku && s.alan === x.alan)).map((x) => `model ${x.sku}.${x.alan}`)
    if (ihlal.length) throw new Error(`YAZIM ONAYI YOK (yedek manifestle uyuşmuyor: ${ihlal.join(', ')})`)
  }
  if (d.yol === 'anahtar') return
  const beklenen = /^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(readFileSync(BETIK, 'utf8'))?.[1]
  if (!beklenen || beklenen !== disk) throw new Error('YAZIM ONAYI YOK (manifest onaylı pakette değil: diskteki ktl270-prototip-teknik-manifest.json özeti başlıktaki OPS-ONAY-MANIFEST-SHA256 ile eşleşmiyor; yeni içerik yeni onay ister)')
  const ihlal = manifestIhlalleri(JSON.parse(readFileSync(manifestYolu, 'utf8')))
  if (ihlal.length) throw new Error(`YAZIM ONAYI YOK (manifest ihlali: ${ihlal.join('; ')})`)
  if (a.rollback && JSON.parse(readFileSync(a.rollback, 'utf8')).manifestSha256 !== beklenen) throw new Error('YAZIM ONAYI YOK (yedek bu manifestin yazımından değil)')
}

export async function calis(a, manifest) {
  yazimOnayi(a)
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) throw new Error('SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const kiraci = manifest.kiraci
  const baslik = { apikey: anahtar, Authorization: `Bearer ${anahtar}`, 'Content-Type': 'application/json' }
  const istek = async (yol, secenek = {}) => {
    const r = await fetch(`${url}/rest/v1/${yol}`, { ...secenek, headers: baslik, signal: AbortSignal.timeout(30000) })
    const g = await r.json().catch(() => null)
    if (!r.ok) throw new Error(`${yol.split('?')[0]}: HTTP ${r.status} ${g?.message ?? ''}`)
    return g
  }
  /** RPC en çok 100'lük dilim alır (832 dersi: büyük dilim statement timeout verdi); raporlar birleştirilir. */
  const yukle = async (tablo, satirlar, kuru) => {
    const parcalar = []
    for (let i = 0; i < satirlar.length; i += 50) {
      parcalar.push(await istek('rpc/katalog_yukle', {
        method: 'POST',
        body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: tablo, p_satirlar: satirlar.slice(i, i + 50), p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
      }))
    }
    const ozet = {}
    for (const r of parcalar) for (const [k, v] of Object.entries(r.ozet ?? {})) ozet[k] = typeof v === 'number' ? (ozet[k] ?? 0) + v : (ozet[k] ?? v)
    return { ok: parcalar.every((r) => r.ok), ozet, satirlar: parcalar.flatMap((r) => r.satirlar ?? []) }
  }
  const k = encodeURIComponent(kiraci)
  const modelOku = async (skular) => {
    const out = new Map()
    for (let i = 0; i < skular.length; i += 40) {
      for (const m of await istek(`katalog_model?select=sku,durum,teknik&tenant_id=eq.${k}&sku=in.(${skular.slice(i, i + 40).join(',')})`)) out.set(m.sku, m)
    }
    return out
  }
  mkdirSync(a.cikti, { recursive: true })
  const teknik = manifest.model_teknik ?? []

  /* GERİ ALMA: yalnız yazılan değer yerindeyse alanı çıkarır (önceden yoktu); sonradan değişene dokunmaz. */
  if (a.rollback) {
    const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
    if (y.kiraci !== kiraci) throw new Error('yedek dosyası bu kiracı için değil')
    const atlanan = []
    const yeni = new Map()
    const simdiModel = await modelOku([...new Set((y.model ?? []).map((x) => x.sku))])
    for (const x of y.model ?? []) {
      const s = teknik.find((t) => t.sku === x.sku && t.alan === x.alan)
      const t = yeni.get(x.sku) ?? simdiModel.get(x.sku)?.teknik
      const g = s ? teknikGeriAl(t, s) : { durum: 'atla' }
      if (g.durum === 'geri') yeni.set(x.sku, g.yeniTeknik)
      else atlanan.push({ sku: x.sku, alan: x.alan, neden: 'canlı değer yazılan değer değil' })
    }
    const modelSatir = [...yeni.entries()].map(([sku, t]) => ({ sku, teknik: t }))
    if (modelSatir.length) {
      const sorun = rpcDenetle(await yukle('katalog_model', modelSatir, true), modelSatir.length, { izinli: ['teknik'] })
      if (sorun.length) throw new Error(`GERİ ALMA KURU KOŞUSU REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
      await yukle('katalog_model', modelSatir, false)
    }
    writeFileSync(join(a.cikti, `geri-alma-ktl270-prototip-teknik-${damga()}.json`), JSON.stringify({ atlanan }, null, 1))
    console.log(`GERİ ALMA TAMAM · model ${modelSatir.length} · atlanan ${atlanan.length}`)
    return 0
  }

  /* SÖZLÜK: manifestteki her anahtar canlı sözlükte olmalı ya da manifestin ozellik_sozluk satırıyla eklenmeli */
  const sozlukSatirlari = manifest.ozellik_sozluk ?? []
  const canliSozluk = await istek(`katalog_ozellik?select=*&tenant_id=eq.${k}&limit=1000`)
  const bilinen = new Set(canliSozluk.map((x) => x.anahtar))
  const eksikAnahtar = [...new Set(teknik.map((t) => t.alan))].filter((x) => !bilinen.has(x) && !sozlukSatirlari.some((s) => s.anahtar === x))
  if (eksikAnahtar.length) { console.error(`⛔ SÖZLÜKTE OLMAYAN ANAHTAR (hiçbiri yazılmaz): ${eksikAnahtar.join(', ')}`); return 3 }
  const degisik = sozlukSatirlari.flatMap((s) => {
    const c = canliSozluk.find((x) => x.anahtar === s.anahtar)
    return c ? SOZLUK_ALANLARI.filter((f) => f !== 'anahtar' && String(c[f] ?? '') !== String(s[f] ?? '')).map((f) => `${s.anahtar}.${f}: canlıda "${c[f]}", pakette "${s[f]}"`) : []
  })
  if (degisik.length) { console.error(`⛔ SÖZLÜK SATIRI CANLIDA FARKLI (hiçbiri yazılmaz): ${degisik.join('; ')}`); return 3 }
  const eklenecek = sozlukSatirlari.filter((s) => !bilinen.has(s.anahtar))
  const sozlukBekleyen = new Set(eklenecek.map((s) => s.anahtar))

  /* PLAN */
  const mevcutModel = await modelOku([...new Set(teknik.map((t) => t.sku))])
  const planKur = (haric) => {
    const rapor = []
    const modelYaz = new Map()
    const modelOnceki = []
    for (const s of teknik) {
      if (haric.has(s.alan)) { rapor.push({ sku: s.sku, alan: s.alan, durum: 'sozluk-bekliyor' }); continue }
      const m = mevcutModel.get(s.sku)
      if (!m) { rapor.push({ sku: s.sku, alan: s.alan, durum: 'canlida-yok' }); continue }
      if (m.durum !== 'yayinda') { rapor.push({ sku: s.sku, alan: s.alan, durum: 'yayinda-degil' }); continue }
      const t = modelYaz.get(s.sku)?.teknik ?? m.teknik ?? {}
      const kr = teknikKarari(t, s)
      rapor.push({ sku: s.sku, alan: s.alan, durum: kr.durum, onceki: kr.onceki ?? null })
      if (kr.durum === 'yazilacak') { modelYaz.set(s.sku, { sku: s.sku, teknik: kr.yeniTeknik }); modelOnceki.push({ sku: s.sku, alan: s.alan, onceki: kr.onceki }) }
    }
    return { rapor, modelYaz, modelOnceki, modelSatir: [...modelYaz.values()] }
  }
  let plan = planKur(sozlukBekleyen)
  const yazPlan = (p) => {
    const sha1 = sha(JSON.stringify(p.rapor))
    writeFileSync(join(a.cikti, 'plan-ktl270-prototip-teknik.json'), JSON.stringify({ uretim: new Date().toISOString(), manifestSha256: manifestOzeti(), planSha256: sha1, satirlar: p.rapor }, null, 1))
    const say = p.rapor.reduce((m, r) => ({ ...m, [r.durum]: (m[r.durum] ?? 0) + 1 }), {})
    console.log(`PLAN model ${p.modelSatir.length} ürün/${teknik.length} değer`)
    console.log(`SAYIM ${JSON.stringify(say)}\nPARMAK İZİ manifest ${manifestOzeti()} · plan ${sha1}`)
    return sha1
  }
  const onKosul = (p) => p.rapor.filter((r) => ['canlida-yok', 'yayinda-degil', 'dolu-farkli'].includes(r.durum))
  const kuruKos = async (p) => {
    const kuru = await yukle('katalog_model', p.modelSatir, true)
    console.log(`RPC kuru koşu katalog_model: ${JSON.stringify(kuru.ozet)}`)
    return rpcDenetle(kuru, p.modelSatir.length, { izinli: ['teknik'] })
  }
  let sha1 = yazPlan(plan)
  let durdur = onKosul(plan)
  if (durdur.length) { console.error(`⛔ ÖN KOŞUL İHLALİ (${durdur.length}) — HİÇ YAZILMADI: ${durdur.map((r) => `${r.sku}.${r.alan}(${r.durum})`).join(', ')}`); return 3 }
  if (!plan.modelSatir.length && !eklenecek.length) { console.log('Yazılacak satır yok (hepsi zaten yeni hâlde).'); return 0 }

  let sorun = plan.modelSatir.length ? await kuruKos(plan) : []
  if (sorun.length) { console.error(`⛔ KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`); return 3 }
  if (eklenecek.length) {
    const sk = await yukle('katalog_ozellik', eklenecek, true)
    console.log(`RPC kuru koşu katalog_ozellik: ${JSON.stringify(sk.ozet)}`)
    const so = sozlukRaporDenetle(sk, eklenecek.length)
    if (so.length) { console.error(`⛔ SÖZLÜK KURU KOŞUSU REDDEDİLDİ\n  ${so.join('\n  ')}`); return 3 }
    const bekleyen = plan.rapor.filter((r) => r.durum === 'sozluk-bekliyor').length
    console.log(`SÖZLÜK: ${eklenecek.map((s) => s.anahtar).join(', ')} eklenecek; ${bekleyen} değer sözlük yazıldıktan sonra kuru koşudan geçip yazılır.`)
  }
  if (!a.apply) { console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.'); return 0 }

  if (eklenecek.length) {
    writeFileSync(join(a.cikti, `yazim-ktl270-sozluk-${damga()}.json`), JSON.stringify(await yukle('katalog_ozellik', eklenecek, false), null, 1))
    const yeniSozluk = new Set((await istek(`katalog_ozellik?select=anahtar&tenant_id=eq.${k}&limit=1000`)).map((x) => x.anahtar))
    const yok = eklenecek.filter((s) => !yeniSozluk.has(s.anahtar))
    if (yok.length) { console.error(`⛔ SÖZLÜK YAZILDI ama satır görünmüyor: ${yok.map((s) => s.anahtar).join(', ')} — model değerleri YAZILMADI`); return 1 }
    console.log(`SÖZLÜK yazıldı ve doğrulandı: ${eklenecek.map((s) => s.anahtar).join(', ')}`)
    plan = planKur(new Set())
    sha1 = yazPlan(plan)
    durdur = onKosul(plan)
    if (durdur.length) { console.error(`⛔ ÖN KOŞUL İHLALİ (${durdur.length}) — model değerleri YAZILMADI: ${durdur.map((r) => `${r.sku}.${r.alan}(${r.durum})`).join(', ')}`); return 3 }
    sorun = plan.modelSatir.length ? await kuruKos(plan) : []
    if (sorun.length) { console.error(`⛔ KURU KOŞU REDDEDİLDİ (sözlükten sonra)\n  ${sorun.join('\n  ')}`); return 3 }
  }
  const { modelSatir, modelOnceki } = plan
  if (!modelSatir.length) { console.log('Yazılacak model satırı yok.'); return 0 }

  const yedek = join(a.cikti, `yedek-ktl270-prototip-teknik-${damga()}.json`)
  writeFileSync(yedek, JSON.stringify({ kiraci, manifestSha256: manifestOzeti(), planSha256: sha1, model: modelOnceki }, null, 1))
  console.log(`Yedek (yazımdan önce): ${yedek}`)
  writeFileSync(join(a.cikti, `yazim-ktl270-prototip-teknik-${damga()}.json`), JSON.stringify(await yukle('katalog_model', modelSatir, false), null, 1))

  const yanlis = []
  const sonraModel = await modelOku(modelSatir.map((x) => x.sku))
  for (const x of modelSatir) {
    if (teknik.filter((t) => t.sku === x.sku).some((t) => teknikKarari(sonraModel.get(x.sku)?.teknik, t).durum !== 'zaten-yeni')) yanlis.push(`model ${x.sku}`)
  }
  if (yanlis.length) { console.error(`⛔ YAZILDI ama beklenen hâlde değil: ${yanlis.join(', ')} · geri al: yedek ${yedek}`); return 1 }
  console.log(`YAZILDI ve doğrulandı. Geri alma yedeği: ${yedek}`)
  return 0
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  if (!a.cikti) throw Object.assign(new Error('Kullanım: --cikti <dizin> [yazım bayrağı | geri alma bayrağı <yedek.json>] [--beklenen-ozet <sha256>]'), { kod: 2 })
  const manifest = JSON.parse(readFileSync(MANIFEST_YOLU, 'utf8'))
  const ihlal = manifestIhlalleri(manifest)
  if (ihlal.length) { console.error(`⛔ MANIFEST İHLALİ (${ihlal.length}) — HİÇ YAZILMADI:\n  ${ihlal.join('\n  ')}`); return 3 }
  console.log(`MANIFEST ${MANIFEST_YOLU} · temiz`)
  return calis(a, manifest)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
