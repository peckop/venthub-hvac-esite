#!/usr/bin/env node
/**
 * KTL-292 · Canlı paket (daraltılmış kapsam): Lineo ES özet metni (`katalog_ust_aile` 'lineo' `icerik.ozet['vortice-lineo-es'].metin`, TR 1 + EN 1 hücre)
 * ve `katalog_model.kisa_aciklama_en` AVE-30110 / AVE-30111 (EN 2 hücre). Toplam 4 hücre (TR 1, EN 3). Kaynak: prototip lineo.tr/en.json ve UnoPIM dökümü;
 * sha256 manifestin `kaynak_dosyalar` alanında, her koşuda diskteki dosya doğrulanır (§6.9). KTL-261/262/260'ta elenen öğeler kapsam dışıdır.
 * BOŞ HÜCRE KURALI: hücre yalnız canlıda boşsa yazılır; canlıda başka dolu değer, yayında olmayan model ya da değişmiş Türkçe varsa HİÇBİR hücre yazılmaz (çıkış 3).
 * Tek yazım yolu `katalog_yukle` RPC'si. Varsayılan KURU KOŞU; yazım ve geri alma bayrakları yalnız OPS penceresinde, Recep "yaz" dedikten sonra,
 * `--beklenen-ozet <sha256>` ve `_ops-onay.mjs` kapısıyla koşulur (bu pencere koşmaz). Başlıktaki OPS-ONAY-NO ve OPS-ONAY-MANIFEST-SHA256
 * satırları kapıyı açmaz. Geri alma: yazılan değer yerindeyse hücre eski hâline döner; sonradan değişene dokunulmaz. UnoPIM'e yazım yok.
 * OPS-ONAY-NO: 897
 * OPS-ONAY-MANIFEST-SHA256: 317848341b99f2ea013c390ccc7fccc8434c668f2d89069d2874be7174ff98ad
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ktl292-en-bosluk-yaz.mjs --cikti <dizin> [yazım bayrağı | geri alma bayrağı <yedek.json>] [--beklenen-ozet <sha256>]
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { betikIsNo, onayDurumu } from './_ops-onay.mjs'
import { kaynakDosyaKapisi } from './_kaynak-ozeti.mjs'
import { raporDenetle } from '../../icerik-hatti/katalog-vitrin-alanlari.mjs'
import { manifestIhlalleri, modelGeriAl, modelKarari, ozetGeriAl, ozetKarari, ozetYeni, rpcDenetle, sonDenetim } from './ktl292-en-bosluk-kurallar.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
const BETIK = fileURLToPath(import.meta.url)
const MANIFEST_YOLU = join(BURASI, 'ktl292-en-bosluk-manifest.json')
const sha = (x) => createHash('sha256').update(x).digest('hex')
const damga = () => new Date().toISOString().replace(/[:.]/g, '-')

export const manifestOzeti = (yol = MANIFEST_YOLU) => sha(readFileSync(yol, 'utf8').replace(/\r\n/g, '\n'))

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
    /* Yedek her onay yolunda (anahtar dahil) doğrulanır: bu manifestin yazımından olmalı; geri alma yalnız yazımdan önceki boş hâle döner. */
    const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
    const m = JSON.parse(readFileSync(manifestYolu, 'utf8'))
    if (y.manifestSha256 !== disk) throw new Error('YAZIM ONAYI YOK (yedek bu manifestin yazımından değil)')
    const o = y.ozet?.onceki
    if (o !== null && o !== undefined && (o?.tr || o?.en)) throw new Error('YAZIM ONAYI YOK (yedekte özet için boş olmayan önceki değer var: geri alma yalnız boş hâle döner)')
    const yabanci = (y.model ?? []).filter((x) => !m.model_kisa_en?.some((s) => s.sku === x.sku) || (x.onceki !== null && x.onceki !== undefined && String(x.onceki).trim() !== '')).map((x) => x.sku)
    if (yabanci.length) throw new Error(`YAZIM ONAYI YOK (yedek manifestle uyuşmuyor ya da önceki değer boş değil: ${yabanci.join(', ')})`)
  }
  if (d.yol === 'anahtar') return
  const beklenen = /^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(readFileSync(BETIK, 'utf8'))?.[1]
  if (!beklenen || beklenen !== disk) throw new Error('YAZIM ONAYI YOK (manifest onaylı pakette değil: diskteki ktl292-en-bosluk-manifest.json özeti başlıktaki OPS-ONAY-MANIFEST-SHA256 ile eşleşmiyor ya da başlıkta yok; yeni içerik yeni onay ister)')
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
  const yukle = (tablo, satirlar, kuru) => istek('rpc/katalog_yukle', { method: 'POST', body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: tablo, p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }) })
  const k = encodeURIComponent(kiraci)
  const ustOku = async () => (await istek(`katalog_ust_aile?select=id,kod,icerik&tenant_id=eq.${k}&kod=eq.lineo`))[0]
  const modelOku = async () => new Map((await istek(`katalog_model?select=sku,durum,kisa_aciklama_tr,kisa_aciklama_en&tenant_id=eq.${k}&sku=in.(${manifest.model_kisa_en.map((s) => s.sku).join(',')})`)).map((m) => [m.sku, m]))
  mkdirSync(a.cikti, { recursive: true })
  const oz = manifest.ozet[0]

  /* GERİ ALMA */
  if (a.rollback) {
    const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
    if (y.kiraci !== kiraci) throw new Error('yedek dosyası bu kiracı için değil')
    const ust = await ustOku()
    const atlanan = []
    const g = y.ozet?.yazildi ? ozetGeriAl(ust.icerik, oz, y.ozet.onceki) : { durum: 'atla' }
    if (g.durum === 'geri') {
      const sorun = raporDenetle(await yukle('katalog_ust_aile', [{ kod: 'lineo', icerik: g.icerik }], true), 'icerik', 1)
      if (sorun.length) throw new Error(`GERİ ALMA KURU KOŞUSU REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
      await yukle('katalog_ust_aile', [{ kod: 'lineo', icerik: g.icerik }], false)
    } else atlanan.push({ hedef: 'lineo.ozet', neden: 'canlı değer yazılan değer değil ya da yazılmamıştı' })
    const simdi = await modelOku()
    const geri = []
    for (const x of y.model ?? []) {
      const s = manifest.model_kisa_en.find((t) => t.sku === x.sku)
      if (s && modelGeriAl(simdi.get(x.sku), s).durum === 'geri') geri.push({ sku: x.sku, kisa_aciklama_en: null })
      else atlanan.push({ hedef: x.sku, neden: 'canlı değer yazılan değer değil' })
    }
    if (geri.length) {
      const sorun = rpcDenetle(await yukle('katalog_model', geri, true), geri.length, { izinli: ['kisa_aciklama_en'] })
      if (sorun.length) throw new Error(`GERİ ALMA KURU KOŞUSU REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
      await yukle('katalog_model', geri, false)
    }
    writeFileSync(join(a.cikti, `geri-alma-ktl292-${damga()}.json`), JSON.stringify({ atlanan }, null, 1))
    console.log(`GERİ ALMA TAMAM · özet ${g.durum === 'geri' ? 1 : 0} · model ${geri.length} · atlanan ${atlanan.length}`)
    return 0
  }

  /* PLAN */
  const ust = await ustOku()
  const mevcut = await modelOku()
  if (!ust) { console.error('⛔ ÖN KOŞUL İHLALİ — HİÇ YAZILMADI: katalog_ust_aile lineo canlıda yok'); return 3 }
  const rapor = []
  const ok = ozetKarari(ust.icerik, oz)
  rapor.push({ hedef: 'lineo.ozet.vortice-lineo-es.metin', hucre: 'tr+en', durum: ok.durum, onceki: ok.onceki ?? null })
  const modelYaz = []
  for (const s of manifest.model_kisa_en) {
    const m = mevcut.get(s.sku)
    if (m && m.durum !== 'yayinda') { rapor.push({ hedef: s.sku, hucre: 'kisa_aciklama_en', durum: 'yayinda-degil' }); continue }
    const kr = modelKarari(m, s)
    rapor.push({ hedef: s.sku, hucre: 'kisa_aciklama_en', durum: kr.durum, onceki: kr.onceki ?? null })
    if (kr.durum === 'yazilacak') modelYaz.push({ sku: s.sku, kisa_aciklama_en: s.deger, onceki: kr.onceki })
  }
  const sha1 = sha(JSON.stringify(rapor))
  writeFileSync(join(a.cikti, 'plan-ktl292.json'), JSON.stringify({ uretim: new Date().toISOString(), manifestSha256: manifestOzeti(), planSha256: sha1, satirlar: rapor }, null, 1))
  const say = rapor.reduce((m, r) => ({ ...m, [r.durum]: (m[r.durum] ?? 0) + 1 }), {})
  console.log(`PLAN özet ${ok.durum === 'yazilacak' ? 1 : 0}/1 (TR 1 + EN 1 hücre) · model ${modelYaz.length}/${manifest.model_kisa_en.length} (EN ${modelYaz.length} hücre)`)
  console.log(`SAYIM ${JSON.stringify(say)}\nPARMAK İZİ manifest ${manifestOzeti()} · plan ${sha1}`)
  const durdur = rapor.filter((r) => ['canlida-yok', 'yayinda-degil', 'beklenmeyen'].includes(r.durum))
  if (durdur.length) { console.error(`⛔ ÖN KOŞUL İHLALİ (${durdur.length}) — HİÇ YAZILMADI: ${durdur.map((r) => `${r.hedef}(${r.durum}${r.onceki != null ? `: ${JSON.stringify(r.onceki)}` : ''})`).join(', ')}`); return 3 }
  if (ok.durum !== 'yazilacak' && !modelYaz.length) { console.log('Yazılacak hücre yok (hepsi zaten yeni hâlde).'); return 0 }

  const yeniIcerik = ok.durum === 'yazilacak' ? ozetYeni(ust.icerik, oz) : null
  if (yeniIcerik) {
    const sorun = raporDenetle(await yukle('katalog_ust_aile', [{ kod: 'lineo', icerik: yeniIcerik }], true), 'icerik', 1)
    if (sorun.length) { console.error(`⛔ KURU KOŞU REDDEDİLDİ (katalog_ust_aile)\n  ${sorun.join('\n  ')}`); return 3 }
  }
  if (modelYaz.length) {
    const satir = modelYaz.map((x) => ({ sku: x.sku, kisa_aciklama_en: x.kisa_aciklama_en }))
    const kuru = await yukle('katalog_model', satir, true)
    console.log(`RPC kuru koşu katalog_model: ${JSON.stringify(kuru.ozet)}`)
    const sorun = rpcDenetle(kuru, satir.length, { izinli: ['kisa_aciklama_en'] })
    if (sorun.length) { console.error(`⛔ KURU KOŞU REDDEDİLDİ (katalog_model)\n  ${sorun.join('\n  ')}`); return 3 }
  }
  if (!a.apply) { console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.'); return 0 }

  const yedek = join(a.cikti, `yedek-ktl292-${damga()}.json`)
  writeFileSync(yedek, JSON.stringify({ kiraci, manifestSha256: manifestOzeti(), planSha256: sha1, ozet: { yazildi: !!yeniIcerik, onceki: ok.onceki ?? null }, icerikOnceki: ust.icerik, model: modelYaz.map((x) => ({ sku: x.sku, onceki: x.onceki })) }, null, 1))
  console.log(`Yedek (yazımdan önce): ${yedek}`)
  if (yeniIcerik) writeFileSync(join(a.cikti, `yazim-ktl292-ust-aile-${damga()}.json`), JSON.stringify(await yukle('katalog_ust_aile', [{ kod: 'lineo', icerik: yeniIcerik }], false), null, 1))
  if (modelYaz.length) writeFileSync(join(a.cikti, `yazim-ktl292-model-${damga()}.json`), JSON.stringify(await yukle('katalog_model', modelYaz.map((x) => ({ sku: x.sku, kisa_aciklama_en: x.kisa_aciklama_en })), false), null, 1))

  const sUst = await ustOku()
  const sModel = await modelOku()
  const yanlis = []
  if (yeniIcerik) yanlis.push(...sonDenetim(ust.icerik, sUst.icerik, yeniIcerik))
  for (const s of manifest.model_kisa_en) if (modelKarari(sModel.get(s.sku), s).durum !== 'zaten-yeni') yanlis.push(`${s.sku}.kisa_aciklama_en beklenen hâlde değil`)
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
  kaynakDosyaKapisi(manifest)
  console.log(`MANIFEST ${MANIFEST_YOLU} · temiz · kaynak dosya özeti tutuyor`)
  return calis(a, manifest)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
