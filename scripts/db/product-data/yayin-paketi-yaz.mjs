#!/usr/bin/env node
/**
 * YAYIN PAKETİ (KTL-206 Sanikit, KTL-207 CA WE D; OPS emri 22 Aralık; yalnız hazırla ve kuru koş, YAZMA).
 * Bir serinin yayına alınması: aile alanları (kapak, açıklama, ölçü çizimi) → model görsel satırı → aile yayında → model alanları + yayında → görsel yayında.
 * Hepsi `katalog_yukle` RPC'siyle (karar 413); başka hiçbir kolona, `teknik` alanına bile, dokunmaz. Kaynak: `yayin-<paket>-manifest.json`.
 * Kurallar (saf, testli): `yayin-paketi-kurallar.mjs`. ESKİ DEĞER KİLİTLİDİR: canlıdaki değer manifestteki `beklenen`e eşit değilse paket DURUR (çıkış 3).
 *
 * VARSAYILAN = KURU KOŞU (hiçbir şey yazmaz; RPC `p_kuru_kosu: true`; dosya indirmez ya da yüklemez). Yazım yalnız onay bayrağı + OPS onay anahtarı
 * (`_ops-onay.mjs`) ve Recep'in "yaz" sözü sonrası OPS tarafından koşulur. İki onay yolu: OPS anahtarı, ya da Recep'in OPS penceresinde yazdığı onay (OPS-804)
 * ve bu YALNIZ paketin kendi ince giriş betiğiyle açılır (yayin-sanikit-yaz.mjs = OPS-809, yayin-ca-we-d-yaz.mjs = OPS-810; her biri kendi başlığında
 * OPS-ONAY-NO ve OPS-ONAY-MANIFEST-SHA256 taşır). Bu ortak dosya numara taşımaz: doğrudan koşulursa yalnız anahtar yolu çalışır.
 * Görsel dosyalarının medya deposuna yüklenmesi bu betiğin işi DEĞİLDİR: manifestteki `yuklenecekGorseller` listesi Recep onayına girer.
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/yayin-paketi-yaz.mjs --paket sanikit|ca-we-d --cikti <dizin> [--apply --beklenen-ozet <sha256> | --rollback <yedek.json> --beklenen-ozet <sha256>]
 *   Ortam: SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL), SUPABASE_SERVICE_ROLE_KEY. Çıkış: 0 temiz · 1 yazım/doğrulama hatası · 2 girdi · 3 ön koşul ihlali.
 * Kuru koşunun sınırı: önceki adımın yazımına bağlı kurallar (ebeveyn yayında, modelin görseli) kuru koşuda `sinanmadi` sayılır; tam doğrulama gölge DB koşusudur.
 * Geri alma yalnız bu paketin yazdığını geri çevirir; değer sonradan değişmişse dokunmaz ve raporlar. Görsel satırı silinmez, arşive çekilir.
 */
import { betikIsNo, onayDurumu } from './_ops-onay.mjs'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { AILE_ALANLARI, MODEL_ALANLARI, OPS_ONAY_NO, PAKETLER, esit, geriAlKarari, manifestIhlalleri, planKur, siraliHataMi } from './yayin-paketi-kurallar.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
const sha = (x) => createHash('sha256').update(typeof x === 'string' ? x : JSON.stringify(x)).digest('hex')
const damga = () => new Date().toISOString().replace(/[:.]/g, '-')
const KAYNAK = 'katalog-yayin-paketi'

/**
 * Yazım onayı YAZIMIN YAPILDIĞI İŞLEVDE aranır (dışa aktarılan işlevler onaysız yazamaz). `--apply` ya da `--rollback` varsa:
 * `--beklenen-ozet` ZORUNLU ve diskteki manifestin özetiyle aynı olmalı; sonra OPS anahtar dosyası + ortam değişkeni. Kuru koşu onay istemez.
 * @param {{ apply?: boolean, rollback?: string, paket?: string, 'beklenen-ozet'?: string }} a
 * @param {{ manifest: string }} planSha
 * @param {string | null} [giris] paketin ince giriş betiğinin yolu (OPS-ONAY-NO ve özet başlığı oradan okunur)
 */
export function yazimOnayi(a, planSha, giris = null) {
  if (!a.apply && !a.rollback) return
  if (!a['beklenen-ozet']) throw new Error('YAZIM ONAYI YOK (--beklenen-ozet <sha256> zorunlu: OPS kartta onaylanan manifest özetini verir)')
  if (a['beklenen-ozet'] !== planSha.manifest) throw new Error(`YAZIM ONAYI YOK (verilen --beklenen-ozet ${a['beklenen-ozet'].slice(0, 12)}… diskteki manifestle (${planSha.manifest.slice(0, 12)}…) uyuşmuyor: onay geçersiz, yeniden sorulur)`)
  // iş numarası YALNIZ paketin kendi giriş betiğinin başlığından okunur (bu ortak dosya numara taşımaz): yazılı onay yolu giriş betiği olmadan açılamaz
  const isNo = giris ? betikIsNo(giris) : null
  const d = onayDurumu([a.rollback ? '--rollback' : '--apply'], process.env, undefined, { isNo })
  if (!d.izin) throw new Error(`YAZIM ONAYI YOK (${d.sebep}): canlı yazım yalnız OPS penceresinde, Recep "yaz" dedikten sonra koşulur`)
  if (d.yol === 'anahtar') return
  // OPS-804 yazılı onay: "<iş no> evet" sözü içerik taşımaz; bu yüzden ONAYLI PAKETE bağlanır (cap-paket-yaz.mjs kalıbı)
  if (!giris) throw new Error('YAZIM ONAYI YOK (yazılı onay yolu yalnız paketin kendi giriş betiğiyle açılır: yayin-<paket>-yaz.mjs)')
  if (!OPS_ONAY_NO[a.paket] || isNo !== OPS_ONAY_NO[a.paket]) throw new Error(`YAZIM ONAYI YOK (giriş betiğinin OPS-ONAY-NO değeri ${isNo ?? 'yok'}, ${a.paket} paketi için ${OPS_ONAY_NO[a.paket] ?? 'tanımsız'} gerekir)`)
  // özet ÇAĞIRANIN verdiği değerden değil, diskteki SABİT manifestten hesaplanır ve giriş betiğinin başlığıyla eşleşmelidir
  const ham = readFileSync(join(BURASI, `yayin-${a.paket}-manifest.json`), 'utf8')
  const baslik = /^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*\r?$/m.exec(readFileSync(giris, 'utf8'))?.[1]
  if (!baslik || baslik !== sha(ham.replace(/\r\n/g, '\n')) || planSha.manifest !== baslik) throw new Error(`YAZIM ONAYI YOK (${a.paket} manifesti onaylı pakette değil: diskteki yayin-${a.paket}-manifest.json özeti giriş betiğinin başlığındaki OPS-ONAY-MANIFEST-SHA256 ile eşleşmiyor; yeni içerik yeni onay ister)`)
  const ihlal = manifestIhlalleri(JSON.parse(ham), a.paket)
  if (ihlal.length) throw new Error(`YAZIM ONAYI YOK (manifest ihlali: ${ihlal.join('; ')})`)
}

export function argumanlar(argv) {
  const a = { apply: false }
  // --manifest ve --kiraci YOK: manifest paket adından türer, kiracı sabittir (onaylanan içerik başka dosyayla değiştirilemez)
  const degerli = ['paket', 'cikti', 'rollback', 'beklenen-ozet']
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

/** Yazılacak RPC adımları (saf): plandan tablo + satır listesi. Sıra RPC kurallarından türer. */
export function adimlarKur(plan, m) {
  const ad = []
  const a = plan.adimlar
  if (a.aile_alan?.durum === 'yazilacak') ad.push({ ad: 'aile-alan', tablo: 'katalog_aile', beklenenSayim: { guncelle: 1, ekle: 0 }, satirlar: [{ kod: m.aile.kod, ...Object.fromEntries(Object.entries(a.aile_alan.fark).map(([k, v]) => [k, v.yeni])) }] })
  if (a.gorseller.length) ad.push({ ad: 'gorsel-taslak', tablo: 'katalog_model_gorsel', beklenenSayim: { ekle: a.gorseller.filter((g) => !g.mevcut).length, guncelle: a.gorseller.filter((g) => g.mevcut).length }, satirlar: a.gorseller.map((g) => ({ model_id: g.model_id, yol: g.yol, foto_turu: g.foto_turu, sira: g.sira, alt_tr: g.alt_tr, alt_en: g.alt_en, kaynak: KAYNAK, durum: 'taslak' })) })
  if (a.aile_durum) ad.push({ ad: 'aile-durum', tablo: 'katalog_aile', beklenenSayim: { guncelle: 1, ekle: 0 }, satirlar: [{ kod: m.aile.kod, durum: 'yayinda' }] })
  const model = a.modeller.filter((x) => x.alan?.durum === 'yazilacak' || x.durum)
  if (model.length) ad.push({ ad: 'model', tablo: 'katalog_model', beklenenSayim: { guncelle: model.length, ekle: 0 }, satirlar: model.map((x) => ({ sku: x.sku, ...Object.fromEntries(Object.entries(x.alan?.fark ?? {}).map(([k, v]) => [k, v.yeni])), ...(x.durum ? { durum: 'yayinda' } : {}) })) })
  if (a.gorsel_durum.length) {
    // satır TAM gönderilir: kuru koşuda henüz yazılmamış (taslak adımı bekleyen) satır ekleme sayılır ve zorunlu kolonları ister; sayım yalnız toplam
    const tam = (g) => m.modeller.find((x) => x.sku === g.sku).gorseller.find((q) => q.yol === g.yol)
    ad.push({ ad: 'gorsel-yayin', tablo: 'katalog_model_gorsel', beklenenSayim: {}, satirlar: a.gorsel_durum.map((g) => ({ model_id: g.model_id, yol: g.yol, foto_turu: tam(g).foto_turu, sira: tam(g).sira, alt_tr: tam(g).alt_tr, alt_en: tam(g).alt_en, kaynak: KAYNAK, durum: 'yayinda' })) })
  }
  return ad
}

/** Kuru koşu raporu denetimi: beklenen sayım, silme yok, yalnız hedef kolonlar. */
export function raporDenetle(rapor, adim) {
  const h = []
  const o = rapor?.ozet ?? {}
  const iletiler = []
  for (const s of rapor?.satirlar ?? []) for (const e of s.hatalar ?? []) iletiler.push(`satır ${s.sira}: ${e}`)
  if (!rapor?.ok || o.hata) {
    if (!iletiler.length) iletiler.push(`rapor başarısız: ${JSON.stringify(o)}`)
    return { sinanmadi: siraliHataMi((rapor?.satirlar ?? []).flatMap((s) => s.hatalar ?? [])), hatalar: iletiler }
  }
  if (o.toplam !== adim.satirlar.length) h.push(`satır sayısı ${o.toplam}, beklenen ${adim.satirlar.length}`)
  if (o.sil) h.push(`${o.sil} satır siliniyor`)
  for (const [k, n] of Object.entries(adim.beklenenSayim)) if ((o[k] ?? 0) !== n) h.push(`${k} ${o[k] ?? 0}, beklenen ${n}`)
  return { sinanmadi: false, hatalar: h }
}

/** Yayına alınacak her medya adresi (kapak, model görselleri, ölçü çizimi görselleri). */
export function medyaAdresleri(m) {
  const s = new Set()
  if (m.aile?.yeni?.kapak_gorsel_yol) s.add(m.aile.yeni.kapak_gorsel_yol)
  for (const x of m.modeller ?? []) for (const g of x.gorseller ?? []) s.add(g.yol)
  for (const c of m.aile?.yeni?.olcu_cizimi?.cizim ?? []) if (c.gorsel) s.add(c.gorsel)
  return [...s]
}

/** Medyada olmayan adresler (HEAD ≠ 200). Ağ hatası "yok" sayılır: emin olunamayan görsel yayına bağlanmaz. */
export async function medyadaOlmayanlar(adresler, head) {
  const yok = []
  for (const u of adresler) {
    let kod = 0
    try { kod = await head(u) } catch { kod = 0 }
    if (kod !== 200) yok.push(`${u} (HTTP ${kod || 'ağ hatası'})`)
  }
  return yok
}

// yönlendirme izlenmez (3xx = yok sayılır) ve 10 sn zaman aşımı: kapı başka sunucudan gelen 200 ile geçilemez, askıda kalmaz
const headIstegi = async (u) => (await fetch(u, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(10000) })).status

/* ───────────────────────── canlı okuma / RPC ───────────────────────── */
function baglanti() {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) throw new Error('SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const baslik = { apikey: anahtar, Authorization: `Bearer ${anahtar}`, 'Content-Type': 'application/json' }
  const istek = async (yol, secenek = {}) => {
    const r = await fetch(`${url}/rest/v1/${yol}`, { ...secenek, headers: baslik })
    const g = await r.json().catch(() => null)
    if (!r.ok) throw new Error(`${yol.split('?')[0]}: HTTP ${r.status} ${g?.message ?? ''}`)
    return g
  }
  return istek
}

export async function canliOku(istek, m) {
  const k = encodeURIComponent(m.kiraci)
  const aile = (await istek(`katalog_aile?tenant_id=eq.${k}&kod=eq.${encodeURIComponent(m.aile.kod)}&select=id,kod,kapak_gorsel_yol,aciklama_tr,aciklama_en,olcu_cizimi,durum`))[0] ?? null
  const skular = m.modeller.map((x) => x.sku)
  const satirlar = await istek(`katalog_model?tenant_id=eq.${k}&sku=in.(${skular.join(',')})&select=id,sku,kisa_aciklama_tr,kisa_aciklama_en,durum`)
  const modeller = {}
  for (const s of satirlar) modeller[s.sku] = { satir: s, gorseller: [] }
  const ids = satirlar.map((s) => s.id)
  if (ids.length) {
    const g = await istek(`katalog_model_gorsel?tenant_id=eq.${k}&model_id=in.(${ids.join(',')})&select=model_id,yol,foto_turu,sira,alt_tr,alt_en,durum`)
    for (const s of satirlar) modeller[s.sku].gorseller = g.filter((q) => q.model_id === s.id)
  }
  return { aile, modeller }
}

const yukle = (istek, m, tablo, satirlar, kuru) => istek('rpc/katalog_yukle', {
  method: 'POST',
  body: JSON.stringify({ p_tenant_id: m.kiraci, p_tablo: tablo, p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
})

/** Yedek: yazılan alanların ESKİ ve YENİ değerleri + bu paketin oluşturduğu görsel satırları. */
export function yedekKur(plan, m, manifestSha, canli) {
  const a = plan.adimlar
  return {
    paket: m.paket, kiraci: m.kiraci, manifestSha256: manifestSha, olusturma: new Date().toISOString(),
    aile: { kod: m.aile.kod, alanlar: Object.fromEntries(Object.entries(a.aile_alan?.fark ?? {}).map(([k, v]) => [k, { onceki: v.onceki, yazilan: v.yeni }])), durumOnceki: a.aile_durum?.onceki ?? null },
    modeller: a.modeller.map((x) => ({ sku: x.sku, model_id: x.model_id, alanlar: Object.fromEntries(Object.entries(x.alan?.fark ?? {}).map(([k, v]) => [k, { onceki: v.onceki, yazilan: v.yeni }])), durumOnceki: x.durum?.onceki ?? null })),
    olusturulanGorseller: a.gorseller.map((g) => ({ sku: g.sku, model_id: g.model_id, yol: g.yol })),
    gorselDurumOnceki: a.gorsel_durum.map((g) => ({ model_id: g.model_id, yol: g.yol, onceki: g.onceki })),
    canliAileId: canli.aile?.id ?? null,
  }
}

/** Yedek bu manifestin ailesi ve modelleriyle sınırlı olmalı; durum değerleri bilinen kümeden (elle değiştirilmiş yedek başka seriye yazamaz). */
export function yedekIhlalleri(yedek, m) {
  const h = []
  const durumlar = ['taslak', 'yayinda', 'arsiv']
  if (yedek.aile?.kod !== m.aile.kod) h.push(`yedek aile kodu ${yedek.aile?.kod}, manifest ${m.aile.kod}`)
  if (yedek.aile?.durumOnceki != null && !durumlar.includes(yedek.aile.durumOnceki)) h.push(`aile.durumOnceki geçersiz: ${yedek.aile.durumOnceki}`)
  const skular = new Set(m.modeller.map((x) => x.sku))
  for (const y of yedek.modeller ?? []) {
    if (!skular.has(y.sku)) h.push(`yedekteki model ${y.sku} manifestte yok`)
    if (y.durumOnceki != null && !durumlar.includes(y.durumOnceki)) h.push(`${y.sku}.durumOnceki geçersiz: ${y.durumOnceki}`)
  }
  // plan bir görseli yalnız yokken (null) ya da taslak/arşivdeyken yayına alır; "yayinda" önceki olamaz
  for (const g of yedek.gorselDurumOnceki ?? []) if (g.onceki != null && !['taslak', 'arsiv'].includes(g.onceki)) h.push(`görsel durumOnceki geçersiz: ${g.onceki}`)
  // değerler manifestle bağlanır: yazılan = manifestin yeni değeri, önceki = kilitli beklenen değer (elle değiştirilmiş yedek rastgele değer yazdıramaz)
  const alanBagi = (ad, alanlar, yeni, beklenen) => {
    for (const [k, v] of Object.entries(alanlar ?? {})) {
      if (!(k in (yeni ?? {}))) { h.push(`${ad}.${k}: manifestte yazılan alan değil`); continue }
      if (!esit(v?.yazilan, yeni[k])) h.push(`${ad}.${k}: yedekteki yazılan değer manifestin yeni değeri değil`)
      if (!esit(v?.onceki, beklenen?.[k])) h.push(`${ad}.${k}: yedekteki önceki değer manifestin beklenen değeri değil`)
    }
  }
  alanBagi('aile', yedek.aile?.alanlar, m.aile.yeni, m.aile.beklenen)
  if (yedek.aile?.durumOnceki != null && yedek.aile.durumOnceki !== m.aile.beklenen.durum) h.push('aile.durumOnceki manifestin beklenen durumu değil')
  for (const y of yedek.modeller ?? []) {
    const x = m.modeller.find((q) => q.sku === y.sku)
    if (!x) continue
    alanBagi(y.sku, y.alanlar, x.yeni, x.beklenen)
    if (y.durumOnceki != null && y.durumOnceki !== x.beklenen.durum) h.push(`${y.sku}.durumOnceki manifestin beklenen durumu değil`)
  }
  const yollar = new Set(m.modeller.flatMap((x) => x.gorseller.map((g) => `${x.sku}|${g.yol}`)))
  const yollarYalniz = new Set(m.modeller.flatMap((x) => x.gorseller.map((g) => g.yol)))
  for (const g of yedek.olusturulanGorseller ?? []) if (!yollar.has(`${g.sku}|${g.yol}`)) h.push(`yedekteki oluşturulan görsel manifestte yok: ${g.yol}`)
  for (const g of yedek.gorselDurumOnceki ?? []) if (!yollarYalniz.has(g.yol)) h.push(`yedekteki görsel durumu manifestte yok: ${g.yol}`)
  return h
}

/** Geri alma adımları (saf): yedek + canlı → sıralı adımlar; sonradan değişen alana dokunulmaz. */
export function geriAlAdimlari(yedek, canli) {
  const adimlar = []
  const atlanan = []
  const olusturulan = new Set(yedek.olusturulanGorseller.map((g) => `${g.model_id}|${g.yol}`))
  // 1) modeller: durum taslağa, alanlar eskiye
  const model = []
  for (const y of yedek.modeller) {
    const c = canli.modeller[y.sku]?.satir
    if (!c) { atlanan.push(`${y.sku}: canlıda yok`); continue }
    const satir = { sku: y.sku }
    for (const [k, v] of Object.entries(y.alanlar)) {
      if (!MODEL_ALANLARI.includes(k)) { atlanan.push(`${y.sku}.${k}: izinli alan değil (yedek bozuk)`); continue }
      const k2 = geriAlKarari(c[k], v.yazilan, v.onceki)
      if (k2.eylem === 'geri') satir[k] = k2.deger; else atlanan.push(`${y.sku}.${k}: ${k2.neden}`)
    }
    if (y.durumOnceki && c.durum === 'yayinda') satir.durum = y.durumOnceki
    if (Object.keys(satir).length > 1) model.push(satir)
  }
  if (model.length) adimlar.push({ ad: 'geri-model', tablo: 'katalog_model', satirlar: model })
  // 2) görseller: bu paketin oluşturdukları arşive (silinmez); önceden var olanlar eski durumuna
  const gorsel = []
  for (const [sku, c] of Object.entries(canli.modeller)) {
    for (const g of c.gorseller) {
      const anahtar = `${c.satir.id}|${g.yol}`
      if (olusturulan.has(anahtar)) { if (g.durum !== 'arsiv') gorsel.push({ model_id: c.satir.id, yol: g.yol, durum: 'arsiv' }) }
      else {
        const d = yedek.gorselDurumOnceki.find((q) => q.model_id === c.satir.id && q.yol === g.yol)
        if (d && d.onceki && g.durum === 'yayinda') gorsel.push({ model_id: c.satir.id, yol: g.yol, durum: d.onceki })
      }
      void sku
    }
  }
  if (gorsel.length) adimlar.push({ ad: 'geri-gorsel', tablo: 'katalog_model_gorsel', satirlar: gorsel })
  // 3) aile: durum taslağa, alanlar eskiye
  const aile = { kod: yedek.aile.kod }
  for (const [k, v] of Object.entries(yedek.aile.alanlar)) {
    if (!AILE_ALANLARI.includes(k)) { atlanan.push(`aile.${k}: izinli alan değil (yedek bozuk)`); continue }
    const k2 = geriAlKarari(canli.aile?.[k], v.yazilan, v.onceki)
    if (k2.eylem === 'geri') aile[k] = k2.deger; else atlanan.push(`aile.${k}: ${k2.neden}`)
  }
  if (yedek.aile.durumOnceki && canli.aile?.durum === 'yayinda') aile.durum = yedek.aile.durumOnceki
  if (Object.keys(aile).length > 1) adimlar.push({ ad: 'geri-aile', tablo: 'katalog_aile', satirlar: [aile] })
  return { adimlar, atlanan }
}

/* ───────────────────────── ana akış ───────────────────────── */
async function main(argv = process.argv.slice(2), ortam = {}) {
  // paket giriş betiğinden gelir (ince giriş: yayin-<paket>-yaz.mjs): `--paket` o betikte verilemez, böylece bir paketin onayıyla öteki koşulamaz
  if (ortam.paket && argv.some((x) => x === '--paket' || x.startsWith('--paket='))) throw Object.assign(new Error('bu giriş betiğinde --paket verilmez (paket sabit)'), { kod: 2 })
  const a = argumanlar(ortam.paket ? ['--paket', ortam.paket, ...argv] : argv)
  if (!PAKETLER[a.paket] || !a.cikti) throw Object.assign(new Error('Kullanım: --paket sanikit|ca-we-d --cikti <dizin> [--apply | --rollback <yedek.json>] --beklenen-ozet <sha256>'), { kod: 2 })
  if (a.apply && a.rollback) throw Object.assign(new Error('--apply ve --rollback birlikte verilmez'), { kod: 2 })
  const manifestYolu = join(BURASI, `yayin-${a.paket}-manifest.json`)
  const ham = readFileSync(manifestYolu, 'utf8')
  const m = JSON.parse(ham)
  const manifestSha = sha(ham.replace(/\r\n/g, '\n'))
  const ihlal = manifestIhlalleri(m, a.paket)
  if (ihlal.length) throw Object.assign(new Error(`manifest ihlali:\n  ${ihlal.join('\n  ')}`), { kod: 3 })
  yazimOnayi(a, { manifest: manifestSha }, ortam.giris ?? null)
  const cikti = resolve(a.cikti)
  mkdirSync(cikti, { recursive: true })
  const istek = ortam.istek ?? baglanti()
  const gun = damga()
  const canli = await canliOku(istek, m)
  const kip = a.rollback ? 'GERİ ALMA' : a.apply ? 'YAZIM' : 'KURU KOŞU'
  console.log(`yayın paketi ${m.paket} · ${kip} · manifest ${manifestSha.slice(0, 12)}…`)

  if (a.rollback) {
    const yedek = JSON.parse(readFileSync(resolve(a.rollback), 'utf8'))
    if (yedek.manifestSha256 !== manifestSha || yedek.paket !== m.paket) throw Object.assign(new Error('yedek bu manifestin yazımından değil'), { kod: 3 })
    const yedekIhlal = yedekIhlalleri(yedek, m)
    if (yedekIhlal.length) throw Object.assign(new Error(`yedek bozuk ya da başka pakete ait:\n  ${yedekIhlal.join('\n  ')}`), { kod: 3 })
    // görsel kayıtları canlıdaki bu paketin modellerine bağlanır (elle değiştirilmiş yedek paketin dışındaki satıra dokunamaz)
    const idler = new Set(Object.values(canli.modeller).map((c) => c.satir.id))
    for (const y of [...(yedek.olusturulanGorseller ?? []), ...(yedek.gorselDurumOnceki ?? []), ...(yedek.modeller ?? [])]) if (y.model_id != null && !idler.has(y.model_id)) throw Object.assign(new Error(`yedekteki model kimliği ${y.model_id} bu paketin canlı modellerinden değil`), { kod: 3 })
    const g = geriAlAdimlari(yedek, canli)
    for (const x of g.atlanan) console.log(`  ATLANDI: ${x}`)
    // önce HEPSİ kuru koşulur: gerçek bir RPC reddi varsa hiçbir şey yazılmaz (yarım geri alma kalmaz); önceki adıma bağlı sıralı hatalar "sınanmadı" sayılır
    for (const ad of g.adimlar) {
      const r = await yukle(istek, m, ad.tablo, ad.satirlar, true)
      const d = raporDenetle(r, { satirlar: ad.satirlar, beklenenSayim: {} })
      console.log(`  geri alma kuru koşu ${ad.ad}: ${d.hatalar.length ? (d.sinanmadi ? 'SINANMADI' : 'HATA') : 'temiz'}`)
      for (const h of d.hatalar) console.log(`     ${h}`)
      if (d.hatalar.length && !d.sinanmadi) throw Object.assign(new Error(`geri alma kuru koşusu reddedildi (${ad.ad}); hiçbir şey yazılmadı`), { kod: 3 })
    }
    for (const ad of g.adimlar) {
      const r = await yukle(istek, m, ad.tablo, ad.satirlar, false)
      console.log(`  ${ad.ad}: ${ad.satirlar.length} satır · ${JSON.stringify(r?.ozet ?? {})}`)
      if (!r?.ok) throw Object.assign(new Error(`${ad.ad} başarısız; kalan adımlar için aynı yedekle yeniden koşulur (geri alma tekrarlanabilir)`), { kod: 1 })
    }
    const sonra = geriAlAdimlari(yedek, await canliOku(istek, m))
    writeFileSync(join(cikti, `geri-alma-${m.paket}-${gun}.json`), JSON.stringify({ g, yapildi: true, kalanAdim: sonra.adimlar.map((x) => x.ad) }, null, 1))
    if (sonra.adimlar.length) throw Object.assign(new Error(`geri alma sonrası okuma: hâlâ geri alınacak adım var (${sonra.adimlar.map((x) => x.ad).join(', ')}); yeniden koşulur`), { kod: 1 })
    console.log('  geri alma sonrası okuma: geri alınacak adım kalmadı')
    return 0
  }

  const plan = planKur(m, canli)
  writeFileSync(join(cikti, `plan-${m.paket}-${gun}.json`), JSON.stringify(plan, null, 1))
  if (plan.ihlal.length) {
    for (const x of plan.ihlal) console.log(`  KİLİT: ${x}`)
    throw Object.assign(new Error('ön koşul ihlali: canlı değerler manifestin beklenenleriyle uyuşmuyor; hiçbir şey yazılmadı'), { kod: 3 })
  }
  const adimlar = adimlarKur(plan, m)
  console.log(`  planlanan adımlar: ${adimlar.map((x) => `${x.ad}(${x.satirlar.length})`).join(' → ') || 'yok (hepsi zaten yeni)'}`)
  const rapor = []
  for (const ad of adimlar) {
    const r = await yukle(istek, m, ad.tablo, ad.satirlar, true)
    const d = raporDenetle(r, ad)
    rapor.push({ adim: ad.ad, sinanmadi: d.sinanmadi, hatalar: d.hatalar, ozet: r?.ozet ?? null })
    console.log(`  kuru koşu ${ad.ad}: ${d.hatalar.length ? (d.sinanmadi ? 'SINANMADI (önceki adım yazılmadan sınanamaz)' : 'HATA') : 'temiz'} ${JSON.stringify(r?.ozet ?? {})}`)
    for (const h of d.hatalar) console.log(`     ${h}`)
  }
  writeFileSync(join(cikti, `kuru-kosu-${m.paket}-${gun}.json`), JSON.stringify({ rapor, adimlar: adimlar.map((x) => ({ ad: x.ad, tablo: x.tablo, adet: x.satirlar.length })) }, null, 1))
  const kirmizi = rapor.filter((r) => r.hatalar.length && !r.sinanmadi)
  if (kirmizi.length) throw Object.assign(new Error(`kuru koşu hatası: ${kirmizi.map((r) => r.adim).join(', ')}; hiçbir şey yazılmadı`), { kod: 3 })
  for (const y of m.yuklenecekGorseller ?? []) console.log(`  YÜKLENECEK GÖRSEL (bu betik yüklemez): ${y.hedef} ← ${y.kaynaklar.length} kaynak sayfa (Recep onayı)`)
  // görsel medyada yokken yayına bağlanmaz: kuru koşuda uyarı, yazımda kod 3 (RPC yalnız adres desenine bakar, dosyanın varlığına bakmaz)
  const medyaYok = await medyadaOlmayanlar(medyaAdresleri(m), ortam.head ?? headIstegi)
  for (const u of medyaYok) console.log(`  MEDYADA YOK: ${u}`)
  if (!a.apply) return 0
  if (medyaYok.length) throw Object.assign(new Error(`${medyaYok.length} görsel medyada yok (yükleme Recep onayında); yayın yazılmadı`), { kod: 3 })

  const yedek = yedekKur(plan, m, manifestSha, canli)
  const yedekYolu = join(cikti, `yedek-${m.paket}-${gun}.json`)
  writeFileSync(yedekYolu, JSON.stringify(yedek, null, 1))
  console.log(`  yedek yazıldı: ${yedekYolu}`)
  for (const ad of adimlar) {
    const r = await yukle(istek, m, ad.tablo, ad.satirlar, false)
    console.log(`  yazıldı ${ad.ad}: ${JSON.stringify(r?.ozet ?? {})}`)
    if (!r?.ok) throw Object.assign(new Error(`${ad.ad} yazımı başarısız; geri alma: --rollback ${yedekYolu}`), { kod: 1 })
  }
  const sonra = planKur(m, await canliOku(istek, m))
  const kalan = adimlarKur(sonra, m)
  if (sonra.ihlal.length || kalan.length) throw Object.assign(new Error(`yazım sonrası okuma beklenen değil (kalan adım: ${kalan.map((x) => x.ad).join(',')}); geri alma: --rollback ${yedekYolu}`), { kod: 1 })
  console.log('  yazım sonrası okuma: tüm alanlar yeni değerde')
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().then((k) => process.exit(k), (e) => { console.error(`HATA: ${e.message}`); process.exit(e.kod ?? 1) })
}
export { main }
