#!/usr/bin/env node
/**
 * KTL-296 · Kademe tablosu paketi (TEK paket, onay 899), YALNIZ prototipte HIZ ADI olan modeller (prototip kuralı: tablo sütunları hız adlarından gelir): (1) var olan ölçü satırlarının
 * BOŞ guc_w, akim_a, devir_dk, debi_m3h, basinc_pa hücreleri; (2) kademe satırı olmayan adlı modellere yeni satırlar (hız i = kademe i, etiket = prototip hız adı); (3) eğri satırı sayısı hız
 * sayısına eşit yalnız-eğri modelde kademe i satırına ad + değer (ayrı satır açılmaz) ve sayısı eşit ölçü satırında boş etiket; (4) KARAR B (OPS 899): tek eğri satırlı çok hızlı modelde her hızın kendi
 * eğrisi (prototip egri[]) kendi satırına, canlıdaki tek eğri hangi hızın eğrisiyse o hızın satırında kalır ya da AYNEN oraya taşınır (kimden satırı eğrisini bırakır; ezilme yok, eski kaynağı
 * `kaynak.egri_kaynak`ta; eğri değişmişse yazım durur). Hız adı düşükten yükseğe giderken güç ya da debi azalıyorsa o kolon yazılmaz (monotonluk kapısı, manifest üretiminde). Adsız modele hiçbir şey yazılmaz.
 * Dolu değer ezilmez, satır silinmez, ses_lp_dba ve ses nesneleri pakette yok. Kaynak dosya özeti kapısı (§6.9). Onaylı düzeltme kapısı manifest üretiminde koşar.
 * Tek yazım yolu `katalog_yukle` RPC'si (karar 413; p_tablo katalog_model_kademe, anahtar model_id + kademe_no). Varsayılan KURU KOŞU; yazım ve geri alma bayrakları yalnız
 * OPS penceresinde, Recep "yaz" dedikten sonra, `--beklenen-ozet <sha256>` ve `_ops-onay.mjs` kapısıyla koşulur (bu pencere koşmaz).
 * YÜK DİSİPLİNİ: canlı okuma 500'lük sayfalarla (sayfa arası bekleme), yazım model bölünmeden en çok 50 satırlık dilimlerle SIRAYLA (dilim arası `--bekle-ms`, varsayılan 2000);
 * her satır bir kez yazılır, her model tek RPC çağrısındadır (tazeleme kuyruğu satır başına bir kayıt tutar, satır yeniden yazılmaz). Yarım kalan yazım yeniden koşulabilir (yazılmış satırlar "zaten-yeni").
 * Geri alma: hücre ve eğri etiketi yazılan değerdeyse boşalır; eklenen satır `durum = arsiv` olur (fiziksel silme DB tarafından engelli; okuyucu yalnız yayındakini görür); sonradan değişene dokunulmaz.
 * Veri: `ktl296-kademe-bos-manifest.json`; kurallar: `ktl296-kademe-bos-kurallar.mjs`; üretici: `ktl296-kademe-bos-manifest-uret.mjs`. UnoPIM'e yazım yok.
 * OPS-ONAY-NO: 899
 * OPS-ONAY-MANIFEST-SHA256: 8f20da6f4387aa1aa5a6963dd77c242fc2c180760d86ff6c87f79cb5665e0d69
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ktl296-kademe-bos-yaz.mjs --cikti <dizin> [yazım bayrağı | geri alma bayrağı <yedek.json>] [--beklenen-ozet <sha256>] [--bekle-ms <ms>]
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { betikIsNo, onayDurumu } from './_ops-onay.mjs'
import { kaynakDosyaKapisi } from './_kaynak-ozeti.mjs'
import { ALANLAR, TABLO, anahtarOf, dilimDenetle, dilimle, doldurGeriAl, doldurKarari, egriTasiGeriAl, egriTasiKarari, hucreGeriAl, hucreKarari, manifestIhlalleri, satirGeriAl, satirKarari, sonDenetim } from './ktl296-kademe-bos-kurallar.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
const BETIK = fileURLToPath(import.meta.url)
const MANIFEST_YOLU = join(BURASI, 'ktl296-kademe-bos-manifest.json')
const sha = (x) => createHash('sha256').update(x).digest('hex')
const damga = () => new Date().toISOString().replace(/[:.]/g, '-')
const bekle = (ms) => new Promise((x) => setTimeout(x, ms))
const SAYISAL = Object.keys(ALANLAR)
const OKUNAN = ['model_id', 'kademe_no', 'etiket_tr', 'etiket_en', ...SAYISAL, 'ses_lp_dba', 'durum', 'egri_pq', 'egri_pw', 'basinc_turu', 'kalite', 'kaynak']
const DURDURANLAR = ['canlida-yok', 'yayinda-degil', 'dolu-farkli', 'satir-yok', 'dolu-satir', 'sinif-degisti', 'egri-degisti']

export const manifestOzeti = (yol = MANIFEST_YOLU) => sha(readFileSync(yol, 'utf8').replace(/\r\n/g, '\n'))

export function argumanlar(argv) {
  const a = { apply: false, 'bekle-ms': '2000' }
  const degerli = ['cikti', 'rollback', 'beklenen-ozet', 'bekle-ms']
  for (let i = 0; i < argv.length; i++) {
    const ad = argv[i].startsWith('--') ? argv[i].slice(2) : null
    if (ad === 'apply') { a.apply = true; continue }
    if (!ad || !degerli.includes(ad)) throw new Error(`bilinmeyen argüman: ${argv[i]}`)
    const d = argv[++i]
    if (!d || d.startsWith('--')) throw new Error(`--${ad} değer ister`)
    a[ad] = d
  }
  if (!/^\d+$/.test(a['bekle-ms'])) throw new Error('--bekle-ms tam sayı (ms) olmalı')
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
    const m = JSON.parse(readFileSync(manifestYolu, 'utf8'))
    const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
    const ihlal = [
      ...(y.hucreler ?? []).filter((x) => !m.hucreler?.some((s) => s.sku === x.sku && s.kademe_no === x.kademe_no && s.alan === x.alan)).map((x) => `${x.sku}.k${x.kademe_no}.${x.alan}`),
      ...(y.satirlar ?? []).filter((x) => !m.satirlar?.some((s) => s.sku === x.sku && s.kademe_no === x.kademe_no)).map((x) => `${x.sku}.satir.k${x.kademe_no}`),
      ...(y.doldur ?? []).filter((x) => !m.doldur?.some((s) => s.sku === x.sku && s.kademe_no === x.kademe_no)).map((x) => `${x.sku}.doldur.k${x.kademe_no}`),
      ...(y.tasi ?? []).filter((x) => !m.egriTasi?.some((s) => s.sku === x.sku && s.kimden === x.kimden && s.kime === x.kime)).map((x) => `${x.sku}.egriTasi.k${x.kimden}>k${x.kime}`),
    ]
    if (ihlal.length) throw new Error(`YAZIM ONAYI YOK (yedek manifestle uyuşmuyor: ${ihlal.slice(0, 10).join(', ')})`)
  }
  if (d.yol === 'anahtar') return
  const beklenen = /^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(readFileSync(BETIK, 'utf8'))?.[1]
  if (!beklenen || beklenen !== disk) throw new Error('YAZIM ONAYI YOK (manifest onaylı pakette değil: diskteki manifest özeti başlıktaki OPS-ONAY-MANIFEST-SHA256 ile eşleşmiyor; yeni içerik yeni onay ister)')
  const ihlal = manifestIhlalleri(JSON.parse(readFileSync(manifestYolu, 'utf8')))
  if (ihlal.length) throw new Error(`YAZIM ONAYI YOK (manifest ihlali: ${ihlal.slice(0, 10).join('; ')})`)
  if (a.rollback && JSON.parse(readFileSync(a.rollback, 'utf8')).manifestSha256 !== beklenen) throw new Error('YAZIM ONAYI YOK (yedek bu manifestin yazımından değil)')
}

/** Bir modelin parçalarını (kademe_no + alanlar) satır başına birleştirir: aynı kademe_no tek RPC satırı olur. */
export function birimKur(modelId, parcalar) {
  const por = new Map()
  for (const p of parcalar) por.set(p.kademe_no, { ...(por.get(p.kademe_no) ?? { model_id: modelId, kademe_no: p.kademe_no }), ...p.alanlar })
  return [...por.values()]
}

export async function calis(a, manifest) {
  yazimOnayi(a)
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) throw new Error('SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const kiraci = manifest.kiraci
  const aralik = Number(a['bekle-ms'])
  const baslik = { apikey: anahtar, Authorization: `Bearer ${anahtar}`, 'Content-Type': 'application/json' }
  const istek = async (yol, secenek = {}, ekBaslik = {}) => {
    for (let deneme = 0; ; deneme++) {
      try {
        const r = await fetch(`${url}/rest/v1/${yol}`, { ...secenek, headers: { ...baslik, ...ekBaslik }, signal: AbortSignal.timeout(60000) })
        const g = await r.json().catch(() => null)
        if (r.status >= 500 && deneme < 3) { await bekle(3000 * (deneme + 1)); continue }
        if (!r.ok) throw new Error(`${yol.split('?')[0]}: HTTP ${r.status} ${g?.message ?? ''}`)
        return g
      } catch (e) {
        if (deneme >= 3 || String(e.message).includes('HTTP 4')) throw e
        await bekle(3000 * (deneme + 1))
      }
    }
  }
  /** Sayfalı okuma: 500'lük sayfalar, sayfa arası 300 ms (canlıya art arda yük bindirmez). */
  const sayfaliOku = async (sorgu) => {
    const out = []
    for (let b = 0; ; b += 500) {
      const s = await istek(`${sorgu}&tenant_id=eq.${encodeURIComponent(kiraci)}`, {}, { Range: `${b}-${b + 499}` })
      out.push(...s)
      if (s.length < 500) return out
      await bekle(300)
    }
  }
  /** RPC en çok 50'lik dilim alır (832 dersi). */
  const yukle = async (satirlar, kuru) => istek('rpc/katalog_yukle', {
    method: 'POST',
    body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: TABLO, p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
  })
  const modelleriOku = async () => new Map((await sayfaliOku('katalog_model?select=id,sku,durum&order=sku')).map((m) => [m.sku, m]))
  const kademeleriOku = async () => {
    const satirlar = await sayfaliOku(`katalog_model_kademe?select=${OKUNAN.join(',')}&order=model_id,kademe_no`)
    const kume = new Map()
    for (const s of satirlar) kume.set(anahtarOf(s), s)
    return kume
  }
  mkdirSync(a.cikti, { recursive: true })
  const hucreler = manifest.hucreler
  const satirlarM = manifest.satirlar ?? []
  const doldurM = manifest.doldur ?? []
  const tasiM = manifest.egriTasi ?? []
  const modeller = await modelleriOku()
  const once = await kademeleriOku()
  const modelBazli = new Map()
  for (const s of once.values()) (modelBazli.get(s.model_id) ?? modelBazli.set(s.model_id, []).get(s.model_id)).push(s)
  console.log(`CANLI OKUMA: ${modeller.size} model, ${once.size} kademe satırı (sayfalı)`)

  /* DİLİM YÜRÜTÜCÜ: dilimleri sırayla çalıştırır, her dilim sonrası bekler; kuru koşu ve gerçek yazım aynı yoldan geçer. */
  const dilimleriKos = async (birimler, kuru, denetim, ad) => {
    const dilimler = dilimle(birimler, 50)
    let toplamMs = 0
    for (let i = 0; i < dilimler.length; i++) {
      const satirlar = dilimler[i].flatMap((b) => b.satirlar)
      const beklenenEkle = satirlar.filter((s) => s.__yeni).length
      const temiz = satirlar.map(({ __yeni, ...geri }) => geri)
      const t0 = Date.now()
      const r = await yukle(temiz, kuru)
      toplamMs += Date.now() - t0
      const sorun = dilimDenetle(r, { toplam: satirlar.length, ekle: beklenenEkle, guncelle: satirlar.length - beklenenEkle }, denetim)
      if (sorun.length) throw new Error(`${ad} dilim ${i + 1}/${dilimler.length} REDDEDİLDİ (modeller: ${dilimler[i].map((b) => b.sku).join(', ')})\n  ${sorun.join('\n  ')}`)
      if (i < dilimler.length - 1) await bekle(aralik)
    }
    return { toplamMs, dilimSayisi: dilimler.length }
  }
  const IZINLI_YAZIM = [...SAYISAL, 'etiket_tr', 'etiket_en', 'kaynak', 'durum', 'egri_pq']

  /* ───────────────────────── GERİ ALMA ───────────────────────── */
  if (a.rollback) {
    const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
    if (y.kiraci !== kiraci) throw new Error('yedek dosyası bu kiracı için değil')
    const birim = new Map()
    const atlanan = []
    const ekle = (sku, parca) => { (birim.get(sku) ?? birim.set(sku, []).get(sku)).push(parca) }
    const kimlik = (sku) => modeller.get(sku)?.id
    // Eğri taşıma geri alması MODEL BAŞINA bütündür: eğri geri konamıyorsa o modelin kime satırı arşivlenmez ve kimden satırının alanları boşaltılmaz (eğri ortada kalmasın, kayıp olmasın).
    // Geri konacak eğri ve kaynak ONAYLI MANIFESTTEN alınır (yedek dosyasından değil): kime satırının egri_pq ve egri_kaynak'ı eski eğridir.
    const korunanKime = new Set()
    const korunanKimden = new Set()
    for (const x of y.tasi ?? []) {
      const t = tasiM.find((h) => h.sku === x.sku && h.kimden === x.kimden && h.kime === x.kime)
      const kimeM = satirlarM.find((s) => s.sku === x.sku && s.kademe_no === x.kime)
      const kimden = once.get(`${kimlik(x.sku)}|${x.kimden}`)
      const kime = once.get(`${kimlik(x.sku)}|${x.kime}`)
      if (t && kimeM?.egri_pq && kimeM.egri_kaynak && egriTasiGeriAl(kimden, kime, { egri_pq: kimeM.egri_pq }, t).durum === 'geri') ekle(x.sku, { kademe_no: x.kimden, alanlar: { egri_pq: kimeM.egri_pq, kaynak: kimeM.egri_kaynak } })
      else { atlanan.push({ tur: 'tasi', sku: x.sku, kimden: x.kimden, kime: x.kime }); korunanKime.add(`${x.sku}|${x.kime}`); korunanKimden.add(`${x.sku}|${x.kimden}`) }
    }
    for (const x of y.hucreler ?? []) {
      const s = hucreler.find((h) => h.sku === x.sku && h.kademe_no === x.kademe_no && h.alan === x.alan)
      const satir = once.get(`${kimlik(x.sku)}|${x.kademe_no}`)
      if (s && hucreGeriAl(satir, s).durum === 'geri') ekle(x.sku, { kademe_no: x.kademe_no, alanlar: { [x.alan]: null } })
      else atlanan.push({ tur: 'hucre', sku: x.sku, kademe_no: x.kademe_no, alan: x.alan })
    }
    for (const x of y.satirlar ?? []) {
      const s = satirlarM.find((h) => h.sku === x.sku && h.kademe_no === x.kademe_no)
      const satir = once.get(`${kimlik(x.sku)}|${x.kademe_no}`)
      if (korunanKime.has(`${x.sku}|${x.kademe_no}`)) atlanan.push({ tur: 'satir', sku: x.sku, kademe_no: x.kademe_no, neden: 'eğri geri konamadı, satır korunuyor' })
      else if (s && satirGeriAl(satir, s).durum === 'geri') ekle(x.sku, { kademe_no: x.kademe_no, alanlar: { durum: 'arsiv' } })
      else atlanan.push({ tur: 'satir', sku: x.sku, kademe_no: x.kademe_no })
    }
    for (const x of y.doldur ?? []) {
      const s = doldurM.find((h) => h.sku === x.sku && h.kademe_no === x.kademe_no)
      const satir = once.get(`${kimlik(x.sku)}|${x.kademe_no}`)
      const geriAlinacak = s ? doldurGeriAl(satir, s).filter((a) => (x.yazilan ?? Object.keys(s.alanlar)).includes(a)) : []
      if (korunanKimden.has(`${x.sku}|${x.kademe_no}`)) atlanan.push({ tur: 'doldur', sku: x.sku, kademe_no: x.kademe_no, neden: 'eğri geri konamadı, satır korunuyor' })
      else if (geriAlinacak.length) ekle(x.sku, { kademe_no: x.kademe_no, alanlar: Object.fromEntries(geriAlinacak.map((a) => [a, null])) })
      else atlanan.push({ tur: 'doldur', sku: x.sku, kademe_no: x.kademe_no })
    }
    const birimler = [...birim].map(([sku, parcalar]) => ({ sku, satirlar: birimKur(kimlik(sku), parcalar) }))
    const toplam = birimler.reduce((t, b) => t + b.satirlar.length, 0)
    console.log(`GERİ ALMA PLANI: ${toplam} satır / ${birimler.length} model, atlanan ${atlanan.length}`)
    if (toplam) {
      const kuru = await dilimleriKos(birimler, true, IZINLI_YAZIM, 'GERİ ALMA KURU KOŞUSU')
      console.log(`GERİ ALMA kuru koşu temiz (${kuru.dilimSayisi} dilim, ${kuru.toplamMs} ms)`)
      const son = await dilimleriKos(birimler, false, IZINLI_YAZIM, 'GERİ ALMA')
      console.log(`GERİ ALMA yazıldı (${son.dilimSayisi} dilim, ${son.toplamMs} ms)`)
    }
    writeFileSync(join(a.cikti, `geri-alma-ktl296-${damga()}.json`), JSON.stringify({ atlanan }, null, 1))
    const tasiAtlanan = atlanan.filter((x) => x.tur === 'tasi')
    console.log(`GERİ ALMA TAMAM · satır ${toplam} · atlanan ${atlanan.length}`)
    if (tasiAtlanan.length) { console.error(`⛔ ${tasiAtlanan.length} eğri taşıma GERİ ALINAMADI (eğri ya da kaynak sonradan değişmiş); bu modellerin satırları korundu: ${tasiAtlanan.map((x) => x.sku).join(', ')}`); return 1 }
    return 0
  }

  /* ───────────────────────── PLAN ───────────────────────── */
  const rapor = []
  const birim = new Map()
  const ekleParca = (sku, parca) => { (birim.get(sku) ?? birim.set(sku, []).get(sku)).push(parca) }
  const hedefHucreler = new Set()
  const eklenenAnahtarlar = new Set()
  const yedek = { hucreler: [], satirlar: [], doldur: [], tasi: [] }
  const tasinanlar = []
  for (const h of hucreler) {
    const m = modeller.get(h.sku)
    if (!m) { rapor.push({ tur: 'hucre', sku: h.sku, kademe_no: h.kademe_no, alan: h.alan, durum: 'canlida-yok' }); continue }
    if (m.durum !== 'yayinda') { rapor.push({ tur: 'hucre', sku: h.sku, kademe_no: h.kademe_no, alan: h.alan, durum: 'yayinda-degil' }); continue }
    const kr = hucreKarari(once.get(`${m.id}|${h.kademe_no}`), h)
    rapor.push({ tur: 'hucre', sku: h.sku, kademe_no: h.kademe_no, alan: h.alan, durum: kr.durum, onceki: kr.onceki })
    if (kr.durum === 'yazilacak') {
      ekleParca(h.sku, { kademe_no: h.kademe_no, alanlar: { [h.alan]: h.deger } })
      hedefHucreler.add(`${m.id}|${h.kademe_no}|${h.alan}`)
      yedek.hucreler.push({ sku: h.sku, kademe_no: h.kademe_no, alan: h.alan, onceki: null })
    }
  }
  for (const s of satirlarM) {
    const m = modeller.get(s.sku)
    if (!m) { rapor.push({ tur: 'satir', sku: s.sku, kademe_no: s.kademe_no, durum: 'canlida-yok' }); continue }
    if (m.durum !== 'yayinda') { rapor.push({ tur: 'satir', sku: s.sku, kademe_no: s.kademe_no, durum: 'yayinda-degil' }); continue }
    // paketin kendi satırları: yeni satırlar + aynı modelin doldurulan (var olan) satırları (eğri satırı kademe 1'de kalan modellerde yeni satırlar 2'den başlar)
    const paketKademeleri = [...satirlarM.filter((x) => x.sku === s.sku), ...doldurM.filter((x) => x.sku === s.sku)]
    const kr = satirKarari(modelBazli.get(m.id) ?? [], s, paketKademeleri)
    rapor.push({ tur: 'satir', sku: s.sku, kademe_no: s.kademe_no, durum: kr.durum })
    if (kr.durum === 'eklenecek') {
      const alanlar = { etiket_tr: s.etiket_tr, etiket_en: s.etiket_en, kaynak: s.egri_kaynak ? { ...s.kaynak, egri_kaynak: s.egri_kaynak } : s.kaynak, durum: 'yayinda' }
      if (s.egri_pq) alanlar.egri_pq = s.egri_pq
      for (const k of SAYISAL) if (s[k] !== undefined) alanlar[k] = s[k]
      ekleParca(s.sku, { kademe_no: s.kademe_no, alanlar, yeni: true })
      eklenenAnahtarlar.add(`${m.id}|${s.kademe_no}`)
      yedek.satirlar.push({ sku: s.sku, kademe_no: s.kademe_no })
    }
  }
  for (const d of doldurM) {
    const m = modeller.get(d.sku)
    if (!m) { rapor.push({ tur: 'doldur', sku: d.sku, kademe_no: d.kademe_no, durum: 'canlida-yok' }); continue }
    if (m.durum !== 'yayinda') { rapor.push({ tur: 'doldur', sku: d.sku, kademe_no: d.kademe_no, durum: 'yayinda-degil' }); continue }
    const kr = doldurKarari(once.get(`${m.id}|${d.kademe_no}`), d)
    rapor.push({ tur: 'doldur', sku: d.sku, kademe_no: d.kademe_no, durum: kr.durum, alan: kr.alan, onceki: kr.onceki })
    if (kr.durum === 'yazilacak') {
      ekleParca(d.sku, { kademe_no: d.kademe_no, alanlar: Object.fromEntries(kr.yazilacak.map((a) => [a, d.alanlar[a]])) })
      for (const a of kr.yazilacak) hedefHucreler.add(`${m.id}|${d.kademe_no}|${a}`)
      yedek.doldur.push({ sku: d.sku, kademe_no: d.kademe_no, yazilan: kr.yazilacak, onceki: null })
    }
  }
  for (const t of tasiM) {
    const m = modeller.get(t.sku)
    if (!m) { rapor.push({ tur: 'tasi', sku: t.sku, kademe_no: t.kimden, durum: 'canlida-yok' }); continue }
    if (m.durum !== 'yayinda') { rapor.push({ tur: 'tasi', sku: t.sku, kademe_no: t.kimden, durum: 'yayinda-degil' }); continue }
    const kime = satirlarM.find((s) => s.sku === t.sku && s.kademe_no === t.kime)
    const kimden = once.get(`${m.id}|${t.kimden}`)
    const kr = egriTasiKarari(kimden, t, kime)
    rapor.push({ tur: 'tasi', sku: t.sku, kademe_no: t.kimden, durum: kr.durum === 'egri-degisti' ? 'egri-degisti' : kr.durum, neden: kr.neden })
    if (kr.durum === 'tasinacak') {
      ekleParca(t.sku, { kademe_no: t.kimden, alanlar: { egri_pq: t.yeni_egri_pq ?? null, kaynak: t.kaynak } })
      hedefHucreler.add(`${m.id}|${t.kimden}|egri_pq`)
      hedefHucreler.add(`${m.id}|${t.kimden}|kaynak`)
      tasinanlar.push({ kimden: `${m.id}|${t.kimden}`, kime: `${m.id}|${t.kime}`, yeni_egri_pq: t.yeni_egri_pq ?? null })
      yedek.tasi.push({ sku: t.sku, kimden: t.kimden, kime: t.kime, egri_pq: kimden.egri_pq, kaynak: kimden.kaynak })
    }
  }
  const birimler = [...birim].sort(([x], [y]) => (x < y ? -1 : 1)).map(([sku, parcalar]) => {
    const yeniKumesi = new Set(parcalar.filter((p) => p.yeni).map((p) => p.kademe_no))
    const satirlar = birimKur(modeller.get(sku).id, parcalar).map((s) => (yeniKumesi.has(s.kademe_no) ? { ...s, __yeni: true } : s))
    return { sku, satirlar }
  })
  const toplamSatir = birimler.reduce((t, b) => t + b.satirlar.length, 0)
  const say = rapor.reduce((m, r) => { const an = `${r.tur}:${r.durum}`; return { ...m, [an]: (m[an] ?? 0) + 1 } }, {})
  const planSha = sha(JSON.stringify(rapor))
  writeFileSync(join(a.cikti, 'plan-ktl296-kademe-bos.json'), JSON.stringify({ uretim: new Date().toISOString(), manifestSha256: manifestOzeti(), planSha256: planSha, satirlar: rapor }, null, 1))
  console.log(`PLAN ${toplamSatir} RPC satırı / ${birimler.length} model (${eklenenAnahtarlar.size} yeni satır, ${toplamSatir - eklenenAnahtarlar.size} güncelleme)`)
  console.log(`SAYIM ${JSON.stringify(say)}\nPARMAK İZİ manifest ${manifestOzeti()} · plan ${planSha}`)
  const durdur = rapor.filter((r) => DURDURANLAR.includes(r.durum))
  if (durdur.length) { console.error(`⛔ ÖN KOŞUL İHLALİ (${durdur.length}) — HİÇ YAZILMADI: ${durdur.slice(0, 30).map((r) => `${r.sku}.${r.tur}.k${r.kademe_no ?? ''}${r.alan ? `.${r.alan}` : ''}(${r.durum})`).join(', ')}`); return 3 }
  if (!toplamSatir) { console.log('Yazılacak bir şey yok (hepsi zaten yeni hâlde).'); return 0 }

  const kuru = await dilimleriKos(birimler, true, IZINLI_YAZIM, 'KURU KOŞU')
  const ort = Math.round(kuru.toplamMs / kuru.dilimSayisi)
  const tahmin = Math.round((kuru.toplamMs * 1.5 + (kuru.dilimSayisi - 1) * aralik) / 1000)
  console.log(`RPC kuru koşu ${TABLO}: ${kuru.dilimSayisi} dilim, ${toplamSatir} satır, sunucu süresi ${kuru.toplamMs} ms (dilim başına ort. ${ort} ms)`)
  console.log(`BEKLENEN YAZIM SÜRESİ ≈ ${tahmin} sn (kuru koşu süresinin 1,5 katı + ${kuru.dilimSayisi - 1} × ${aralik} ms bekleme)`)
  if (!a.apply) { console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.'); return 0 }

  const yedekDosyasi = join(a.cikti, `yedek-ktl296-kademe-bos-${damga()}.json`)
  writeFileSync(yedekDosyasi, JSON.stringify({ kiraci, manifestSha256: manifestOzeti(), planSha256: planSha, ...yedek }, null, 1))
  console.log(`Yedek (yazımdan önce): ${yedekDosyasi}`)
  let yazim
  try {
    yazim = await dilimleriKos(birimler, false, IZINLI_YAZIM, 'YAZIM')
  } catch (e) {
    throw new Error(`${e.message}\nDİKKAT: bazı dilimler YAZILMIŞ OLABİLİR. Yeniden koşmak güvenlidir (yazılanlar "zaten-yeni" görünür). Geri alma yedeği: ${yedekDosyasi}`)
  }
  writeFileSync(join(a.cikti, `yazim-ktl296-kademe-bos-${damga()}.json`), JSON.stringify(yazim, null, 1))

  const sonra = await kademeleriOku()
  const sorun = sonDenetim(once, sonra, hedefHucreler, eklenenAnahtarlar, tasinanlar)
  if (sorun.length) { console.error(`⛔ YAZILDI ama son denetim temiz değil (${sorun.length}): ${sorun.slice(0, 20).join(' | ')} · geri al: yedek ${yedekDosyasi}`); return 1 }
  console.log(`YAZILDI ve doğrulandı (${yazim.dilimSayisi} dilim, sunucu süresi ${yazim.toplamMs} ms). Geri alma yedeği: ${yedekDosyasi}`)
  return 0
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  if (!a.cikti) throw Object.assign(new Error('Kullanım: --cikti <dizin> [yazım bayrağı | geri alma bayrağı <yedek.json>] [--beklenen-ozet <sha256>] [--bekle-ms <ms>]'), { kod: 2 })
  const manifest = JSON.parse(readFileSync(MANIFEST_YOLU, 'utf8'))
  const ihlal = manifestIhlalleri(manifest)
  if (ihlal.length) { console.error(`⛔ MANIFEST İHLALİ (${ihlal.length}) — HİÇ YAZILMADI:\n  ${ihlal.slice(0, 30).join('\n  ')}`); return 3 }
  kaynakDosyaKapisi(manifest)
  console.log(`MANIFEST ${MANIFEST_YOLU} · temiz · kaynak dosya özeti tutuyor`)
  return calis(a, manifest)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
