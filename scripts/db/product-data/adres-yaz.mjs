#!/usr/bin/env node
/**
 * OPS-ONAY-NO: 813
 * OPS-ONAY-MANIFEST-SHA256: ee16175326bc6bbb0a13a12092f270e860017cf24f169cb99300565449e9a9a4
 * MODEL ADRES DÜZELTMESİ (KTL-209; OPS emri 22 Aralık; yalnız hazırla, kuru koş, YAZMA): ölçü değişince eskimiş 9 modelin 18 adresi (slug_tr, slug_en)
 * canlıdaki ölçüye uydurulur. Kaynak: `adres-manifest.json`; kurallar (saf, testli): `adres-kurallar.mjs`.
 * Yayındaki adres değiştirilemediği için her model üç adımda gider: taslağa çek → adresi yaz → yeniden yayınla (her adım kendi RPC çağrısı, önce kuru koşu).
 * Bir adım hata verirse model hemen yayına geri alınır (adres eskide kalır); yazım sırasında yedek (önceki durum ve adresler) diske yazılır.
 * Modeller yazım sırasında birkaç saniye taslakta kalır (vitrin: sayfa yok). Önizleme müşteriye açık değil (OPS hükmü).
 *
 * VARSAYILAN = KURU KOŞU: canlıdan yalnız okur, RPC `p_kuru_kosu: true` ile yalnız ilk adımı (taslağa çek) doğrular; sonraki adımlar adresin
 * yayından çıktıktan sonra yazılabilmesine bağlı olduğu için ancak yazım sırasında, adım adım ve her biri önce kuru koşuyla doğrulanır.
 * Yazım yalnız onay anahtarı (`_ops-onay.mjs`) + `--beklenen-ozet` ile ve Recep'in "yaz" sözü sonrası OPS tarafından koşulur. Katalog penceresi koşmaz.
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/adres-yaz.mjs --cikti <dizin> [--apply --beklenen-ozet <sha256> | --rollback <yedek.json> --beklenen-ozet <sha256>]
 *   Ortam: SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL), SUPABASE_SERVICE_ROLE_KEY. Çıkış: 0 temiz · 1 yazım/doğrulama hatası · 2 girdi · 3 ön koşul ihlali.
 */
import { betikIsNo, onayDurumu } from './_ops-onay.mjs'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { ONAYLI_KIRACI, adimKarari, adimSatiri, baslangicKarari, cakismalar, manifestIhlalleri, yayinOnKosulIhlalleri, yedekIhlalleri } from './adres-kurallar.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
const sha = (x) => createHash('sha256').update(x).digest('hex')
const damga = () => new Date().toISOString().replace(/[:.]/g, '-')
const KOLON = 'sku,durum,slug_tr,slug_en'

export function argumanlar(argv) {
  const a = { apply: false }
  const degerli = ['cikti', 'rollback', 'manifest', 'kiraci', 'beklenen-ozet']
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

/** Yazım onayı YAZIMIN YAPILDIĞI işlevde aranır (duzeltme4-yaz.mjs deseni). */
export function yazimOnayi(a, manifest, manifestSha) {
  if (!a.apply && !a.rollback) return
  if (!a['beklenen-ozet']) throw new Error('YAZIM ONAYI YOK (--beklenen-ozet <sha256> zorunlu: OPS kartta onaylanan manifest özetini verir)')
  if (a['beklenen-ozet'] !== manifestSha) throw new Error(`YAZIM ONAYI YOK (verilen --beklenen-ozet ${a['beklenen-ozet'].slice(0, 12)}… diskteki manifestle (${manifestSha.slice(0, 12)}…) uyuşmuyor: onay geçersiz, yeniden sorulur)`)
  const d = onayDurumu([a.rollback ? '--rollback' : '--apply'], process.env, undefined, { isNo: betikIsNo(fileURLToPath(import.meta.url)) })
  if (!d.izin) throw new Error(`YAZIM ONAYI YOK (${d.sebep}): canlı yazım yalnız OPS penceresinde, Recep "yaz" dedikten sonra koşulur`)
  if (d.yol === 'anahtar') return
  if (a.manifest || a.kiraci) throw new Error('YAZIM ONAYI YOK (yazılı onay yolunda --manifest/--kiraci ile paket değiştirilemez)')
  const ham = readFileSync(join(BURASI, 'adres-manifest.json'), 'utf8')
  const beklenen = /^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(readFileSync(fileURLToPath(import.meta.url), 'utf8'))?.[1]
  if (!beklenen || beklenen !== sha(ham.replace(/\r\n/g, '\n')) || JSON.stringify(manifest) !== JSON.stringify(JSON.parse(ham)) || manifestSha !== beklenen) {
    throw new Error('YAZIM ONAYI YOK (manifest onaylı pakette değil: diskteki adres-manifest.json özeti başlıktaki OPS-ONAY-MANIFEST-SHA256 ile ya da yazılacak içerikle eşleşmiyor; yeni içerik yeni onay ister)')
  }
  const ihlal = manifestIhlalleri(manifest)
  if (ihlal.length) throw new Error(`YAZIM ONAYI YOK (manifest ihlali: ${ihlal.join('; ')})`)
}

/** RPC raporunu denetler (tek satırlık adım): hata yok, bir satır güncellenir, ekleme/silme yok. */
export function rpcDenetle(rapor, adet) {
  const h = []
  const o = rapor?.ozet ?? {}
  if (!rapor?.ok || o.hata) {
    for (const s of rapor?.satirlar ?? []) if (s.hatalar?.length) h.push(`satır ${s.sira}: ${s.hatalar.join('; ')}`)
    if (!h.length) h.push(`rapor başarısız: ${JSON.stringify(o)}`)
  }
  if (o.toplam !== adet) h.push(`satır sayısı ${o.toplam}, beklenen ${adet}`)
  if (o.ekle) h.push(`${o.ekle} satır ekleniyor (yalnız güncelleme beklenir)`)
  if (o.sil) h.push(`${o.sil} satır siliniyor`)
  return h
}

export async function canli(a, manifest, manifestSha) {
  yazimOnayi(a, manifest, manifestSha)
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) throw new Error('SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const kiraci = a.kiraci ?? ONAYLI_KIRACI
  const baslik = { apikey: anahtar, Authorization: `Bearer ${anahtar}`, 'Content-Type': 'application/json' }
  const istek = async (yol, secenek = {}) => {
    const r = await fetch(`${url}/rest/v1/${yol}`, { ...secenek, headers: baslik, signal: AbortSignal.timeout(30000) })
    const g = await r.json().catch(() => null)
    if (!r.ok) throw new Error(`${yol.split('?')[0]}: HTTP ${r.status} ${g?.message ?? ''}`)
    return g
  }
  const yukle = (satirlar, kuru) => istek('rpc/katalog_yukle', {
    method: 'POST',
    body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: 'katalog_model', p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
  })
  const oku = async (skular) => {
    const out = new Map()
    for (let i = 0; i < skular.length; i += 40) {
      const dilim = skular.slice(i, i + 40)
      for (const m of await istek(`katalog_model?select=${KOLON}&tenant_id=eq.${encodeURIComponent(kiraci)}&sku=in.(${dilim.join(',')})`)) out.set(m.sku, m)
    }
    return out
  }
  /** Yeni adresler başka bir modelde var mı: adres adaylarıyla canlıdaki tüm model adresleri karşılaştırılır. */
  const digerAdresler = async () => {
    const yeniTr = manifest.modeller.map((r) => r.slug_tr.yeni)
    const yeniEn = manifest.modeller.map((r) => r.slug_en.yeni)
    const t = await istek(`katalog_model?select=${KOLON}&tenant_id=eq.${encodeURIComponent(kiraci)}&slug_tr=in.(${yeniTr.join(',')})`)
    const e = await istek(`katalog_model?select=${KOLON}&tenant_id=eq.${encodeURIComponent(kiraci)}&slug_en=in.(${yeniEn.join(',')})`)
    return [...t, ...e]
  }
  /** Yayına geri dönüş ön koşulları (görsel + satıştaki modelde geçerli standart fiyat): canlıdan okunur. */
  const onKosul = async (skular) => {
    const idler = await istek(`katalog_model?select=sku,id,teklif_modu&tenant_id=eq.${encodeURIComponent(kiraci)}&sku=in.(${skular.join(',')})`)
    const ids = idler.map((m) => m.id).join(',')
    const gorseller = ids ? await istek(`katalog_model_gorsel?select=model_id&tenant_id=eq.${encodeURIComponent(kiraci)}&durum=neq.arsiv&model_id=in.(${ids})`) : []
    const fiyatlar = ids ? await istek(`katalog_model_fiyat?select=model_id,liste_id,net,durum,gecerli_bas,gecerli_bit&tenant_id=eq.${encodeURIComponent(kiraci)}&model_id=in.(${ids})`) : []
    const listeler = await istek(`katalog_fiyat_listesi?select=id&tenant_id=eq.${encodeURIComponent(kiraci)}&kod=eq.standart&aktif=eq.true&durum=neq.arsiv`)
    const std = new Set(listeler.map((l) => l.id))
    return idler.flatMap((m) => yayinOnKosulIhlalleri(m, gorseller.filter((g) => g.model_id === m.id).length, fiyatlar.filter((f) => f.model_id === m.id), std))
  }
  mkdirSync(a.cikti, { recursive: true })

  /* GERİ ALMA: yedekteki modeller yeni adresteyse eski adrese döner (yine üç adım). */
  if (a.rollback) {
    const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
    if (y.kiraci !== kiraci || !Array.isArray(y.modeller)) throw new Error('yedek dosyası bu iş ya da kiracı için değil')
    if (y.manifestSha256 !== manifestSha) throw new Error('YAZIM ONAYI YOK (yedek bu manifestin yazımından değil)')
    const yIhlal = yedekIhlalleri(y, manifest)
    if (yIhlal.length) throw new Error(`YAZIM ONAYI YOK (yedek manifestle uyuşmuyor: ${yIhlal.join('; ')})`)
    const ters = { modeller: manifest.modeller.filter((r) => y.modeller.some((u) => u.sku === r.sku)).map((r) => ({ ...r, slug_tr: { eski: r.slug_tr.yeni, yeni: r.slug_tr.eski }, slug_en: { eski: r.slug_en.yeni, yeni: r.slug_en.eski } })) }
    // yedekteki günlük: bu betiğin taslağa çektiği modeller. Başka sebeple taslakta olan model geri almada da yayına çıkarılmaz.
    const gunluk = y.taslagaCekilen ?? []
    if (!Array.isArray(gunluk) || gunluk.some((sku) => !y.modeller.some((u) => u.sku === sku))) throw new Error('YAZIM ONAYI YOK (yedekteki taslagaCekilen günlüğü yedeğin modellerinden biri değil)')
    const sonuc = await adimAdim(ters, oku, yukle, a.cikti, new Set(gunluk), () => {})
    console.log(`GERİ ALMA TAMAM: ${sonuc.bitti} model eski adrese döndü · atlanan ${JSON.stringify(sonuc.atlanan)}`)
    return sonuc.hata ? 1 : 0
  }

  const mevcut = await oku(manifest.modeller.map((r) => r.sku))
  const rapor = manifest.modeller.map((r) => ({ sku: r.sku, ...baslangicKarari(mevcut.get(r.sku), r) }))
  const cakisma = cakismalar(manifest, await digerAdresler())
  const plan = { uretim: new Date().toISOString(), manifestSha256: manifestSha, satirlar: rapor, cakisma }
  plan.planSha256 = sha(JSON.stringify({ rapor, cakisma }))
  writeFileSync(join(a.cikti, 'plan-adres.json'), JSON.stringify(plan, null, 1))
  const say = rapor.reduce((m, r) => ({ ...m, [r.adim]: (m[r.adim] ?? 0) + 1 }), {})
  console.log(`HEDEF canlı katalog_model adresleri · ${manifest.modeller.length} model · ${manifest.modeller.length * 2} adres`)
  console.log(`SAYIM ${JSON.stringify(say)} · ÇAKIŞMA ${cakisma.length}`)
  console.log(`PARMAK İZİ manifest ${manifestSha} · plan ${plan.planSha256}`)
  for (const r of rapor) console.log(`  ${r.adim.padEnd(12)} ${r.sku}${r.neden ? ` — ${r.neden}` : ''}`)
  const onKosulIhlal = await onKosul(manifest.modeller.map((r) => r.sku))
  for (const i of onKosulIhlal) console.log(`  ÖN KOŞUL ${i}`)
  const durdur = rapor.filter((r) => r.adim === 'kilit')
  if (durdur.length || cakisma.length || onKosulIhlal.length) { console.error(`⛔ ÖN KOŞUL İHLALİ — HİÇ YAZILMADI: kilit ${durdur.map((r) => r.sku).join(', ') || '-'} · çakışma ${cakisma.join('; ') || '-'} · yayına dönüş ön koşulu ${onKosulIhlal.join('; ') || '-'}`); return 3 }
  const ilk = manifest.modeller.filter((r) => rapor.find((x) => x.sku === r.sku).adim === 'taslaga-cek')
  if (ilk.length) {
    const satirlar = ilk.map((r) => adimSatiri('taslaga-cek', r))
    const kuru = await yukle(satirlar, true)
    const sorun = rpcDenetle(kuru, satirlar.length)
    console.log(`RPC kuru koşu (1. adım: taslağa çek, ${satirlar.length} model): ${JSON.stringify(kuru.ozet)}`)
    if (sorun.length) { console.error(`⛔ KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`); return 3 }
  }
  if (!a.apply) { console.log('KURU KOŞU temiz; hiçbir şey yazılmadı (2. ve 3. adım yazım sırasında her biri kuru koşuyla doğrulanır).'); return 0 }

  const yedek = join(a.cikti, `yedek-adres-${damga()}.json`)
  const yedekGovde = { kiraci, manifestSha256: manifestSha, planSha256: plan.planSha256, modeller: manifest.modeller.map((r) => mevcut.get(r.sku)).filter(Boolean).map((m) => ({ sku: m.sku, durum: m.durum, slug_tr: m.slug_tr, slug_en: m.slug_en })), taslagaCekilen: [] }
  const kaydet = (kume) => writeFileSync(yedek, JSON.stringify({ ...yedekGovde, taslagaCekilen: [...kume] }, null, 1))
  kaydet(new Set())
  console.log(`Yedek (yazımdan önce): ${yedek}`)
  const sonuc = await adimAdim(manifest, oku, yukle, a.cikti, new Set(), kaydet)
  console.log(`YAZILDI: ${sonuc.bitti}/${manifest.modeller.length} model · atlanan ${JSON.stringify(sonuc.atlanan)}\nGERİ ALMA: node scripts/db/product-data/adres-yaz.mjs --cikti ${a.cikti} --rollback ${yedek} --beklenen-ozet ${manifestSha}`)
  return sonuc.hata ? 1 : 0
}

/** Her modeli üç adımda yürütür; adım hata verirse model hemen yayına geri alınır. Durum her adımdan önce canlıdan okunur. */
async function adimAdim(manifest, oku, yukle, cikti, taslagaCekilen, kaydet) {
  const gunluk = []
  const atlanan = []
  let bitti = 0
  let hata = false
  for (const r of manifest.modeller) {
    let tamam = false
    for (let tur = 0; tur < 3; tur++) {
      const simdi = (await oku([r.sku])).get(r.sku)
      const k = adimKarari(simdi, r)
      if (k.adim === 'bitti') { tamam = true; break }
      if (k.adim === 'kilit') { atlanan.push({ sku: r.sku, neden: k.neden }); break }
      // yayına ÇIKARMA yalnız bu betiğin kendi taslağa çektiği model için (günlük yedek dosyasında durur; geri alma günlükten besler)
      if ((k.adim === 'adres-yaz' || k.adim === 'yayinla') && !taslagaCekilen.has(r.sku)) { atlanan.push({ sku: r.sku, neden: 'model taslakta ama bu çalıştırma taslağa çekmedi; yayına çıkarılmaz' }); break }
      const satir = adimSatiri(k.adim, r)
      try {
        const sorun = rpcDenetle(await yukle([satir], true), 1)
        if (sorun.length) throw new Error(sorun.join('; '))
        const s = await yukle([satir], false)
        if (k.adim === 'taslaga-cek') { taslagaCekilen.add(r.sku); kaydet(taslagaCekilen) }
        if (k.adim === 'yayinla') { taslagaCekilen.delete(r.sku); kaydet(taslagaCekilen) } // artık taslakta değil
        gunluk.push({ sku: r.sku, adim: k.adim, ozet: s.ozet })
      } catch (e) {
        hata = true
        atlanan.push({ sku: r.sku, neden: `${k.adim} adımı hata verdi: ${e.message}` })
        if (k.adim === 'taslaga-cek' && (await oku([r.sku]).then((m) => m.get(r.sku)?.durum, () => null)) === 'taslak') { taslagaCekilen.add(r.sku); kaydet(taslagaCekilen) } // istek kopsa da sunucu yazmış olabilir
        // taslakta kalmasın: yayına geri al (adres eskide kalır ya da yeni olur, ikisi de tutarlı)
        if (taslagaCekilen.has(r.sku)) await yukle([{ sku: r.sku, durum: 'yayinda' }], false).then(() => { taslagaCekilen.delete(r.sku); kaydet(taslagaCekilen) }).catch((e2) => atlanan.push({ sku: r.sku, neden: `yayına geri alınamadı: ${e2.message}` }))
        break
      }
    }
    if (tamam) bitti += 1
    else if (!atlanan.some((x) => x.sku === r.sku)) {
      const son = (await oku([r.sku])).get(r.sku)
      if (adimKarari(son, r).adim === 'bitti') bitti += 1
      else { hata = true; atlanan.push({ sku: r.sku, neden: 'üç adımdan sonra hedef hâle ulaşmadı' }) }
    }
  }
  writeFileSync(join(cikti, `yazim-adres-${damga()}.json`), JSON.stringify({ gunluk, atlanan }, null, 1))
  return { bitti, atlanan, hata }
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  if (!a.cikti) throw Object.assign(new Error('Kullanım: --cikti <dizin> [--apply | --rollback <yedek.json>] [--beklenen-ozet <sha256>]'), { kod: 2 })
  const yol = resolve(a.manifest ?? join(BURASI, 'adres-manifest.json'))
  const ham = readFileSync(yol, 'utf8')
  const manifest = JSON.parse(ham)
  const ihlal = manifestIhlalleri(manifest)
  if (ihlal.length) { console.error(`⛔ MANIFEST İHLALİ (${ihlal.length}) — HİÇ YAZILMADI:\n  ${ihlal.join('\n  ')}`); return 3 }
  const manifestSha = sha(ham.replace(/\r\n/g, '\n'))
  console.log(`MANIFEST ${yol} · ${manifest.modeller.length} model · temiz`)
  return canli(a, manifest, manifestSha)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
