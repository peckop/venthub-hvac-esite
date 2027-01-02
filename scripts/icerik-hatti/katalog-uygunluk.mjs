#!/usr/bin/env node
/**
 * KTL-398: fan uygunluk paketi (KTL-397 tek paketi; Hesapla fan önerisi sıralamasını besler).
 *  1) SERİ: `katalog_aile.seri_kaydi` jsonb içine TEK anahtar `uygunluk` ekler (motorKonumu, yagMutfak, ozelAmac, kaynak).
 *     Mevcut anahtarların hiçbiri silinmez ya da değişmez; `seri_kaydi` null olan aileler DOKUNULMAZ (ayrı karar, veri dosyası `seriKaydiBos`).
 *  2) MODEL: `katalog_model.teknik` içine TEK anahtar `max_conveyed_air_temp_c` (taşınan hava sıcaklığı üst sınırı) ekler; yalnız belgenin
 *     taşınan havayı açıkça yazdığı modeller (veri dosyası `model.kurallar`). `max_operating_temperature_c` ve `max_ambient_temp_c` DEĞİŞMEZ.
 * Bekletilen aileler (Mevzuat cevabı: CA MD, CA V0) hiçbir aşamada yazılmaz. Her canlı aile veri dosyasında tam bir kovaya düşmelidir
 * (seri / bekletilen / seriKaydiBos / arastirilmadi / kapsamDisi); düşmeyen aile kuru koşuyu durdurur.
 *
 * Tek yazım yolu `katalog_yukle` RPC'sidir (karar 413). Varsayılan KURU KOŞU; `--yaz` yalnız OPS'ta, Recep "yaz" dedikten sonra.
 * Geri alma: `--geri-al <yedek.json>` yedekteki önceki `seri_kaydi` / `teknik` değerlerini aynen geri yazar.
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/icerik-hatti/katalog-uygunluk.mjs --kiraci <uuid> --cikti <dizin> [--yaz] [--geri-al <yedek.json>]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { jsonbEsit } from './jsonb-esit.mjs'
import { atlandiDurdur, atlandiHatalari } from '../db/product-data/atlandi-denetimi.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
export const MODEL_ALANI = 'max_conveyed_air_temp_c'
export const veriOku = (yol = join(BURASI, 'veri', 'katalog-uygunluk.json')) => JSON.parse(readFileSync(yol, 'utf8'))

/** Her canlı aile tam bir kovada olmalı; hatalar dizisi döner (boş = temiz). */
export function kovaDenetle(veri, canliKodlar) {
  const kovalar = {
    seri: Object.keys(veri.seri), bekletilen: veri.bekletilen.aileler, seriKaydiBos: Object.keys(veri.seriKaydiBos.aileler),
    arastirilmadi: veri.arastirilmadi, kapsamDisi: veri.kapsamDisi,
  }
  const sayac = new Map()
  for (const [kova, kodlar] of Object.entries(kovalar)) for (const k of kodlar) sayac.set(k, [...(sayac.get(k) ?? []), kova])
  const h = []
  for (const k of canliKodlar) if (!sayac.has(k)) h.push(`${k}: hiçbir kovada yok`)
  for (const [k, kv] of sayac) {
    if (kv.length > 1) h.push(`${k}: birden çok kovada (${kv.join(', ')})`)
    if (!canliKodlar.includes(k)) h.push(`${k}: canlıda yok`)
  }
  const soz = veri.sozluk
  for (const [k, u] of Object.entries(veri.seri)) {
    if (!soz.motorKonumu.includes(u.motorKonumu)) h.push(`${k}: motorKonumu sözlük dışı (${u.motorKonumu})`)
    if (!soz.yagMutfak.includes(u.yagMutfak)) h.push(`${k}: yagMutfak sözlük dışı (${u.yagMutfak})`)
    for (const o of u.ozelAmac) if (!soz.ozelAmac.includes(o)) h.push(`${k}: ozelAmac sözlük dışı (${o})`)
    if (!u.kaynak) h.push(`${k}: kaynak (belge ve sayfa) boş`)
  }
  return h
}

/** Seri aşaması: yalnız `seri_kaydi` nesne olan ve veri dosyasında `seri` kovasında olan aileler; yalnız `uygunluk` anahtarı eklenir/değişir. */
export function seriSatirlari(canli, veri) {
  const satirlar = []
  for (const a of canli) {
    const u = veri.seri[a.kod]
    if (!u) continue
    if (!a.seri_kaydi || typeof a.seri_kaydi !== 'object' || Array.isArray(a.seri_kaydi)) throw new Error(`${a.kod}: seri_kaydi nesne değil (seriKaydiBos kovasında olmalı)`)
    const yeni = { motorKonumu: u.motorKonumu, yagMutfak: u.yagMutfak, ozelAmac: u.ozelAmac, kaynak: u.kaynak, ...(u.not ? { not: u.not } : {}) }
    if (jsonbEsit(a.seri_kaydi.uygunluk, yeni)) continue
    satirlar.push({ kod: a.kod, seri_kaydi: { ...a.seri_kaydi, uygunluk: yeni } })
  }
  return satirlar
}

/** Model aşaması: kurala uyan modellere `max_conveyed_air_temp_c` ekler; beklenen sayı tutmazsa hata. */
export function modelSatirlari(modellerAileBazinda, kurallar) {
  const satirlar = []
  const hatalar = []
  for (const k of kurallar) {
    const liste = modellerAileBazinda[k.aile] ?? []
    const secili = liste.filter((m) => {
      if (k.secim.haric_sku?.includes(m.sku)) return false
      if (k.secim.ad_tr_eslesme) return m.ad_tr.includes(k.secim.ad_tr_eslesme) && Number(m.teknik?.phase) === 3
      return true
    })
    if (secili.length !== k.beklenen) hatalar.push(`${k.aile}: ${secili.length} model seçildi, beklenen ${k.beklenen}`)
    for (const m of secili) {
      const deger = typeof k.deger === 'number' ? k.deger : Number(m.teknik?.max_operating_temperature_c)
      if (!Number.isFinite(deger)) { hatalar.push(`${m.sku}: değer çözülemedi`); continue }
      if (m.teknik?.[MODEL_ALANI] === deger) continue
      satirlar.push({ sku: m.sku, teknik: { ...(m.teknik ?? {}), [MODEL_ALANI]: deger } })
    }
  }
  return { satirlar, hatalar }
}

/** Kuru koşu raporu: yalnız güncelleme, silme/ekleme yok, hedef dışı kolon yok. */
export function raporDenetle(rapor, adet, kolon) {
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
    const fazla = Object.keys(s.fark ?? {}).filter((k) => k !== kolon && k !== 'kod' && k !== 'sku')
    if (fazla.length) h.push(`satır ${s.sira}: hedef dışı kolon değişiyor: ${fazla.join(', ')}`)
  }
  return h
}

const DEGERLI = ['kiraci', 'cikti', 'geri-al']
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
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) throw new Error('SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const baslik = { apikey: anahtar, Authorization: `Bearer ${anahtar}`, 'Content-Type': 'application/json' }
  const istek = async (yol, secenek = {}) => {
    const r = await fetch(`${url}/rest/v1/${yol}`, { ...secenek, headers: baslik, signal: AbortSignal.timeout(30000) })
    const g = await r.json().catch(() => null)
    if (!r.ok) throw new Error(`${yol.split('?')[0]}: HTTP ${r.status} ${g?.message ?? ''}`)
    return g
  }
  const yukle = (tablo, satirlar, kuru) => istek('rpc/katalog_yukle', {
    method: 'POST',
    body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: tablo, p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
  })
  const veri = veriOku()
  const aileler = await istek(`katalog_aile?select=id,kod,seri_kaydi&tenant_id=eq.${encodeURIComponent(kiraci)}&order=kod`)
  const sorun = kovaDenetle(veri, aileler.map((x) => x.kod))
  if (sorun.length) throw new Error(`SINIFLANDIRMA REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
  const kodlar = [...new Set(veri.model.kurallar.map((k) => k.aile))]
  const idKod = Object.fromEntries(aileler.map((x) => [x.id, x.kod]))
  const modeller = await istek(`katalog_model?select=sku,ad_tr,teknik,aile_id&tenant_id=eq.${encodeURIComponent(kiraci)}&aile_id=in.(${aileler.filter((x) => kodlar.includes(x.kod)).map((x) => x.id).join(',')})&order=sku`)
  const aileBazinda = {}
  for (const m of modeller) (aileBazinda[idKod[m.aile_id]] ??= []).push(m)

  const geriAl = a['geri-al']
  let seri, model
  if (geriAl) {
    const y = JSON.parse(readFileSync(geriAl, 'utf8'))
    if (y.kiraci !== kiraci || !Array.isArray(y.seri) || !Array.isArray(y.model)) throw new Error('yedek dosyası bu iş ya da kiracı için değil')
    seri = y.seri.map((s) => ({ kod: s.kod, seri_kaydi: s.seri_kaydi }))
    model = y.model.map((m) => ({ sku: m.sku, teknik: m.teknik }))
  } else {
    seri = seriSatirlari(aileler, veri)
    const m = modelSatirlari(aileBazinda, veri.model.kurallar)
    if (m.hatalar.length) throw new Error(`MODEL SEÇİMİ REDDEDİLDİ\n  ${m.hatalar.join('\n  ')}`)
    model = m.satirlar
  }
  console.log(`${geriAl ? 'GERİ ALMA' : 'HEDEF'}: seri ${seri.length} aile · model ${model.length} satır · ${yaz ? 'YAZIM' : 'KURU KOŞU'}`)
  const kuruSeri = seri.length ? await yukle('katalog_aile', seri, true) : null
  const kuruModel = model.length ? await yukle('katalog_model', model, true) : null
  const hata = [...(kuruSeri ? raporDenetle(kuruSeri, seri.length, 'seri_kaydi') : []), ...(kuruModel ? raporDenetle(kuruModel, model.length, 'teknik') : [])]
  console.log(`RPC kuru koşu: seri ${JSON.stringify(kuruSeri?.ozet)} · model ${JSON.stringify(kuruModel?.ozet)}`)
  if (hata.length) throw new Error(`KURU KOŞU REDDEDİLDİ\n  ${hata.join('\n  ')}`)
  if (!yaz) return console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.')

  mkdirSync(cikti, { recursive: true })
  const damga = new Date().toISOString().replace(/[:.]/g, '-')
  const yedek = join(cikti, `yedek-uygunluk-${damga}.json`)
  if (!geriAl) {
    const ilgiliKod = new Set(seri.map((s) => s.kod))
    const ilgiliSku = new Set(model.map((m) => m.sku))
    writeFileSync(yedek, JSON.stringify({
      kiraci,
      seri: aileler.filter((x) => ilgiliKod.has(x.kod)).map((x) => ({ kod: x.kod, seri_kaydi: x.seri_kaydi })),
      model: modeller.filter((x) => ilgiliSku.has(x.sku)).map((x) => ({ sku: x.sku, teknik: x.teknik })),
    }, null, 1))
  }
  console.log(geriAl ? 'Geri alma: yedek yeniden yazılmadı.' : `Yedek: ${yedek}`)
  const r1 = seri.length ? await yukle('katalog_aile', seri, false) : null
  const r2 = model.length ? await yukle('katalog_model', model, false) : null
  writeFileSync(join(cikti, `yazim-uygunluk-${damga}.json`), JSON.stringify({ seri: r1, model: r2 }, null, 1))
  const sonraA = await istek(`katalog_aile?select=kod,seri_kaydi&tenant_id=eq.${encodeURIComponent(kiraci)}&kod=in.(${seri.map((s) => s.kod).join(',')})`)
  const yanlisA = seri.filter((s) => !jsonbEsit(sonraA.find((x) => x.kod === s.kod)?.seri_kaydi, s.seri_kaydi))
  const sonraM = model.length ? await istek(`katalog_model?select=sku,teknik&tenant_id=eq.${encodeURIComponent(kiraci)}&sku=in.(${model.map((m) => m.sku).join(',')})`) : []
  const yanlisM = model.filter((m) => !jsonbEsit(sonraM.find((x) => x.sku === m.sku)?.teknik, m.teknik))
  if (yanlisA.length || yanlisM.length) throw new Error(`YAZILDI ama ${yanlisA.length} aile, ${yanlisM.length} model istenen değerde değil (yedek: ${yedek})`)
  atlandiDurdur(r1?.ozet)
  atlandiDurdur(r2?.ozet)
  console.log(`YAZILDI ve doğrulandı: seri ${JSON.stringify(r1?.ozet)} · model ${JSON.stringify(r2?.ozet)}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => { console.error(e.message); process.exit(1) })
}
