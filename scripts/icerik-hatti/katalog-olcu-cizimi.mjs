#!/usr/bin/env node
/**
 * KTL-178: seri başına ölçü çizimi + harf → mm tablosunu `katalog_aile.olcu_cizimi` jsonb alanına yazar (karar: ölçü model teknik'ine
 * yazılmaz; UnoPIM aktarımı teknik anahtarını ezebilir, prototip de ölçüyü seri başına tutar). Kaynak: prototipin
 * olcu-cizimi-dizin.json dosyası (`veri/olcu-cizimi-dizin.json`, Design-İÇERİK 2026-11-24). Başka tabloya ve kolona dokunmaz.
 *
 * Biçim (aile başına): { birim, harf: [sıralı harf adları], cizim: [{ gorsel, kaynakSayfa, modeller }], olcu: { <sku>: { <harf>: değer } },
 * kaynak: { belge, sayfa } }. Sayı sayı, metin metin kalır; yalnız canlıda YAYINDA olan modelin satırı ve çizimdeki model listesi girer.
 * Ölçüsü yalnız çizim üstünde yazan 6 seride (`olcuYeri: "cizim"`) olcu boştur ve alan olcuYeri taşır.
 *
 * ÖN KOŞUL: ALTYAPI'nın migration'ı (katalog_aile.olcu_cizimi) canlıda olmalı; kolon yokken kuru koşu BAŞLAMAZ. Çizim görselleri
 * medya adresine (https://medya.venthub.com.tr/olcu/<ad>.png, 24 Kasım yüklemesi) çevrilir ve HEAD ile doğrulanır; medyada olmayan
 * çizim kayıttan ÇIKARILIR ve sayılır (paket reddedilmez). Tek yazım yolu `katalog_yukle` RPC'sidir (karar 413); varsayılan KURU KOŞU,
 * `--yaz` yalnız OPS'ta. Eşleşmeyen modeller `--cikti` dizinine ayrı liste olarak yazılır.
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/icerik-hatti/katalog-olcu-cizimi.mjs --kiraci <uuid> --cikti <dizin> [--yaz] [--sadece-paket] [--geri-al <yedek.json>]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const BURASI = dirname(fileURLToPath(import.meta.url))
export const TABLO = 'katalog_aile'
export const KOLON = 'olcu_cizimi'
export const MEDYA = 'https://medya.venthub.com.tr'

export const dizinOku = (yol = join(BURASI, 'veri', 'olcu-cizimi-dizin.json')) => JSON.parse(readFileSync(yol, 'utf8')).seri

/**
 * Kaynak sayfasına karşı doğrulanmış düzeltmeler (seri → sku → harf satırı). Prototip tablosunun satırı katalog sayfasıyla uyuşmuyorsa
 * satırın TAMAMI sayfadaki değerle değiştirilir; kanıt: sayfa görüntüsü.
 * VRT-17166 (LINEO 315 QUIET): prototipte A 120, B 180, C 240, ØD 300, G "0", ØM 240 (başka bir tablonun satırı);
 * Vortice LINEO kataloğu 193047 s.19 (görselle okundu, 22 Aralık): A 415,5 · B 496,5 · C 940 · ØD 307 · E 244 · F 441 · G 309 · H 110 · L 255 · ØM 8,5 · N 780.
 */
export const DUZELTMELER = {
  /**
   * In-line Fans 191875: s.43 teknik tablosunda "CA 100 MD*, CA 125 MD*, CA 150 Q MD*, CA 150 MD*, CA 200 MD*, CA 250 MD*, CA 315 MD*" satırları
   * (kodlar 16107, 16108, 16109, 16153, 16155, 16156, 16157) "* Available only for the Extra EU market" ile işaretli; s.45'te ölçü tablosu iki tane
   * ve ikincisi "AVAILABLE ONLY FOR EXTRA EU MARKET". Satılan kodlar MD (extra EU) olduğu için C ikinci tablodan: 300/300/300/424/424/394/458.
   * (İkinci tabloda CA160 ve CA250 için B = 375 basılı; birinci tabloda 275. Aynı gövdede iki ayrı değer olduğundan B'ye dokunulmadı.)
   */
  'vortice-vort-commercial-in-line-circular': {
    'VRT-16107': { C: 300 }, 'VRT-16108': { C: 300 }, 'VRT-16109': { C: 300 }, 'VRT-16153': { C: 424 }, 'VRT-16155': { C: 424 }, 'VRT-16156': { C: 394 }, 'VRT-16157': { C: 458 },
  },
  'vortice-lineo-quiet': {
    'VRT-17166': { A: 415.5, B: 496.5, C: 940, 'ØD': 307, E: 244, F: 441, G: 309, H: 110, L: 255, 'ØM': 8.5, N: 780 },
  },
}

/** 'gorsel/olcu/ariett.png' → 'https://medya.venthub.com.tr/olcu/ariett.png' */
export const gorselAdresi = (dosya) => `${MEDYA}/olcu/${basename(dosya)}`

/** 'Vortice LINEO (193047) · s.35' → { belge: 'Vortice LINEO (193047)', sayfa: '35' }; ayrılamazsa belge metnin tamamı, sayfa null. */
export function kaynakAyir(metin) {
  if (typeof metin !== 'string' || !metin) return { belge: null, sayfa: null }
  const m = metin.match(/^(.*?)\s*·\s*[sp]\.\s*(.+)$/)
  return m ? { belge: m[1].trim(), sayfa: m[2].trim() } : { belge: metin.trim(), sayfa: null }
}

/**
 * Paket: canliModeller = Map(sku → durum), aileKodlari = Set (canlıda var olan aile kodları), yuklu = medyada var olan adresler
 * (null = denetleme). Döner: satırlar + dışarıda kalanlar (eşleşmeyen model, olmayan aile, medyada olmayan çizim, boş kalan seri).
 * @param {Record<string, any>} dizin
 * @param {Map<string, string>} canliModeller
 * @param {Set<string>} aileKodlari
 * @param {Set<string> | null} [yuklu]
 */
export function paketKur(dizin, canliModeller, aileKodlari, yuklu = null) {
  const satirlar = []
  const eslesmeyen = []
  const aileYok = []
  const eksikGorsel = []
  const bosKalan = []
  const sayim = { model: 0, deger: 0, cizim: 0 }
  for (const [kod, s] of Object.entries(dizin)) {
    if (!aileKodlari.has(kod)) { aileYok.push(kod); continue }
    const yayinda = (sku) => canliModeller.get(sku) === 'yayinda'
    const cizim = []
    for (const z of s.cizim ?? []) {
      const gorsel = gorselAdresi(z.dosya)
      if (yuklu && !yuklu.has(gorsel)) { eksikGorsel.push({ seri: kod, gorsel }); continue }
      cizim.push({ gorsel, kaynakSayfa: z.kaynakSayfa ?? null, modeller: (z.modeller ?? []).filter(yayinda) })
    }
    const olcu = {}
    for (const [sku, ham] of Object.entries(s.olcu?.deger ?? {})) {
      const harfler = { ...ham, ...(DUZELTMELER[kod]?.[sku] ?? {}) }
      if (yayinda(sku)) { olcu[sku] = harfler; sayim.model++; sayim.deger += Object.keys(harfler).length } else eslesmeyen.push({ seri: kod, sku, neden: canliModeller.has(sku) ? `yayında değil (${canliModeller.get(sku)})` : 'canlıda yok' })
    }
    if (!cizim.length && !Object.keys(olcu).length) { bosKalan.push(kod); continue }
    const kay = kaynakAyir(s.olcu?.kaynak?.tr ?? (s.cizim ?? [])[0]?.kaynak)
    const kayit = { birim: s.olcu?.birim ?? 'mm', harf: s.olcu?.harf ?? [], cizim, olcu, kaynak: { belge: kay.belge, sayfa: kay.sayfa } }
    if (s.olcuYeri) kayit.olcuYeri = s.olcuYeri
    sayim.cizim += cizim.length
    satirlar.push({ kod, [KOLON]: kayit })
  }
  return { satirlar, eslesmeyen, aileYok, eksikGorsel, bosKalan, sayim }
}

/** Kuru koşu raporu: beklenen satır sayısı, 0 hata, silme/ekleme yok, hedef dışı kolon yok. */
export function raporDenetle(rapor, adet) {
  const h = []
  const o = rapor.ozet ?? {}
  if (!rapor.ok || o.hata) {
    for (const s of rapor.satirlar ?? []) if (s.hatalar?.length) h.push(`satır ${s.sira}: ${s.hatalar.join('; ')}`)
    if (!h.length) h.push(`rapor başarısız: ${JSON.stringify(o)}`)
  }
  if (o.toplam !== adet) h.push(`satır sayısı ${o.toplam}, beklenen ${adet}`)
  if (o.sil) h.push(`${o.sil} satır siliniyor`)
  if (o.ekle) h.push(`${o.ekle} satır ekleniyor (yalnız güncelleme beklenir)`)
  for (const s of rapor.satirlar ?? []) {
    const fazla = Object.keys(s.fark ?? {}).filter((k) => k !== KOLON && k !== 'kod')
    if (fazla.length) h.push(`satır ${s.sira}: hedef dışı kolon değişiyor: ${fazla.join(', ')}`)
  }
  return h
}

const DEGERLI = ['kiraci', 'cikti', 'geri-al', 'dizin']
export function argumanlar(argv) {
  const a = { yaz: false }
  for (let i = 0; i < argv.length; i++) {
    const ad = argv[i].startsWith('--') ? argv[i].slice(2) : null
    if (ad === 'yaz') { a.yaz = true; continue }
    if (ad === 'sadece-paket') { a['sadece-paket'] = true; continue }
    if (!ad || !DEGERLI.includes(ad)) throw new Error(`bilinmeyen argüman: ${argv[i]}`)
    const deger = argv[++i]
    if (!deger || deger.startsWith('--')) throw new Error(`--${ad} değer ister`)
    a[ad] = deger
  }
  return a
}

async function adresVarMi(adres) {
  const r = await fetch(adres, { method: 'HEAD', signal: AbortSignal.timeout(8000) })
  if (r.status === 200) return true
  if (r.status === 404) return false
  throw new Error(`HEAD ${adres} beklenmeyen durum ${r.status}`)
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  const { kiraci, cikti, yaz } = a
  if (!kiraci || !cikti) throw new Error('Kullanım: --kiraci <uuid> --cikti <dizin> [--yaz] [--geri-al <yedek.json>]')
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
  // --sadece-paket: kolon yokken de paketi kurar ve sayıları basar (RPC çağrılmaz, hiçbir şey yazılmaz).
  const sadecePaket = a['sadece-paket'] === true
  if (!sadecePaket) {
    try { await istek(`${TABLO}?select=${KOLON}&limit=1`) } catch (e) {
      throw new Error(`${TABLO}.${KOLON} kolonu canlıda yok (ALTYAPI migration'ı uygulanmadı): kuru koşu başlatılmadı. ${e.message}`)
    }
  }
  const k = encodeURIComponent(kiraci)
  const dizin = dizinOku(a.dizin)
  const aileler = await istek(`${TABLO}?select=id,kod,durum${sadecePaket ? '' : `,${KOLON}`}&tenant_id=eq.${k}&limit=1000`)
  if (aileler.length >= 1000) throw new Error('aile sayısı 1000 sınırında: sayfalama gerekir')
  const modeller = []
  for (let off = 0; ; off += 1000) {
    const s = await istek(`katalog_model?select=sku,durum&tenant_id=eq.${k}&order=sku&limit=1000&offset=${off}`)
    modeller.push(...s)
    if (s.length < 1000) break
  }
  const geriAl = a['geri-al']
  let satirlar
  let rapor = null
  if (geriAl) {
    const y = JSON.parse(readFileSync(geriAl, 'utf8'))
    if (y.tablo !== TABLO || y.kiraci !== kiraci || !Array.isArray(y.satirlar)) throw new Error('yedek dosyası bu iş ya da kiracı için değil')
    satirlar = y.satirlar.map((s) => ({ kod: s.kod, [KOLON]: s[KOLON] ?? null }))
  } else {
    const adresler = [...new Set(Object.values(dizin).flatMap((s) => (s.cizim ?? []).map((z) => gorselAdresi(z.dosya))))]
    const yuklu = new Set()
    for (let i = 0; i < adresler.length; i += 10) {
      const ok = await Promise.all(adresler.slice(i, i + 10).map(adresVarMi))
      adresler.slice(i, i + 10).forEach((ad, j) => { if (ok[j]) yuklu.add(ad) })
    }
    rapor = paketKur(dizin, new Map(modeller.map((m) => [m.sku, m.durum])), new Set(aileler.map((x) => x.kod)), yuklu)
    satirlar = rapor.satirlar
    mkdirSync(cikti, { recursive: true })
    writeFileSync(join(cikti, 'olcu-cizimi-disarida-kalanlar.json'), JSON.stringify({ eslesmeyenModel: rapor.eslesmeyen, canlidaOlmayanAile: rapor.aileYok, medyadaOlmayanCizim: rapor.eksikGorsel, bosKalanSeri: rapor.bosKalan }, null, 1))
    console.log(`PAKET: ${satirlar.length} aile · ${rapor.sayim.model} model · ${rapor.sayim.deger} değer · ${rapor.sayim.cizim} çizim (${adresler.length} görsel adresi, medyada olmayan çizim ${rapor.eksikGorsel.length})`)
    console.log(`DIŞARIDA: eşleşmeyen model ${rapor.eslesmeyen.length} · canlıda olmayan aile ${rapor.aileYok.length} · boş kalan seri ${rapor.bosKalan.length} (liste: ${join(cikti, 'olcu-cizimi-disarida-kalanlar.json')})`)
  }
  if (sadecePaket) return console.log('SADECE PAKET: kolon denetlenmedi, RPC çağrılmadı, hiçbir şey yazılmadı.')
  console.log(`${geriAl ? 'GERİ ALMA' : 'HEDEF'}: ${TABLO}.${KOLON} · ${satirlar.length} satır · ${yaz ? 'YAZIM' : 'KURU KOŞU'}`)
  const kuru = await yukle(satirlar, true)
  console.log(`RPC kuru koşu: ${JSON.stringify(kuru.ozet)}`)
  const sorun = raporDenetle(kuru, satirlar.length)
  if (sorun.length) throw new Error(`KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
  if (!yaz) return console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.')

  mkdirSync(cikti, { recursive: true })
  const damga = new Date().toISOString().replace(/[:.]/g, '-')
  const yedek = join(cikti, `yedek-${TABLO}-${KOLON}-${damga}.json`)
  if (!geriAl) writeFileSync(yedek, JSON.stringify({ tablo: TABLO, kiraci, satirlar: aileler.map((x) => ({ kod: x.kod, [KOLON]: x[KOLON] ?? null })) }, null, 1))
  console.log(geriAl ? 'Geri alma: yedek yeniden yazılmadı.' : `Yedek: ${yedek}`)
  const r = await yukle(satirlar, false)
  writeFileSync(join(cikti, `yazim-${TABLO}-${KOLON}-${damga}.json`), JSON.stringify(r, null, 1))
  const sonra = await istek(`${TABLO}?select=kod,${KOLON}&tenant_id=eq.${k}&limit=1000`)
  const yanlis = satirlar.filter((s) => JSON.stringify(sonra.find((x) => x.kod === s.kod)?.[KOLON]) !== JSON.stringify(s[KOLON]))
  if (yanlis.length) throw new Error(`YAZILDI ama ${yanlis.length} satır istenen değerde değil (yedek: ${yedek})`)
  console.log(`YAZILDI ve doğrulandı: ${JSON.stringify(r.ozet)}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => { console.error(e.message); process.exit(1) })
}
