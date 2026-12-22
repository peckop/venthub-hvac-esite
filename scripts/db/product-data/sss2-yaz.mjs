#!/usr/bin/env node
/**
 * OPS-ONAY-NO: 815
 * OPS-ONAY-NO: 815
 * OPS-ONAY-NO: 815
 * OPS-ONAY-NO: 815
 * OPS-ONAY-MANIFEST-SHA256: 51de5da8932b51cc04f89bdc6a70ecdbdca4d3d1c402d0a0d4f4947e269a4b80
 * KATEGORİ SSS İKİNCİ PAKETİ (KTL-209; OPS emri 22 Aralık; yalnız hazırla, kuru koş, YAZMA): birinci paketin (`sss-yaz.mjs`, OPS-812) dışında kalan 20 önerinin
 * kaynakta doğrulanan 14 sorusu, canlı `katalog_kategori_sss` tablosuna `katalog_yukle` ile (kategori başına SİL-YAZ). Kaynak: `sss2-manifest.json`; kurallar (saf, testli): `sss-kurallar.mjs`.
 * Her kategori için `mevcut` = birinci paketin yazılmış hâli (frequency-converters hariç: birinci pakette yok, canlıda boş beklenir). Canlı satırlar manifestteki `mevcut` ile
 * birebir aynı değilse o kategori yazılmaz ve paket DURUR (çıkış 3): 812 yazılmadan bu paket koşmaz. Onay numarası OPS-815.
 *
 * VARSAYILAN = KURU KOŞU (canlıdan yalnız okur, RPC `p_kuru_kosu: true`). Yazım yalnız `--apply` + OPS onay anahtarı (`_ops-onay.mjs`) +
 * `--beklenen-ozet` ile ve Recep'in "yaz" sözü sonrası OPS tarafından koşulur. Katalog penceresi koşmaz.
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/sss2-yaz.mjs --cikti <dizin> [--apply --beklenen-ozet <sha256> | --rollback <yedek.json> --beklenen-ozet <sha256>]
 *   Ortam: SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL), SUPABASE_SERVICE_ROLE_KEY. Çıkış: 0 temiz · 1 yazım/doğrulama hatası · 2 girdi · 3 ön koşul ihlali.
 * Geri alma: önceden satırı olan kategori eski satırlarına döner; satırı olmayan kategoride yeni satırlar `arsiv` durumuna çekilir (fiziksel silme yok; vitrin yalnız yayında okur).
 */
import { betikIsNo, onayDurumu } from './_ops-onay.mjs'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { ONAYLI_KIRACI, geriAlKarari, geriAlSatirlari, kategoriKarari, manifestIhlalleri, norm, yazilacakSatirlar, yedekIhlalleri } from './sss-kurallar.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
const sha = (x) => createHash('sha256').update(x).digest('hex')
const damga = () => new Date().toISOString().replace(/[:.]/g, '-')
const SECILI = 'kategori_id,sira,soru_tr,soru_en,cevap_tr,cevap_en,durum,kaynak'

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

/** Yazım onayı YAZIMIN YAPILDIĞI işlevde aranır (duzeltme4-yaz.mjs deseni): `--apply`/`--rollback` anahtar + özet olmadan hiçbir şey okumaz/yazmaz. */
export function yazimOnayi(a, manifest, manifestSha) {
  if (!a.apply && !a.rollback) return
  if (!a['beklenen-ozet']) throw new Error('YAZIM ONAYI YOK (--beklenen-ozet <sha256> zorunlu: OPS kartta onaylanan manifest özetini verir)')
  if (a['beklenen-ozet'] !== manifestSha) throw new Error(`YAZIM ONAYI YOK (verilen --beklenen-ozet ${a['beklenen-ozet'].slice(0, 12)}… diskteki manifestle (${manifestSha.slice(0, 12)}…) uyuşmuyor: onay geçersiz, yeniden sorulur)`)
  const d = onayDurumu([a.rollback ? '--rollback' : '--apply'], process.env, undefined, { isNo: betikIsNo(fileURLToPath(import.meta.url)) })
  if (!d.izin) throw new Error(`YAZIM ONAYI YOK (${d.sebep}): canlı yazım yalnız OPS penceresinde, Recep "yaz" dedikten sonra koşulur`)
  if (d.yol === 'anahtar') return
  if (a.manifest || a.kiraci) throw new Error('YAZIM ONAYI YOK (yazılı onay yolunda --manifest/--kiraci ile paket değiştirilemez)')
  const ham = readFileSync(join(BURASI, 'sss2-manifest.json'), 'utf8')
  const beklenen = /^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(readFileSync(fileURLToPath(import.meta.url), 'utf8'))?.[1]
  if (!beklenen || beklenen !== sha(ham.replace(/\r\n/g, '\n')) || JSON.stringify(manifest) !== JSON.stringify(JSON.parse(ham)) || manifestSha !== beklenen) {
    throw new Error('YAZIM ONAYI YOK (manifest onaylı pakette değil: diskteki sss2-manifest.json özeti başlıktaki OPS-ONAY-MANIFEST-SHA256 ile ya da yazılacak içerikle eşleşmiyor; yeni içerik yeni onay ister)')
  }
  const ihlal = manifestIhlalleri(manifest)
  if (ihlal.length) throw new Error(`YAZIM ONAYI YOK (manifest ihlali: ${ihlal.join('; ')})`)
  if (a.rollback) {
    const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
    if (y.manifestSha256 !== beklenen) throw new Error('YAZIM ONAYI YOK (yedek bu manifestin yazımından değil)')
  }
}

/** RPC kuru koşu raporunu denetler; boş liste = temiz. Beklenen: tek parti, satır sayısı tutar, hata yok. */
export function rpcDenetle(rapor, adet) {
  const h = []
  const o = rapor?.ozet ?? {}
  if (!rapor?.ok || o.hata) {
    for (const s of rapor?.satirlar ?? []) if (s.hatalar?.length) h.push(`satır ${s.sira}: ${s.hatalar.join('; ')}`)
    if (!h.length) h.push(`rapor başarısız: ${JSON.stringify(o)}`)
  }
  if (o.toplam !== adet) h.push(`satır sayısı ${o.toplam}, beklenen ${adet}`)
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
    body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: 'katalog_kategori_sss', p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
  })
  const kategoriler = await istek(`katalog_kategori?select=id,kod&tenant_id=eq.${encodeURIComponent(kiraci)}`)
  const idKod = new Map(kategoriler.map((k) => [k.kod, k.id]))
  const oku = async (kodlar) => {
    const out = new Map()
    for (const kod of kodlar) {
      const id = idKod.get(kod)
      if (!id) { out.set(kod, null); continue }
      const s = await istek(`katalog_kategori_sss?select=${SECILI}&tenant_id=eq.${encodeURIComponent(kiraci)}&kategori_id=eq.${id}&order=sira`)
      out.set(kod, s.map(norm))
    }
    return out
  }
  mkdirSync(a.cikti, { recursive: true })

  /* GERİ ALMA */
  if (a.rollback) {
    const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
    if (y.kiraci !== kiraci || !Array.isArray(y.kategoriler)) throw new Error('yedek dosyası bu iş ya da kiracı için değil')
    // iki onay yolunda da: yedek içeriği onaylı manifestle bağlıdır; geri alma satırları MANİFESTTEN kurulur (yedek yalnız kategori seçer)
    if (y.manifestSha256 !== manifestSha) throw new Error('YAZIM ONAYI YOK (yedek bu manifestin yazımından değil)')
    const yIhlal = yedekIhlalleri(y, manifest)
    if (yIhlal.length) throw new Error(`YAZIM ONAYI YOK (yedek manifestle uyuşmuyor: ${yIhlal.join('; ')})`)
    const simdi = await oku(y.kategoriler.map((k) => k.kod))
    const satirlar = []
    const atlanan = []
    for (const k of y.kategoriler) {
      const m = manifest.kategoriler.find((x) => x.kod === k.kod)
      const kt = geriAlKarari(simdi.get(k.kod), m)
      if (kt.durum !== 'geri-alinabilir') { atlanan.push({ kod: k.kod, neden: 'canlı satırlar yazılan paketle aynı değil (sonradan değişmiş)' }); continue }
      satirlar.push(...geriAlSatirlari(m, idKod.get(k.kod)))
    }
    console.log(`GERİ ALMA: ${satirlar.length} satır · atlanan kategori ${atlanan.length}`)
    if (satirlar.length) {
      const sorun = rpcDenetle(await yukle(satirlar, true), satirlar.length)
      if (sorun.length) throw new Error(`GERİ ALMA KURU KOŞUSU REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
      await yukle(satirlar, false)
    }
    writeFileSync(join(a.cikti, `geri-alma-sss2-${damga()}.json`), JSON.stringify({ atlanan }, null, 1))
    console.log(`GERİ ALMA TAMAM · atlanan ${JSON.stringify(atlanan)}`)
    return 0
  }

  const mevcut = await oku(manifest.kategoriler.map((k) => k.kod))
  const rapor = manifest.kategoriler.map((k) => {
    const c = mevcut.get(k.kod)
    if (c === null) return { kod: k.kod, durum: 'kategori-yok', yeni: k.yeni.length }
    return { kod: k.kod, ...kategoriKarari(c, k), canli: c.length, mevcutBeklenen: (k.mevcut ?? []).length, yeni: k.yeni.length }
  })
  const plan = { uretim: new Date().toISOString(), manifestSha256: manifestSha, satirlar: rapor }
  plan.planSha256 = sha(JSON.stringify(rapor))
  writeFileSync(join(a.cikti, 'plan-sss2.json'), JSON.stringify(plan, null, 1))
  const say = rapor.reduce((m, r) => ({ ...m, [r.durum]: (m[r.durum] ?? 0) + 1 }), {})
  console.log(`HEDEF canlı katalog_kategori_sss · ${rapor.length} kategori · ${rapor.reduce((n, r) => n + r.yeni, 0)} yeni soru`)
  console.log(`SAYIM ${JSON.stringify(say)}`)
  console.log(`PARMAK İZİ manifest ${manifestSha} · plan ${plan.planSha256}`)
  for (const r of rapor) console.log(`  ${r.durum.padEnd(11)} ${r.kod}: canlı ${r.canli ?? '-'} · beklenen mevcut ${r.mevcutBeklenen ?? '-'} · yeni ${r.yeni}`)
  const durdur = rapor.filter((r) => r.durum === 'kilit' || r.durum === 'kategori-yok')
  if (durdur.length) { console.error(`⛔ ÖN KOŞUL İHLALİ (${durdur.length}) — HİÇ YAZILMADI: ${durdur.map((r) => `${r.kod}(${r.durum})`).join(', ')}`); return 3 }
  const yazilacak = manifest.kategoriler.filter((k) => rapor.find((r) => r.kod === k.kod).durum === 'yazilacak')
  if (!yazilacak.length) { console.log('Yazılacak kategori yok (hepsi zaten yeni hâlde).'); return 0 }

  const satirlar = yazilacak.flatMap((k) => yazilacakSatirlar(k, idKod.get(k.kod)))
  const kuru = await yukle(satirlar, true)
  const sorun = rpcDenetle(kuru, satirlar.length)
  console.log(`RPC kuru koşu: ${JSON.stringify(kuru.ozet)}`)
  if (sorun.length) { console.error(`⛔ KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`); return 3 }
  if (!a.apply) { console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.'); return 0 }

  const yedek = join(a.cikti, `yedek-sss2-${damga()}.json`)
  writeFileSync(yedek, JSON.stringify({ kiraci, manifestSha256: manifestSha, planSha256: plan.planSha256, kategoriler: yazilacak.map((k) => ({ kod: k.kod, mevcut: mevcut.get(k.kod), yeni: k.yeni })) }, null, 1))
  console.log(`Yedek (yazımdan önce): ${yedek}`)
  const r = await yukle(satirlar, false)
  writeFileSync(join(a.cikti, `yazim-sss2-${damga()}.json`), JSON.stringify(r, null, 1))
  const sonra = await oku(yazilacak.map((k) => k.kod))
  const yanlis = yazilacak.filter((k) => kategoriKarari(sonra.get(k.kod), k).durum !== 'zaten-yeni')
  if (yanlis.length) { console.error(`⛔ YAZILDI ama ${yanlis.length} kategori beklenen hâlde değil: ${yanlis.map((k) => k.kod).join(', ')} · geri al: --rollback ${yedek}`); return 1 }
  console.log(`YAZILDI ve doğrulandı: ${JSON.stringify(r.ozet)}\nGERİ ALMA: node scripts/db/product-data/sss2-yaz.mjs --cikti ${a.cikti} --rollback ${yedek} --beklenen-ozet ${manifestSha}`)
  return 0
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  if (!a.cikti) throw Object.assign(new Error('Kullanım: --cikti <dizin> [--apply | --rollback <yedek.json>] [--beklenen-ozet <sha256>]'), { kod: 2 })
  const yol = resolve(a.manifest ?? join(BURASI, 'sss2-manifest.json'))
  const ham = readFileSync(yol, 'utf8')
  const manifest = JSON.parse(ham)
  const ihlal = manifestIhlalleri(manifest)
  if (ihlal.length) { console.error(`⛔ MANIFEST İHLALİ (${ihlal.length}) — HİÇ YAZILMADI:\n  ${ihlal.join('\n  ')}`); return 3 }
  const manifestSha = sha(ham.replace(/\r\n/g, '\n'))
  console.log(`MANIFEST ${yol} · ${manifest.kategoriler.length} kategori · temiz`)
  return canli(a, manifest, manifestSha)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
