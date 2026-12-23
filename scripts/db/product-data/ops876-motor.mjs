/**
 * OPS-876 motoru: ops870-motor.mjs kopyası (yalnız canlı kolu; UnoPIM yazımı yok), geri alma yolu ortak yedek denetimiyle sertleştirilmiş.
 * Manifestte "eski null" satırları canlı katalog_model.teknik'e YALNIZ BOŞ alana yazılır. Çağıran betik (`ops876-yaz.mjs`) başlığında OPS-ONAY-NO ve OPS-ONAY-MANIFEST-SHA256 taşır.
 * Varsayılan KURU KOŞU. Yazım ve geri alma bayrakları yalnız OPS penceresinde, Recep "yaz" dedikten sonra, `--beklenen-ozet` ve `_ops-onay.mjs` kapısıyla.
 * Geri alma: yedek özeti = --beklenen-ozet = betik başlığı özeti; yedek satırları onaylı pakette ve eski değeri boş; canlı değer onaylı değerse alan çıkarılır, başka değerse DUR.
 * Canlı yazım yalnız `katalog_yukle` RPC'si (karar 413).
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { betikIsNo, onayDurumu } from './_ops-onay.mjs'
import { rpcDenetle } from './ktl239-kurallar.mjs'
import { canliUygula, geriAlKarari, hedefKarari, manifestIhlalleri } from './ops876-kurallar.mjs'
import { yedekBasligiDenetle, yedekSatirlariDenetle } from './yedek-denetim-kurallari.mjs'

const sha = (x) => createHash('sha256').update(typeof x === 'string' ? x : JSON.stringify(x)).digest('hex')
const damga = () => new Date().toISOString().replace(/[:.]/g, '-')
const sayimla = (rapor) => rapor.reduce((a, r) => { a[r.durum] = (a[r.durum] ?? 0) + 1; return a }, {})
const baslikOzeti = (betik) => /^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(readFileSync(betik, 'utf8'))?.[1] ?? null

export const manifestOzeti = (yol) => sha(readFileSync(yol, 'utf8').replace(/\r\n/g, '\n'))

export function argumanlar(argv) {
  const a = { apply: false }
  const degerli = ['hedef', 'cikti', 'rollback', 'beklenen-ozet']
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
export function yazimOnayi(a, bag, env = process.env) {
  if (!a.apply && !a.rollback) return
  if (!a['beklenen-ozet']) throw new Error('YAZIM ONAYI YOK (--beklenen-ozet <sha256> zorunlu: OPS kartta onaylanan manifest özetini verir)')
  const disk = manifestOzeti(bag.manifestYolu)
  if (a['beklenen-ozet'] !== disk) throw new Error('YAZIM ONAYI YOK (verilen --beklenen-ozet diskteki manifestin özetiyle eşleşmiyor: onaylanan paket değil)')
  const d = onayDurumu([a.rollback ? '--rollback' : '--apply'], env, undefined, { isNo: betikIsNo(bag.betik) })
  if (!d.izin) throw new Error(`YAZIM ONAYI YOK (${d.sebep}): canlı yazım yalnız OPS penceresinde, Recep "yaz" dedikten sonra koşulur`)
  if (d.yol === 'anahtar') return
  const beklenen = baslikOzeti(bag.betik)
  if (!beklenen || beklenen !== disk) throw new Error('YAZIM ONAYI YOK (manifest onaylı pakette değil: diskteki manifest özeti betik başlığındaki OPS-ONAY-MANIFEST-SHA256 ile eşleşmiyor; yeni içerik yeni onay ister)')
  const ihlal = manifestIhlalleri(JSON.parse(readFileSync(bag.manifestYolu, 'utf8')), bag.kural)
  if (ihlal.length) throw new Error(`YAZIM ONAYI YOK (manifest ihlali: ${ihlal.join('; ')})`)
}

/** Yedek dosyası geri almaya uygun mu (ortak kurallar). Hata fırlatır. */
export function yedekDenetle(y, a, bag, manifest) {
  const ihlal = [
    ...yedekBasligiDenetle({ ozet: y.ozet, kiraci: y.kiraci, is: y.is }, { beklenenOzet: a['beklenen-ozet'], baslikOzeti: baslikOzeti(bag.betik), kiraci: manifest.kiraci, is: bag.kod }),
    ...yedekSatirlariDenetle((y.satirlar ?? []).map((x) => ({ anahtar: `${x.sku}/${x.alan}`, eski: x.onceki })), manifest.satirlar.map((s) => `${s.sku}/${s.alan}`)),
  ]
  if (ihlal.length) throw new Error(`YEDEK REDDEDİLDİ\n  ${ihlal.join('\n  ')}`)
}

export async function canli(a, manifest, bag, env = process.env) {
  yazimOnayi(a, bag, env)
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
  const yukle = (satirlar, kuru) => istek('rpc/katalog_yukle', {
    method: 'POST',
    body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: 'katalog_model', p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
  })
  const modelOku = async (skular) => {
    const out = new Map()
    for (const m of await istek(`katalog_model?select=sku,teknik&tenant_id=eq.${encodeURIComponent(kiraci)}&sku=in.(${skular.join(',')})`)) out.set(m.sku, m)
    return out
  }
  const satirlar = manifest.satirlar.filter((s) => s.hedef === 'canli')
  mkdirSync(a.cikti, { recursive: true })
  const ozet = manifestOzeti(bag.manifestYolu)

  if (a.rollback) {
    const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
    yedekDenetle(y, a, bag, manifest)
    const simdi = await modelOku([...new Set(y.satirlar.map((x) => x.sku))])
    const yeni = new Map()
    const atlanan = []
    const dur = []
    for (const x of y.satirlar) {
      const s = satirlar.find((q) => q.sku === x.sku && q.alan === x.alan)
      const t = yeni.get(x.sku) ?? simdi.get(x.sku)?.teknik
      const k = geriAlKarari(t?.[x.alan], s)
      if (k.eylem === 'geri') { const tt = { ...(t ?? {}) }; delete tt[x.alan]; yeni.set(x.sku, tt) }
      else if (k.eylem === 'zaten-eski') atlanan.push({ sku: x.sku, alan: x.alan })
      else dur.push(`${x.sku}.${x.alan}`)
    }
    if (dur.length) throw new Error(`GERİ ALMA DURDURULDU (canlı değer onaylı değer değil, sonradan değişmiş; HİÇBİR ŞEY yazılmadı): ${dur.join(', ')}`)
    const sat = [...yeni.entries()].map(([sku, teknik]) => ({ sku, teknik }))
    if (sat.length) {
      const sorun = rpcDenetle(await yukle(sat, true), sat.length, { izinli: ['teknik'] })
      if (sorun.length) throw new Error(`GERİ ALMA KURU KOŞUSU REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
      await yukle(sat, false)
    }
    writeFileSync(join(a.cikti, `geri-alma-${bag.kod}-canli-${damga()}.json`), JSON.stringify({ atlanan }, null, 1))
    console.log(`GERİ ALMA TAMAM (canlı) · model ${sat.length} · zaten eski ${atlanan.length}`)
    return 0
  }

  const mevcut = await modelOku([...new Set(satirlar.map((s) => s.sku))])
  const rapor = []
  const yaz = new Map()
  const yedekSatir = []
  for (const s of satirlar) {
    const m = mevcut.get(s.sku)
    if (!m) { rapor.push({ sku: s.sku, alan: s.alan, durum: 'canlida-yok' }); continue }
    const t = yaz.get(s.sku) ?? m.teknik ?? {}
    const k = hedefKarari(t[s.alan], s)
    rapor.push({ sku: s.sku, alan: s.alan, durum: k.durum, onceki: k.onceki ?? null })
    if (k.durum === 'yazilacak') { yaz.set(s.sku, canliUygula(t, s)); yedekSatir.push({ sku: s.sku, alan: s.alan, onceki: k.onceki }) }
  }
  const sat = [...yaz.entries()].map(([sku, teknik]) => ({ sku, teknik }))
  const planSha = sha(rapor)
  writeFileSync(join(a.cikti, `plan-${bag.kod}-canli.json`), JSON.stringify({ uretim: new Date().toISOString(), manifestSha256: ozet, planSha256: planSha, satirlar: rapor }, null, 1))
  console.log(`HEDEF canlı katalog_model.teknik · ${satirlar.length} satır · ${sat.length} model yazılacak\nSAYIM ${JSON.stringify(sayimla(rapor))}\nPARMAK İZİ manifest ${ozet} · plan ${planSha}`)
  const durdur = rapor.filter((r) => ['canlida-yok', 'beklenmeyen'].includes(r.durum))
  if (durdur.length) { console.error(`⛔ ÖN KOŞUL İHLALİ (${durdur.length}) — HİÇ YAZILMADI: ${durdur.map((r) => `${r.sku}.${r.alan}(${r.durum}: ${JSON.stringify(r.onceki)})`).join(', ')}`); return 3 }
  if (!sat.length) { console.log('Yazılacak satır yok (hepsi zaten yeni hâlde).'); return 0 }
  const kuru = await yukle(sat, true)
  console.log(`RPC kuru koşu katalog_model: ${JSON.stringify(kuru.ozet)}`)
  const sorun = rpcDenetle(kuru, sat.length, { izinli: ['teknik'] })
  if (sorun.length) { console.error(`⛔ KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`); return 3 }
  if (!a.apply) { console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.'); return 0 }

  const yedek = join(a.cikti, `yedek-${bag.kod}-canli-${damga()}.json`)
  writeFileSync(yedek, JSON.stringify({ is: bag.kod, hedef: 'canli', kiraci, ozet, planSha256: planSha, satirlar: yedekSatir, yazilan: satirlar.filter((s) => yedekSatir.some((x) => x.sku === s.sku && x.alan === s.alan)).map((s) => ({ sku: s.sku, alan: s.alan, deger: s.yeni })) }, null, 1))
  console.log(`Yedek (yazımdan önce): ${yedek}`)
  writeFileSync(join(a.cikti, `yazim-${bag.kod}-canli-${damga()}.json`), JSON.stringify(await yukle(sat, false), null, 1))
  const sonra = await modelOku(sat.map((x) => x.sku))
  const yanlis = satirlar.filter((s) => hedefKarari(sonra.get(s.sku)?.teknik?.[s.alan], s).durum !== 'zaten-yeni').map((s) => `${s.sku}.${s.alan}`)
  if (yanlis.length) { console.error(`⛔ YAZILDI ama beklenen hâlde değil: ${yanlis.join(', ')} · geri al: --hedef canli --rollback ${yedek}`); return 1 }
  console.log(`YAZILDI ve doğrulandı.\nGERİ ALMA: node scripts/db/product-data/${bag.betikAd} --hedef canli --cikti ${a.cikti} --rollback ${yedek} --beklenen-ozet ${ozet}`)
  return 0
}

/** Ortak giriş: argümanları okur, manifesti doğrular, hedefe yönlendirir. */
export async function main(argv, bag) {
  const a = argumanlar(argv)
  if (a.hedef !== 'canli' || !a.cikti) throw Object.assign(new Error(`Kullanım: ${bag.betikAd} --hedef canli --cikti <dizin> [--apply | --rollback <yedek.json>] [--beklenen-ozet <sha256>]`), { kod: 2 })
  const manifest = JSON.parse(readFileSync(bag.manifestYolu, 'utf8'))
  const ihlal = manifestIhlalleri(manifest, bag.kural)
  if (ihlal.length) { console.error(`⛔ MANIFEST İHLALİ (${ihlal.length}) — HİÇ YAZILMADI:\n  ${ihlal.join('\n  ')}`); return 3 }
  console.log(`MANIFEST ${bag.manifestYolu} · temiz`)
  return canli(a, manifest, bag)
}
