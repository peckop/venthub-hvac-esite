/**
 * OPS-878 motoru (ops870-motor kalıbı; DOLU alanı değiştirir): `katalog_yukle` ile kuru koşu, yedek, yazım, geri okuma, geri alma. Varsayılan KURU KOŞU.
 * Yazım ve geri alma bayrakları yalnız OPS penceresinde, Recep "yaz" dedikten sonra, `--beklenen-ozet` ve `_ops-onay.mjs` kapısıyla.
 * Eski değer kilidi MODEL düzeyindedir: bir hücre beklenenden farklıysa o modelin hiçbir hücresi yazılmaz, rapora "atlanan-model" olarak girer (çıkış kodu 4).
 * Geri alma: yedek özeti = --beklenen-ozet = betik başlığı özeti; yedek satırları onaylı pakette, yedekteki eski değer manifestteki eski değerle aynı;
 * canlı değer onaylı yeni değerse alan yedeğe döner, yedekteki değerse iş yok, üçüncü değerse DUR (hiçbir şey yazılmaz).
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { betikIsNo, onayDurumu } from './_ops-onay.mjs'
import { rpcDenetle } from './ktl239-kurallar.mjs'
import { canliUygula, geriAlKarari, hedefKarari, manifestIhlalleri, modelKarari, yedegeDon } from './ops878-kurallar.mjs'
import { bos, jsonEsit, yedekBasligiDenetle } from './yedek-denetim-kurallari.mjs'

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

/** Yedek dosyası geri almaya uygun mu. Hata fırlatır. Dolu alanı değiştiren pakette yedekteki eski değer MANİFESTTEKİ eski değerle aynı olmalıdır. */
export function yedekDenetle(y, a, bag, manifest) {
  const ihlal = yedekBasligiDenetle({ ozet: y.ozet, kiraci: y.kiraci, is: y.is }, { beklenenOzet: a['beklenen-ozet'], baslikOzeti: baslikOzeti(bag.betik), kiraci: manifest.kiraci, is: bag.kod })
  const onayli = new Map(manifest.satirlar.map((s) => [`${s.sku}/${s.alan}`, s]))
  const gorulen = new Set()
  if (!Array.isArray(y.satirlar) || !y.satirlar.length) ihlal.push('yedekte satır yok')
  for (const x of y.satirlar ?? []) {
    const k = `${x.sku}/${x.alan}`
    const s = onayli.get(k)
    if (!s) ihlal.push(`${k}: onaylı pakette yok`)
    if (gorulen.has(k)) ihlal.push(`${k}: yedekte iki kez`)
    gorulen.add(k)
    if (s && !(s.eski === null ? bos(x.onceki) : jsonEsit(Number(x.onceki), s.eski))) ihlal.push(`${k}: yedekteki eski değer (${JSON.stringify(x.onceki)}) onaylı paketteki eski değerle (${JSON.stringify(s.eski)}) aynı değil`)
  }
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
      const k = geriAlKarari(t?.[x.alan], x.onceki ?? null, s)
      if (k.eylem === 'geri') yeni.set(x.sku, yedegeDon(t, x.alan, x.onceki ?? null))
      else if (k.eylem === 'zaten-eski') atlanan.push({ sku: x.sku, alan: x.alan })
      else dur.push(`${x.sku}.${x.alan}`)
    }
    if (dur.length) throw new Error(`GERİ ALMA DURDURULDU (canlı değer ne onaylı yeni ne yedekteki: sonradan değişmiş; HİÇBİR ŞEY yazılmadı): ${dur.join(', ')}`)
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
  const atlananModel = []
  const skular = [...new Set(satirlar.map((s) => s.sku))]
  for (const sku of skular) {
    const m = mevcut.get(sku)
    const hucreler = satirlar.filter((s) => s.sku === sku)
    if (!m) { for (const s of hucreler) rapor.push({ sku, alan: s.alan, durum: 'canlida-yok' }); continue }
    const kararlar = hucreler.map((s) => ({ s, ...hedefKarari((m.teknik ?? {})[s.alan], s) }))
    for (const k of kararlar) rapor.push({ sku, alan: k.s.alan, durum: k.durum, onceki: k.onceki ?? null })
    const mk = modelKarari(kararlar)
    if (mk === 'atla') { atlananModel.push({ sku, beklenmeyen: kararlar.filter((k) => k.durum === 'beklenmeyen').map((k) => `${k.s.alan}=${JSON.stringify(k.onceki)}`) }); continue }
    if (mk === 'zaten-yeni') continue
    let t = m.teknik ?? {}
    for (const k of kararlar) {
      if (k.durum === 'zaten-yeni') continue
      t = canliUygula(t, k.s)
      yedekSatir.push({ sku, alan: k.s.alan, onceki: k.onceki ?? null })
    }
    yaz.set(sku, t)
  }
  const sat = [...yaz.entries()].map(([sku, teknik]) => ({ sku, teknik }))
  const planSha = sha(rapor)
  writeFileSync(join(a.cikti, `plan-${bag.kod}-canli.json`), JSON.stringify({ uretim: new Date().toISOString(), manifestSha256: ozet, planSha256: planSha, satirlar: rapor, atlananModel }, null, 1))
  console.log(`HEDEF canlı katalog_model.teknik · ${satirlar.length} satır · ${skular.length} model · ${sat.length} model yazılacak · ${atlananModel.length} model ATLANDI\nSAYIM ${JSON.stringify(sayimla(rapor))}\nPARMAK İZİ manifest ${ozet} · plan ${planSha}`)
  if (atlananModel.length) console.error(`⚠ ESKİ DEĞER KİLİDİ: canlıdaki değer beklenenden farklı, model YAZILMAZ: ${atlananModel.map((x) => `${x.sku}(${x.beklenmeyen.join(', ')})`).join('; ')}`)
  const durdur = rapor.filter((r) => r.durum === 'canlida-yok')
  if (durdur.length) { console.error(`⛔ ÖN KOŞUL İHLALİ (${durdur.length}) — HİÇ YAZILMADI: ${durdur.map((r) => `${r.sku}.${r.alan}(${r.durum})`).join(', ')}`); return 3 }
  const cikis = atlananModel.length ? 4 : 0
  if (!sat.length) { console.log('Yazılacak model yok.'); return cikis }
  const kuru = await yukle(sat, true)
  console.log(`RPC kuru koşu katalog_model: ${JSON.stringify(kuru.ozet)}`)
  const sorun = rpcDenetle(kuru, sat.length, { izinli: ['teknik'] })
  if (sorun.length) { console.error(`⛔ KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`); return 3 }
  if (!a.apply) { console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.'); return cikis }

  const yedek = join(a.cikti, `yedek-${bag.kod}-canli-${damga()}.json`)
  writeFileSync(yedek, JSON.stringify({ is: bag.kod, hedef: 'canli', kiraci, ozet, planSha256: planSha, satirlar: yedekSatir, atlananModel, yazilan: satirlar.filter((s) => yedekSatir.some((x) => x.sku === s.sku && x.alan === s.alan)).map((s) => ({ sku: s.sku, alan: s.alan, deger: s.yeni })) }, null, 1))
  console.log(`Yedek (yazımdan önce): ${yedek}`)
  writeFileSync(join(a.cikti, `yazim-${bag.kod}-canli-${damga()}.json`), JSON.stringify(await yukle(sat, false), null, 1))
  const sonra = await modelOku(sat.map((x) => x.sku))
  const yanlis = satirlar.filter((s) => yaz.has(s.sku) && hedefKarari(sonra.get(s.sku)?.teknik?.[s.alan], s).durum !== 'zaten-yeni').map((s) => `${s.sku}.${s.alan}`)
  if (yanlis.length) { console.error(`⛔ YAZILDI ama beklenen hâlde değil: ${yanlis.join(', ')} · geri al: --hedef canli --rollback ${yedek}`); return 1 }
  console.log(`YAZILDI ve doğrulandı.\nGERİ ALMA: node scripts/db/product-data/${bag.betikAd} --hedef canli --cikti ${a.cikti} --rollback ${yedek} --beklenen-ozet ${ozet}`)
  return cikis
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
