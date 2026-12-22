#!/usr/bin/env node
/**
 * OPS-796 / KTL-184: `noise_level_db_a` alanını (19 Lineo Quiet modeli) güncel katalogdaki gövde sesine (3 m Lp, dB(A)) düzeltir. İKİ HEDEF, AYRI KOŞUM:
 *   --hedef unopim : YEREL UnoPIM (localhost:8000; canlıya çıkmaz). GET → yedek → values.common klonu + yalnız size alanları → PUT → GET doğrulama.
 *                    (UnoPIM PUT values.common'ı TAMAMEN değiştirir; bu yüzden tüm values klonlanır; emsal egri-unopim-yaz.mjs.)
 *   --hedef canli  : katalog_model.teknik jsonb, tek yazım yolu `katalog_yukle` RPC (karar 413). Tam teknik okunur, yalnız noise_level_db_a sayısı
 *                    değişir, tamamı geri gönderilir (satır güncellemesi jsonb'yi bütün olarak değiştirir). Kuru koşu → yedek → yazım → son denetim.
 * Her iki hedefte BAYATLIK kapısı: okunan değer ne `simdi` ne `yeni` ise o alan YAZILMAZ ve koşum durur (biri ölçümden sonra değiştirmiş).
 * VARSAYILAN KURU KOŞU; `--uygula` yalnız OPS'ta, Recep listeyi gördükten ve "yaz" dedikten sonra. Geri alma: yedek dosyasındaki ilk değerler.
 *
 * Kullanım:
 *   node scripts/icerik-hatti/ses-duzelt.mjs --hedef unopim --yedek <yedek.json> [--sadece VRT-15261] [--uygula]
 *   node --env-file=<.env> scripts/icerik-hatti/ses-duzelt.mjs --hedef canli --kiraci <uuid> --yedek <yedek.json> [--uygula]
 */
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { argumanlar, canliTeknik, degisenAnahtarlar, dbOku, modelKarari, unopimDeger, veriIhlalleri } from './ses-duzelt-kurallar.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
const bekle = (ms) => new Promise((r) => setTimeout(r, ms))
export const veriOku = (yol = join(BURASI, 'ses-duzelt-veri.json')) => {
  const v = JSON.parse(readFileSync(yol, 'utf8'))
  const h = veriIhlalleri(v)
  if (h.length) throw new Error(`veri dosyası geçersiz:\n  ${h.join('\n  ')}`)
  return v
}

async function unopimKos(a, veri) {
  const require = createRequire(import.meta.url)
  const KOK = process.env.UNOPIM_KOK || 'http://localhost:8000'
  if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(KOK)) throw new Error(`DUR: UNOPIM_KOK yalnız yerel adres olabilir (${KOK})`)
  let jeton = null
  const token = async () => {
    if (jeton) return jeton
    const sir = require(process.env.UNOPIM_SIR || 'C:/tmp/pim-unopim/.sirlar/api-anahtari.json')
    const r = await fetch(`${KOK}/oauth/token`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ grant_type: 'password', ...sir }) })
    if (!r.ok) throw new Error(`token ${r.status}`)
    jeton = (await r.json()).access_token
    return jeton
  }
  const api = async (method, yol, govde) => {
    for (let d = 0; d < 12; d++) {
      await bekle(400)
      const r = await fetch(`${KOK}${yol}`, { method, headers: { authorization: `Bearer ${await token()}`, accept: 'application/json', ...(govde ? { 'content-type': 'application/json' } : {}) }, body: govde ? JSON.stringify(govde) : undefined })
      if (r.status !== 429) return r
      await bekle(5000 * (d + 1))
    }
    throw new Error('429 aşılamadı')
  }
  mkdirSync(dirname(resolve(a.yedek)), { recursive: true })
  const yedek = existsSync(a.yedek) ? JSON.parse(readFileSync(a.yedek, 'utf8')) : { tarih: new Date().toISOString(), not: 'Yazım ÖNCESİ tam ürün (GET products/<sku>). Geri alma: values.common.noise_level_db_a eski değerlere PUT.', urunler: {} }
  const rapor = []
  for (const [sku, alanlar] of Object.entries(veri.modeller)) {
    if (a.sadece && a.sadece !== sku) continue
    const g = await api('GET', `/api/v1/rest/products/${encodeURIComponent(sku)}`)
    if (g.status === 404) { rapor.push({ sku, durum: 'unopimde-yok' }); continue }
    if (!g.ok) { rapor.push({ sku, durum: 'okunamadi', http: g.status }); console.log(sku, 'okunamadı', g.status, 'DUR'); break }
    const once = await g.json()
    if (!yedek.urunler[sku]) yedek.urunler[sku] = once
    const ortak = once.values?.common ?? {}
    const kararlar = modelKarari(alanlar, Object.fromEntries(Object.keys(alanlar).map((k) => [k, dbOku(ortak[k])])))
    if (kararlar.some((k) => k.durum === 'bayat')) { rapor.push({ sku, durum: 'bayat', kararlar }); console.log(sku, 'BAYAT: okunan değer ne şimdiki ne yeni, DUR'); break }
    const yazilacak = kararlar.filter((k) => k.durum === 'yazilacak')
    if (!yazilacak.length) { rapor.push({ sku, durum: 'degisiklik-yok' }); continue }
    if (!a.uygula) { rapor.push({ sku, durum: 'kuru-yazilacak', alanlar: yazilacak.map((k) => `${k.alan} ${k.simdi}→${k.yeni}`) }); continue }
    writeFileSync(a.yedek, JSON.stringify(yedek))
    const v = JSON.parse(JSON.stringify(once.values))
    v.common = { ...(v.common || {}) }
    for (const k of yazilacak) v.common[k.alan] = unopimDeger(k.yeni)
    const govde = { sku, parent: once.parent ?? null, family: once.family, additional: once.additional ?? null, status: once.status, values: v }
    const p = await api('PUT', `/api/v1/rest/products/${encodeURIComponent(sku)}`, govde)
    if (!p.ok) { rapor.push({ sku, durum: 'yazim-hatasi', http: p.status, govde: (await p.text()).slice(0, 300) }); console.log(sku, 'yazım hatası', p.status, 'DUR'); break }
    const sonra = await (await api('GET', `/api/v1/rest/products/${encodeURIComponent(sku)}`)).json()
    const eslesti = yazilacak.every((k) => dbOku(sonra.values?.common?.[k.alan]) === k.yeni)
    const hedefDisi = degisenAnahtarlar(once.values?.common, sonra.values?.common).filter((k) => !yazilacak.some((y) => y.alan === k))
    rapor.push({ sku, durum: 'yazildi', geriOkumaEslesti: eslesti, hedefDisiDegisen: hedefDisi })
    if (!eslesti || hedefDisi.length) { console.log(sku, 'DOĞRULAMA BAŞARISIZ, DUR', hedefDisi.join(',')); break }
  }
  writeFileSync(a.yedek, JSON.stringify(yedek))
  const sayim = rapor.reduce((s, r) => { s[r.durum] = (s[r.durum] || 0) + 1; return s }, {})
  writeFileSync(a.yedek.replace(/\.json$/, '') + (a.uygula ? '-rapor.json' : '-kuru-rapor.json'), JSON.stringify({ tarih: new Date().toISOString(), rapor }, null, 1))
  console.log(a.uygula ? 'YAZIM' : 'KURU KOŞU', '| unopim |', JSON.stringify(sayim))
  if (rapor.some((r) => ['yazim-hatasi', 'okunamadi', 'bayat'].includes(r.durum) || r.geriOkumaEslesti === false || r.hedefDisiDegisen?.length)) process.exitCode = 1
}

async function canliKos(a, veri) {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const sr = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !sr) throw new Error('SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const baslik = { apikey: sr, Authorization: `Bearer ${sr}`, 'Content-Type': 'application/json' }
  const istek = async (yol, secenek = {}) => {
    const r = await fetch(`${url}/rest/v1/${yol}`, { ...secenek, headers: baslik, signal: AbortSignal.timeout(30000) })
    const g = await r.json().catch(() => null)
    if (!r.ok) throw new Error(`${yol.split('?')[0]}: HTTP ${r.status} ${g?.message ?? ''} ${g?.details ?? ''}`)
    return g
  }
  const yukle = (satirlar, kuru) => istek('rpc/katalog_yukle', { method: 'POST', body: JSON.stringify({ p_tenant_id: a.kiraci, p_tablo: 'katalog_model', p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }) })
  const skular = Object.keys(veri.modeller).filter((s) => !a.sadece || a.sadece === s)
  const oku = () => istek(`katalog_model?select=*&tenant_id=eq.${encodeURIComponent(a.kiraci)}&sku=in.(${skular.join(',')})&order=sku`)
  const once = await oku()
  const yok = skular.filter((s) => !once.some((m) => m.sku === s))
  if (yok.length) console.log(`canlıda olmayan model (atlanır): ${yok.join(', ')}`)
  const satirlar = []
  for (const m of once) {
    const alanlar = veri.modeller[m.sku]
    const kararlar = modelKarari(alanlar, Object.fromEntries(Object.keys(alanlar).map((k) => [k, dbOku(m.teknik?.[k])])))
    const bayat = kararlar.filter((k) => k.durum === 'bayat')
    if (bayat.length) throw new Error(`BAYAT: ${m.sku} ${bayat.map((k) => `${k.alan} okunan ${k.okunan} (beklenen ${k.simdi} ya da ${k.yeni})`).join('; ')}`)
    if (kararlar.some((k) => k.durum === 'yazilacak')) satirlar.push({ sku: m.sku, teknik: canliTeknik(m.teknik ?? {}, kararlar) })
  }
  console.log(`HEDEF: katalog_model.teknik · ${satirlar.length} model güncellenecek (${skular.length - yok.length - satirlar.length} zaten yeni) · ${a.uygula ? 'YAZIM' : 'KURU KOŞU'}`)
  if (!satirlar.length) return console.log('Yazılacak satır yok.')
  const kuru = await yukle(satirlar, true)
  console.log(`RPC kuru koşu: ${JSON.stringify(kuru.ozet)}`)
  const sorun = []
  if (!kuru.ok || kuru.ozet?.hata) for (const s of kuru.satirlar ?? []) if (s.hatalar?.length) sorun.push(`${s.sira}: ${s.hatalar.join('; ')}`)
  if (kuru.ozet?.ekle) sorun.push(`${kuru.ozet.ekle} satır ekleniyor (yalnız güncelleme beklenir)`)
  if (kuru.ozet?.sil) sorun.push(`${kuru.ozet.sil} satır siliniyor`)
  for (const s of kuru.satirlar ?? []) { const fazla = Object.keys(s.fark ?? {}).filter((k) => k !== 'teknik' && k !== 'sku'); if (fazla.length) sorun.push(`satır ${s.sira}: hedef dışı kolon: ${fazla.join(', ')}`) }
  if (sorun.length) throw new Error(`KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
  if (!a.uygula) return console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.')
  mkdirSync(dirname(resolve(a.yedek)), { recursive: true })
  writeFileSync(a.yedek, JSON.stringify({ tablo: 'katalog_model', kiraci: a.kiraci, satirlar: once.filter((m) => satirlar.some((s) => s.sku === m.sku)).map((m) => ({ sku: m.sku, teknik: m.teknik })) }, null, 1))
  console.log(`Yedek: ${a.yedek}`)
  const r = await yukle(satirlar, false)
  const sonra = await oku()
  const sorunlar = []
  for (const m of once) {
    const y = sonra.find((x) => x.sku === m.sku)
    const hedef = satirlar.find((s) => s.sku === m.sku)
    if (!y) { sorunlar.push(`${m.sku}: satır yok`); continue }
    const beklenen = hedef ? hedef.teknik : m.teknik
    const fark = degisenAnahtarlar(beklenen, y.teknik)
    if (fark.length) sorunlar.push(`${m.sku}: teknik beklenenden farklı (${fark.join(', ')})`)
  }
  if (sorunlar.length) throw new Error(`YAZILDI ama son denetim uyarıyor (yedek: ${a.yedek})\n  ${sorunlar.join('\n  ')}`)
  console.log(`YAZILDI ve doğrulandı: ${JSON.stringify(r.ozet)}`)
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  const veri = veriOku(a.veri)
  await (a.hedef === 'unopim' ? unopimKos(a, veri) : canliKos(a, veri))
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => { console.error(e.message); process.exit(1) })
}
