#!/usr/bin/env node
/**
 * OPS-911 · GENEL VERİ PAKETİ YAZICISI (paket başına yeni program yazılmaz): `paketler/<ad>.json` veri dosyasındaki satırları
 * (tablo, anahtar, hücre, beklenen eski değer, yeni değer, kaynak, alıntı) canlıya yazar. Yöntem `ktl300-egri-yaz.mjs` ve `ktl305`
 * yazıcılarından genelleştirildi; davranış aynen kalır: varsayılan KURU KOŞU, yalnız BOŞ (ya da beklenen eski değerdeki) hücreye yazım,
 * dolu-farklı hücre ya da canlıda olmayan/yayında olmayan hedef varsa HİÇBİR ŞEY yazılmaz, sözlükte olmayan teknik anahtar yazılmaz,
 * yazımdan önce yedek, yazımdan sonra geri okuma, geri alma yalnız yazılan değer yerindeyse. Tek yazım yolu `katalog_yukle` RPC'si (karar 413),
 * en çok 50 satırlık dilim. UnoPIM'e yazım yok.
 *
 * KAYNAK DOSYA KAPISI (catalog-ingestion-standard.md §6.9): paketin `kaynak_dosyalar` listesindeki prototip dosyaları her koşuda (kuru koşu dahil) diskten okunur; özet farklıysa durur.
 * OPS-ONAY-NO: 908
 * (`_ops-onay.mjs` giriş betiğinin ilk 4 KB'ında bu satırı arar. Satır, çalıştırılan paketin `onay_no` değeriyle AYNI olmalıdır; farklıysa program kuru koşuda bile
 * durur. Yeni bir paket onaylanırken bu satır o paketin numarasına güncellenir; ya da sonraki paketin numarasıyla birlikte aynı PR'da değişir.)
 * ONAY: paketin `onay_no` alanı OPS iş numarasıdır; yazım ve geri alma bayrakları yalnız OPS penceresinde, Recep "yaz" dedikten sonra,
 * `--beklenen-ozet <sha256>` (diskteki paket dosyasının özeti) ve `_ops-onay.mjs` kapısıyla koşulur (bu pencere koşmaz). Yazılı onay yolunda
 * ayrıca `paketler/onayli-ozetler.json` içinde `onay_no` için kayıtlı özet diskteki dosyayla eşleşmelidir (onaydan sonra veri değişirse yeni onay ister).
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/veri-paketi-yaz.mjs --paket <ad> --cikti <dizin> [yazım bayrağı | geri alma bayrağı <yedek.json>] [--beklenen-ozet <sha256>]
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { kaynakDosyaKapisi } from './_kaynak-ozeti.mjs'
import { betikIsNo, onayDurumu } from './_ops-onay.mjs'
import { PAKET_AD, TABLOLAR, hucreAyir, hucreGeriAl, hucreKarari, paketIhlalleri, rpcDenetle } from './veri-paketi-kurallar.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
const PAKET_DIZINI = join(BURASI, 'paketler')
const OZETLER_YOLU = join(PAKET_DIZINI, 'onayli-ozetler.json')
const sha = (x) => createHash('sha256').update(x).digest('hex')
const damga = () => new Date().toISOString().replace(/[:.]/g, '-')

const BETIK = fileURLToPath(import.meta.url)

/** Başlıktaki OPS-ONAY-NO satırı paketin onay_no değeriyle aynı olmalı (onay kapısı bu satırı okur). Farklıysa ya da satır yoksa hata. */
export function baslikNoKapisi(paket, betik = BETIK) {
  const baslik = betikIsNo(betik)
  if (!baslik) throw new Error('BAŞLIK ONAY NO YOK: veri-paketi-yaz.mjs başlığında "OPS-ONAY-NO: <no>" satırı bulunamadı')
  if (baslik !== String(paket?.onay_no)) throw new Error(`BAŞLIK ONAY NO UYUŞMUYOR: başlıkta ${baslik}, paket onay_no ${paket?.onay_no} (her yeni paket başlıktaki numarayı da günceller)`)
}

export const paketYolu = (ad) => {
  if (!PAKET_AD.test(ad ?? '')) throw Object.assign(new Error(`--paket adı geçersiz: ${ad}`), { kod: 2 })
  return join(PAKET_DIZINI, `${ad}.json`)
}
export const paketOzeti = (yol) => sha(readFileSync(yol, 'utf8').replace(/\r\n/g, '\n'))

export function argumanlar(argv) {
  const a = { apply: false }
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

/** Yazım onayı yazımın yapıldığı işlevde aranır; kuru koşu onay istemez. */
export function yazimOnayi(a, paket, yol, env = process.env, ozetlerYolu = OZETLER_YOLU, onay = onayDurumu) {
  if (!a.apply && !a.rollback) return
  baslikNoKapisi(paket)
  if (!a['beklenen-ozet']) throw new Error('YAZIM ONAYI YOK (--beklenen-ozet <sha256> zorunlu: OPS kartta onaylanan paket özetini verir)')
  const disk = paketOzeti(yol)
  if (a['beklenen-ozet'] !== disk) throw new Error('YAZIM ONAYI YOK (verilen --beklenen-ozet diskteki paket dosyasının özetiyle eşleşmiyor: onaylanan paket değil)')
  const d = onay([a.rollback ? '--rollback' : '--apply'], env, undefined, { isNo: String(paket.onay_no) })
  if (!d.izin) throw new Error(`YAZIM ONAYI YOK (${d.sebep}): canlı yazım yalnız OPS penceresinde, Recep "yaz" dedikten sonra koşulur`)
  if (a.rollback) {
    // yedek yalnız seçim yapar; geri alınacak değerler PAKETTEN gelir
    const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
    const ihlal = (y.hucreler ?? []).filter((x) => !paket.satirlar?.some((s) => s.tablo === x.tablo && s.anahtar === x.anahtar && s.hucre === x.hucre)).map((x) => `${x.tablo}/${x.anahtar}.${x.hucre}`)
    if (ihlal.length) throw new Error(`YAZIM ONAYI YOK (yedek paketle uyuşmuyor: ${ihlal.join(', ')})`)
  }
  if (d.yol === 'anahtar') return
  let kayitli
  try { kayitli = JSON.parse(readFileSync(ozetlerYolu, 'utf8'))[String(paket.onay_no)] } catch { kayitli = undefined }
  if (!kayitli || kayitli !== disk) throw new Error(`YAZIM ONAYI YOK (paket onaylı özette değil: paketler/onayli-ozetler.json içinde ${paket.onay_no} için kayıtlı özet diskteki dosyayla eşleşmiyor; yeni içerik yeni onay ister)`)
  const ihlal = paketIhlalleri(paket)
  if (ihlal.length) throw new Error(`YAZIM ONAYI YOK (paket ihlali: ${ihlal.join('; ')})`)
  if (a.rollback && JSON.parse(readFileSync(a.rollback, 'utf8')).paketSha256 !== kayitli) throw new Error('YAZIM ONAYI YOK (yedek bu paketin yazımından değil)')
}

/**
 * `bag` yalnız testte bağımlılıkları değiştirir (KTL-306 D1a-1: sıra testi, sahte ağ istemcisi); üretimde boş geçilir ve gerçek
 * `fetch`, `process.env` ve `onayDurumu` kullanılır. Onay, ağa yapılan İLK çağrıdan önce çalışır; reddederse hiçbir istek atılmaz.
 */
export async function calis(a, paket, yol, bag = {}) {
  // Enjeksiyon yalnız bütünüyle sahte bir ağ istemcisiyle birlikte kabul edilir: sahte onay + gerçek fetch (ya da sahte env + gerçek fetch)
  // başka bir betiğin onaysız canlıya yazmasının yolu olurdu (OPS, #3716 okuması). Aksi hâlde ilk satırda hata, sıfır istek.
  // KABUL EDİLEN SINIR (bağımsız denetçi, #3716): kimlik denetimi, gerçek fetch'i saran bir işlevi (`(u, o) => globalThis.fetch(u, o)`) yakalayamaz; bu yalnız
  // süreç-içi kod çalıştıran çağıran için geçerlidir ve o çağıran servis anahtarıyla doğrudan da yazabilir. CLI yolu (main, bag vermez) ve
  // `_ops-onay.mjs` modül kapısı değişmedi. Her bağımlılık BİR KEZ okunur (getter/Proxy ile denetimden sonra değiştirilemez).
  const { onay, env: enjekteEnv, fetch: enjekteFetch } = bag
  if ((onay !== undefined || enjekteEnv !== undefined) && (typeof enjekteFetch !== 'function' || enjekteFetch === globalThis.fetch)) {
    throw new Error('ENJEKSİYON REDDEDİLDİ: bag.onay ya da bag.env verildiyse bag.fetch de verilmeli ve gerçek fetch olmamalı (onay/ortam enjeksiyonu yalnız sahte ağ istemcisiyle kabul edilir)')
  }
  const env = enjekteEnv ?? process.env
  const ag = enjekteFetch ?? fetch
  yazimOnayi(a, paket, yol, env, undefined, onay)
  const url = env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) throw new Error('SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const kiraci = paket.kiraci
  const baslik = { apikey: anahtar, Authorization: `Bearer ${anahtar}`, 'Content-Type': 'application/json' }
  const istek = async (y, secenek = {}) => {
    const r = await ag(`${url}/rest/v1/${y}`, { ...secenek, headers: baslik, signal: AbortSignal.timeout(30000) })
    const g = await r.json().catch(() => null)
    if (!r.ok) throw new Error(`${y.split('?')[0]}: HTTP ${r.status} ${g?.message ?? ''}`)
    return g
  }
  /** RPC en çok 50'lik dilim alır (832 dersi: büyük dilim statement timeout verdi); raporlar birleştirilir. */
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
  const tablolar = [...new Set(paket.satirlar.map((s) => s.tablo))]
  /** tablo → anahtar → canlı satır (anahtar, durum, paketteki kolonlar) */
  const oku = async (tablo, anahtarlar) => {
    const t = TABLOLAR[tablo]
    const kolonlar = [...new Set(paket.satirlar.filter((s) => s.tablo === tablo).map((s) => hucreAyir(s.hucre).kolon))]
    const out = new Map()
    for (let i = 0; i < anahtarlar.length; i += 40) {
      for (const m of await istek(`${tablo}?select=${t.anahtar},durum,${kolonlar.join(',')}&tenant_id=eq.${k}&${t.anahtar}=in.(${anahtarlar.slice(i, i + 40).map(encodeURIComponent).join(',')})`)) out.set(m[t.anahtar], m)
    }
    return out
  }
  const anahtarlariOf = (tablo) => [...new Set(paket.satirlar.filter((s) => s.tablo === tablo).map((s) => s.anahtar))]
  mkdirSync(a.cikti, { recursive: true })
  const ad = paket.paket
  const ozet0 = paketOzeti(yol)

  /** (tablo, anahtar) için kolon değerlerini biriktirip RPC satırlarına çevirir. */
  const rpcSatirlari = (tablo, birikim) => [...birikim.entries()].map(([anahtarDegeri, kol]) => ({ [TABLOLAR[tablo].anahtar]: anahtarDegeri, ...kol }))

  /* GERİ ALMA: yalnız yazılan değer yerindeyse eski hâle döner; sonradan değişene dokunmaz. */
  if (a.rollback) {
    const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
    if (y.kiraci !== kiraci || y.paket !== ad) throw new Error('yedek dosyası bu paket ya da kiracı için değil')
    const atlanan = []
    let toplam = 0
    for (const tablo of tablolar) {
      const secili = (y.hucreler ?? []).filter((x) => x.tablo === tablo)
      const simdi = await oku(tablo, [...new Set(secili.map((x) => x.anahtar))])
      const birikim = new Map()
      for (const x of secili) {
        const s = paket.satirlar.find((r) => r.tablo === tablo && r.anahtar === x.anahtar && r.hucre === x.hucre)
        const { kolon } = hucreAyir(x.hucre)
        const gecerli = birikim.get(x.anahtar)?.[kolon] ?? simdi.get(x.anahtar)?.[kolon]
        const g = s ? hucreGeriAl(gecerli, s) : { durum: 'atla' }
        if (g.durum === 'geri') birikim.set(x.anahtar, { ...(birikim.get(x.anahtar) ?? {}), [kolon]: g.yeniKolon })
        else atlanan.push({ tablo, anahtar: x.anahtar, hucre: x.hucre, neden: 'canlı değer yazılan değer değil' })
      }
      const satirlar = rpcSatirlari(tablo, birikim)
      if (satirlar.length) {
        const izinli = [...new Set([...birikim.values()].flatMap((o) => Object.keys(o)))]
        const sorun = rpcDenetle(await yukle(tablo, satirlar, true), satirlar.length, { izinli })
        if (sorun.length) throw new Error(`GERİ ALMA KURU KOŞUSU REDDEDİLDİ (${tablo})\n  ${sorun.join('\n  ')}`)
        await yukle(tablo, satirlar, false)
        toplam += satirlar.length
      }
    }
    writeFileSync(join(a.cikti, `geri-alma-${ad}-${damga()}.json`), JSON.stringify({ atlanan }, null, 1))
    console.log(`GERİ ALMA TAMAM · satır ${toplam} · atlanan ${atlanan.length}`)
    return 0
  }

  /* SÖZLÜK: katalog_model.teknik içindeki her anahtar canlı sözlükte olmalı (sözlük satırı bu programla eklenmez) */
  const teknikAnahtarlari = [...new Set(paket.satirlar.filter((s) => s.tablo === 'katalog_model' && hucreAyir(s.hucre).kolon === 'teknik' && hucreAyir(s.hucre).alan).map((s) => hucreAyir(s.hucre).alan))]
  if (teknikAnahtarlari.length) {
    const bilinen = new Set((await istek(`katalog_ozellik?select=anahtar&tenant_id=eq.${k}&limit=1000`)).map((x) => x.anahtar))
    const eksik = teknikAnahtarlari.filter((x) => !bilinen.has(x))
    if (eksik.length) { console.error(`⛔ SÖZLÜKTE OLMAYAN ANAHTAR (hiçbiri yazılmaz): ${eksik.join(', ')}`); return 3 }
  }

  /* PLAN */
  const rapor = []
  const yazilacak = new Map() // tablo → Map(anahtar → { kolon: yeniDeğer })
  const onceki = []
  for (const tablo of tablolar) {
    const mevcut = await oku(tablo, anahtarlariOf(tablo))
    const birikim = new Map()
    for (const s of paket.satirlar.filter((r) => r.tablo === tablo)) {
      const m = mevcut.get(s.anahtar)
      const kimlik = { tablo, anahtar: s.anahtar, hucre: s.hucre }
      if (!m) { rapor.push({ ...kimlik, durum: 'canlida-yok' }); continue }
      if (TABLOLAR[tablo].yayindaSart && m.durum !== 'yayinda') { rapor.push({ ...kimlik, durum: 'yayinda-degil' }); continue }
      const { kolon } = hucreAyir(s.hucre)
      const kr = hucreKarari(birikim.get(s.anahtar)?.[kolon] ?? m[kolon], s)
      rapor.push({ ...kimlik, durum: kr.durum, onceki: kr.onceki ?? null })
      if (kr.durum === 'yazilacak') {
        birikim.set(s.anahtar, { ...(birikim.get(s.anahtar) ?? {}), [kolon]: kr.yeniKolon })
        onceki.push({ ...kimlik, onceki: kr.onceki })
      }
    }
    yazilacak.set(tablo, birikim)
  }
  const sha1 = sha(JSON.stringify(rapor))
  writeFileSync(join(a.cikti, `plan-${ad}.json`), JSON.stringify({ uretim: new Date().toISOString(), paketSha256: ozet0, planSha256: sha1, satirlar: rapor }, null, 1))
  const say = rapor.reduce((m, r) => ({ ...m, [r.durum]: (m[r.durum] ?? 0) + 1 }), {})
  console.log(`PLAN ${[...yazilacak.entries()].map(([t, b]) => `${t} ${b.size} satır`).join(' · ')} / ${paket.satirlar.length} hücre`)
  console.log(`SAYIM ${JSON.stringify(say)}\nPARMAK İZİ paket ${ozet0} · plan ${sha1}`)
  const durdur = rapor.filter((r) => ['canlida-yok', 'yayinda-degil', 'dolu-farkli'].includes(r.durum))
  if (durdur.length) { console.error(`⛔ ÖN KOŞUL İHLALİ (${durdur.length}) — HİÇ YAZILMADI: ${durdur.map((r) => `${r.anahtar}.${r.hucre}(${r.durum})`).join(', ')}`); return 3 }
  if (![...yazilacak.values()].some((b) => b.size)) { console.log('Yazılacak satır yok (hepsi zaten yeni hâlde).'); return 0 }

  const hazir = []
  for (const [tablo, birikim] of yazilacak) {
    if (!birikim.size) continue
    const satirlar = rpcSatirlari(tablo, birikim)
    const kuru = await yukle(tablo, satirlar, true)
    console.log(`RPC kuru koşu ${tablo}: ${JSON.stringify(kuru.ozet)}`)
    const sorun = rpcDenetle(kuru, satirlar.length, { izinli: [...new Set([...birikim.values()].flatMap((o) => Object.keys(o)))] })
    if (sorun.length) { console.error(`⛔ KURU KOŞU REDDEDİLDİ (${tablo})\n  ${sorun.join('\n  ')}`); return 3 }
    hazir.push({ tablo, satirlar })
  }
  if (!a.apply) { console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.'); return 0 }

  const yedek = join(a.cikti, `yedek-${ad}-${damga()}.json`)
  writeFileSync(yedek, JSON.stringify({ kiraci, paket: ad, paketSha256: ozet0, planSha256: sha1, hucreler: onceki }, null, 1))
  console.log(`Yedek (yazımdan önce): ${yedek}`)
  for (const { tablo, satirlar } of hazir) writeFileSync(join(a.cikti, `yazim-${ad}-${tablo}-${damga()}.json`), JSON.stringify(await yukle(tablo, satirlar, false), null, 1))

  const yanlis = []
  for (const { tablo, satirlar } of hazir) {
    const sonra = await oku(tablo, satirlar.map((x) => x[TABLOLAR[tablo].anahtar]))
    for (const s of paket.satirlar.filter((r) => r.tablo === tablo && satirlar.some((x) => x[TABLOLAR[tablo].anahtar] === r.anahtar))) {
      if (hucreKarari(sonra.get(s.anahtar)?.[hucreAyir(s.hucre).kolon], s).durum !== 'zaten-yeni') yanlis.push(`${tablo}/${s.anahtar}.${s.hucre}`)
    }
  }
  if (yanlis.length) { console.error(`⛔ YAZILDI ama beklenen hâlde değil: ${yanlis.join(', ')} · geri al: yedek ${yedek}`); return 1 }
  console.log(`YAZILDI ve doğrulandı. Geri alma yedeği: ${yedek}`)
  return 0
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  if (!a.paket || !a.cikti) throw Object.assign(new Error('Kullanım: --paket <ad> --cikti <dizin> [yazım bayrağı | geri alma bayrağı <yedek.json>] [--beklenen-ozet <sha256>]'), { kod: 2 })
  const yol = paketYolu(a.paket)
  const paket = JSON.parse(readFileSync(yol, 'utf8'))
  if (paket.paket !== a.paket) throw new Error(`paket dosyasındaki ad (${paket.paket}) dosya adıyla (${a.paket}) aynı değil`)
  baslikNoKapisi(paket)
  const ihlal = paketIhlalleri(paket)
  if (ihlal.length) { console.error(`⛔ PAKET İHLALİ (${ihlal.length}) — HİÇ YAZILMADI:\n  ${ihlal.join('\n  ')}`); return 3 }
  // §6.9 kaynak dosya özeti kapısı: kuru koşu dahil HER koşuda diskteki prototip dosyaları okunur; değişmişse durur
  if (paket.kaynak_dosyalar.length) kaynakDosyaKapisi(paket)
  console.log(`PAKET ${yol} · temiz · onay_no ${paket.onay_no} · kaynak dosya ${paket.kaynak_dosyalar.length}`)
  return calis(a, paket, yol)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().then((c) => process.exit(c), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
