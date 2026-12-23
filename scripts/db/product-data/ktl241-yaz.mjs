#!/usr/bin/env node
/**
 * KTL-241 / OPS-844 · Nimus/Nimax 15 modelin ürün kodu düzeltmesi (site tarafı): yeni sku'lu satırı ekle, eskiyi taslağa çek.
 * Kaynak: Casals CV092024 ve CV032025, iki baskıda aynı kod (manifest, sayfa ve satır numarasıyla). Eski satırın teknik verisine dokunulmaz.
 * Tek yazım yolu `katalog_yukle` RPC'si (karar 413). Varsayılan KURU KOŞU; `--apply`/`--rollback` yalnız OPS penceresinde,
 * Recep "yaz" dedikten sonra, `--beklenen-ozet <sha256>` ve `_ops-onay.mjs` kapısıyla koşulur (bu pencere koşmaz). `--hedef golge` yalnız gölge veritabanıdır.
 * Veri: `ktl241-manifest.json`; kurallar (saf, testli): `ktl241-kurallar.mjs`. Aşamalar kurallar dosyasının başında; durum her koşuda
 * veritabanından okunur, yarıda kesilen koşu yeniden başlatılınca kaldığı yerden sürer. Paketteki canlı durum yazım anında yeniden okunur.
 * OPS-ONAY-NO: 844
 * OPS-ONAY-MANIFEST-SHA256: 4f870aa01a0f720b7e1e72f36f68da4b488f6fa81a745cecb67abea0c3cd423f
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ktl241-yaz.mjs --cikti <dizin> [--apply | --rollback <yedek.json>] [--beklenen-ozet <sha256>]
 *   gölge: ... --hedef golge --konteyner <konteyner> --db <golge_...> [--kiraci <uuid>] [--apply | --rollback <yedek.json>]
 * Çıkış: 0 temiz · 1 yazım/doğrulama hatası · 2 girdi · 3 ön koşul ihlali.
 */
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { betikIsNo, onayDurumu } from './_ops-onay.mjs'
import {
  AILE_KODLARI, manifestIhlalleri, modelAsamasi, olcuBirlestir, olcuTemizle, rpcDenetle,
  yeniGorselSatiri, yeniKademeSatiri, yeniModelSatiri,
} from './ktl241-kurallar.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
const BETIK = fileURLToPath(import.meta.url)
const MANIFEST_YOLU = join(BURASI, 'ktl241-manifest.json')
const sha = (x) => createHash('sha256').update(x).digest('hex')
const damga = () => new Date().toISOString().replace(/[:.]/g, '-')
export const manifestOzeti = (yol = MANIFEST_YOLU) => sha(readFileSync(yol, 'utf8').replace(/\r\n/g, '\n'))

export function argumanlar(argv) {
  const a = { apply: false, hedef: 'canli' }
  const degerli = ['cikti', 'rollback', 'beklenen-ozet', 'hedef', 'konteyner', 'db', 'kiraci']
  for (let i = 0; i < argv.length; i++) {
    const ad = argv[i].startsWith('--') ? argv[i].slice(2) : null
    if (ad === 'apply') { a.apply = true; continue }
    if (!ad || !degerli.includes(ad)) throw new Error(`bilinmeyen argüman: ${argv[i]}`)
    const d = argv[++i]
    if (!d || d.startsWith('--')) throw new Error(`--${ad} değer ister`)
    a[ad] = d
  }
  if (!['canli', 'golge'].includes(a.hedef)) throw new Error('--hedef canli ya da golge')
  if (a.hedef === 'golge' && !(/golge/.test(a.konteyner ?? '') && /^golge/.test(a.db ?? ''))) throw new Error('gölge hedefi için --konteyner ve --db "golge" içermeli')
  return a
}

/** Yazım onayı yazımın yapıldığı işlevde aranır; kuru koşu ve gölge onay istemez. */
export function yazimOnayi(a, env = process.env, manifestYolu = MANIFEST_YOLU) {
  if (a.hedef === 'golge' || (!a.apply && !a.rollback)) return
  if (!a['beklenen-ozet']) throw new Error('YAZIM ONAYI YOK (--beklenen-ozet <sha256> zorunlu: OPS kartta onaylanan manifest özetini verir)')
  const disk = manifestOzeti(manifestYolu)
  if (a['beklenen-ozet'] !== disk) throw new Error('YAZIM ONAYI YOK (verilen --beklenen-ozet diskteki manifestin özetiyle eşleşmiyor: onaylanan paket değil)')
  const d = onayDurumu([a.rollback ? '--rollback' : '--apply'], env, undefined, { isNo: betikIsNo(BETIK) })
  if (!d.izin) throw new Error(`YAZIM ONAYI YOK (${d.sebep}): canlı yazım yalnız OPS penceresinde, Recep "yaz" dedikten sonra koşulur`)
  if (d.yol === 'anahtar') return
  const beklenen = /^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(readFileSync(BETIK, 'utf8'))?.[1]
  if (!beklenen || beklenen !== disk) throw new Error('YAZIM ONAYI YOK (manifest onaylı pakette değil: diskteki ktl241-manifest.json özeti başlıktaki OPS-ONAY-MANIFEST-SHA256 ile eşleşmiyor; yeni içerik yeni onay ister)')
  const ihlal = manifestIhlalleri(JSON.parse(readFileSync(manifestYolu, 'utf8')))
  if (ihlal.length) throw new Error(`YAZIM ONAYI YOK (manifest ihlali: ${ihlal.join('; ')})`)
}

/* ───────────────────────── aktarım: REST (canlı) ya da psql (gölge) ───────────────────────── */
export function aktarimKur(a, kiraci, env = process.env) {
  const inList = (xs) => `(${xs.join(',')})`
  if (a.hedef === 'golge') {
    const psql = (sql) => {
      const out = execFileSync('docker', ['exec', '-i', a.konteyner, 'psql', '-U', 'postgres', '-d', a.db, '-At', '-q', '-v', 'ON_ERROR_STOP=1'], { input: `select set_config('request.jwt.claims', '{"role":"service_role"}', false);\n${sql}`, encoding: 'utf8', maxBuffer: 1 << 28 })
      return JSON.parse(out.trim().split('\n').pop())
    }
    const oku = (tablo, kosul) => psql(`select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.${tablo} t where t.tenant_id = '${kiraci}'::uuid and ${kosul};`)
    const lit = (xs) => xs.map((x) => `'${String(x).replace(/'/g, "''")}'`).join(',')
    return {
      modelOku: (skular) => oku('katalog_model', `t.sku in (${lit(skular)})`),
      cocukOku: (tablo, idler) => (idler.length ? oku(tablo, `t.model_id in (${lit(idler)})`) : []),
      aileOku: (kodlar) => oku('katalog_aile', `t.kod in (${lit(kodlar)})`),
      yukle: (tablo, satirlar, kuru) => psql(`select public.katalog_yukle('${kiraci}'::uuid, '${tablo}', $j$${JSON.stringify(satirlar)}$j$::jsonb, 'katalog_betigi', ${kuru ? 'true' : 'false'});`),
    }
  }
  const url = env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) throw new Error('SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const baslik = { apikey: anahtar, Authorization: `Bearer ${anahtar}`, 'Content-Type': 'application/json' }
  const istek = async (yol, secenek = {}) => {
    const r = await fetch(`${url}/rest/v1/${yol}`, { ...secenek, headers: baslik, signal: AbortSignal.timeout(30000) })
    const g = await r.json().catch(() => null)
    if (!r.ok) throw new Error(`${yol.split('?')[0]}: HTTP ${r.status} ${g?.message ?? ''}`)
    return g
  }
  const k = encodeURIComponent(kiraci)
  return {
    modelOku: (skular) => istek(`katalog_model?select=*&tenant_id=eq.${k}&sku=in.${inList(skular)}`),
    cocukOku: (tablo, idler) => (idler.length ? istek(`${tablo}?select=*&tenant_id=eq.${k}&model_id=in.${inList(idler)}`) : []),
    aileOku: (kodlar) => istek(`katalog_aile?select=*&tenant_id=eq.${k}&kod=in.${inList(kodlar)}`),
    yukle: (tablo, satirlar, kuru) => istek('rpc/katalog_yukle', { method: 'POST', body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: tablo, p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }) }),
  }
}

/* ───────────────────────── durum okuma ───────────────────────── */
export async function durumOku(ak, manifest) {
  const skular = manifest.modeller.flatMap((x) => [x.eski_sku, x.yeni_sku])
  const satirlar = new Map((await ak.modelOku(skular)).map((m) => [m.sku, m]))
  const idler = [...satirlar.values()].map((m) => m.id)
  const kademe = await ak.cocukOku('katalog_model_kademe', idler)
  const gorsel = await ak.cocukOku('katalog_model_gorsel', idler)
  const grupla = (liste) => liste.reduce((m, s) => m.set(s.model_id, [...(m.get(s.model_id) ?? []), s]), new Map())
  const kg = grupla(kademe), gg = grupla(gorsel)
  return manifest.modeller.map((x) => {
    const eski = satirlar.get(x.eski_sku), yeni = satirlar.get(x.yeni_sku)
    const d = {
      x, eski, yeni,
      eskiKademe: kg.get(eski?.id) ?? [], yeniKademe: kg.get(yeni?.id) ?? [],
      eskiGorsel: gg.get(eski?.id) ?? [], yeniGorsel: gg.get(yeni?.id) ?? [],
    }
    return { ...d, ...modelAsamasi(d) }
  })
}

const haritaOlustur = (manifest) => manifest.modeller.map((x) => [x.eski_sku, x.yeni_sku])

async function parcala(ak, tablo, satirlar, kuru, { ekleBeklenen = 0, ad }) {
  if (!satirlar.length) return { ozet: { toplam: 0 } }
  const rapor = await ak.yukle(tablo, satirlar, kuru)
  const sorun = rpcDenetle(rapor, satirlar.length, { ekleBeklenen })
  if (sorun.length) throw new Error(`${ad} ${kuru ? 'KURU KOŞUSU' : 'YAZIMI'} REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
  return rapor
}

/* ───────────────────────── koşu ───────────────────────── */
/**
 * @param {Record<string, any>} a
 * @param {any} manifest
 * @param {{log?: (...x: any[]) => void, ak?: any}} [secenek]
 */
export async function calis(a, manifest, { log = console.log, ak: akEnjekte } = {}) {
  yazimOnayi(a)
  const kiraci = a.kiraci ?? manifest.kiraci
  if (a.hedef === 'canli' && kiraci !== manifest.kiraci) throw new Error('canlıda kiracı manifestteki kiracıdır')
  const ak = akEnjekte ?? aktarimKur(a, kiraci)
  const harita = haritaOlustur(manifest)
  mkdirSync(a.cikti, { recursive: true })
  const ozet = manifestOzeti()
  const hedefAd = a.hedef === 'golge' ? `GÖLGE ${a.db}` : 'CANLI'

  if (a.rollback) return geriAl(a, manifest, ak, harita, ozet, log)

  /* PLAN */
  const t0 = await durumOku(ak, manifest)
  const hata = t0.filter((d) => d.asama === 'hata')
  const say = t0.reduce((m, d) => ({ ...m, [d.asama]: (m[d.asama] ?? 0) + 1 }), {})
  const aile0 = await ak.aileOku(AILE_KODLARI)
  const aileEksik = AILE_KODLARI.filter((k) => !aile0.some((x) => x.kod === k))
  const planSha = sha(JSON.stringify(t0.map((d) => [d.x.eski_sku, d.asama])))
  writeFileSync(join(a.cikti, 'plan-ktl241.json'), JSON.stringify({ hedef: hedefAd, uretim: new Date().toISOString(), manifestSha256: ozet, planSha256: planSha, satirlar: t0.map((d) => ({ eski: d.x.eski_sku, yeni: d.x.yeni_sku, asama: d.asama, hata: d.hata ?? null })) }, null, 1))
  log(`HEDEF ${hedefAd} · PLAN ${t0.length} model · AŞAMA ${JSON.stringify(say)}\nPARMAK İZİ manifest ${ozet} · plan ${planSha}`)
  if (hata.length || aileEksik.length) {
    console.error(`⛔ ÖN KOŞUL İHLALİ — HİÇ YAZILMADI:\n  ${[...hata.map((d) => `${d.x.eski_sku}: ${d.hata}`), ...aileEksik.map((k) => `aile ${k} canlıda yok`)].join('\n  ')}`)
    return 3
  }
  if (t0.every((d) => d.asama === 'bitti')) {
    const kalan = aile0.filter((f) => olcuTemizle(f.olcu_cizimi, harita))
    if (!kalan.length) { log('Yazılacak bir şey yok (hepsi bitti).'); return 0 }
  }

  /* KURU KOŞU: yalnız ilk aşamanın satırları RPC'de doğrulanabilir (sonrakiler yeni model_id ister) */
  const eklenecek = t0.filter((d) => d.asama === 'ekle')
  const modelSatirlari = eklenecek.map((d) => yeniModelSatiri(d.eski, d.x.yeni_sku, 'taslak'))
  if (modelSatirlari.length) {
    await parcala(ak, 'katalog_model', modelSatirlari, true, { ekleBeklenen: modelSatirlari.length, ad: 'katalog_model (ekle)' })
    log(`RPC kuru koşu katalog_model: ${modelSatirlari.length} yeni satır (taslak) temiz`)
  }
  const gecisSatirlari = t0.filter((d) => d.asama === 'gecis')
  if (gecisSatirlari.length) {
    const s = gecisSatirlari.flatMap((d) => [{ sku: d.x.yeni_sku, durum: 'yayinda' }, { sku: d.x.eski_sku, durum: 'taslak' }])
    await parcala(ak, 'katalog_model', s, true, { ad: 'katalog_model (geçiş)' })
    log(`RPC kuru koşu geçiş: ${s.length} satır temiz`)
  }
  if (!a.apply) { log('KURU KOŞU temiz; hiçbir şey yazılmadı.'); return 0 }
  if (a.hedef === 'canli') log('UYARI: eski kodlu adreslerin yeni kodlu adrese 308 yönlendirmesi (ALTYAPI) yayında olmalı; sırayı OPS tutar, bu betik engellemez.')

  /* YEDEK (yazımdan önce; geri alma ilk koşunun yedeğini ister) */
  const yedek = join(a.cikti, `yedek-ktl241-${damga()}.json`)
  writeFileSync(yedek, JSON.stringify({ hedef: hedefAd, kiraci, manifestSha256: ozet, planSha256: planSha, baslangicAsamalari: Object.fromEntries(t0.map((d) => [d.x.eski_sku, d.asama])), aile: Object.fromEntries(aile0.map((f) => [f.kod, f.olcu_cizimi])) }, null, 1))
  log(`Yedek (yazımdan önce): ${yedek}`)

  /* 1 EKLE */
  if (modelSatirlari.length) {
    await parcala(ak, 'katalog_model', modelSatirlari, false, { ekleBeklenen: modelSatirlari.length, ad: 'katalog_model (ekle)' })
    log(`1 ekle: ${modelSatirlari.length} yeni model (taslak)`)
  }
  /* 2 ÇOCUK (durum yeniden okunur: yeni model_id'ler oluştu) */
  let t = await durumOku(ak, manifest)
  const kademeS = [], gorselS = []
  for (const d of t.filter((x) => x.asama === 'cocuk')) {
    const mevcutK = new Set(d.yeniKademe.map((k) => String(k.kademe_no)))
    const mevcutG = new Set(d.yeniGorsel.map((g) => g.yol))
    for (const k of d.eskiKademe) if (!mevcutK.has(String(k.kademe_no))) kademeS.push(yeniKademeSatiri(k, d.yeni.id, 'taslak'))
    for (const g of d.eskiGorsel) if (!mevcutG.has(g.yol)) gorselS.push(yeniGorselSatiri(g, d.yeni.id, 'taslak'))
  }
  if (kademeS.length) await parcala(ak, 'katalog_model_kademe', kademeS, false, { ekleBeklenen: kademeS.length, ad: 'kademe (kopya)' })
  if (gorselS.length) await parcala(ak, 'katalog_model_gorsel', gorselS, false, { ekleBeklenen: gorselS.length, ad: 'görsel (kopya)' })
  log(`2 çocuk: kademe ${kademeS.length}, görsel ${gorselS.length} (taslak)`)
  /* 3 ÇİZİM (birleştir) */
  const aileBirlesim = (await ak.aileOku(AILE_KODLARI)).map((f) => ({ kod: f.kod, olcu_cizimi: olcuBirlestir(f.olcu_cizimi, harita) })).filter((x) => x.olcu_cizimi)
  if (aileBirlesim.length) await parcala(ak, 'katalog_aile', aileBirlesim, false, { ad: 'aile olcu_cizimi (birleştir)' })
  log(`3 çizim: ${aileBirlesim.length} aile satırına yeni anahtarlar eklendi`)
  /* 4 GEÇİŞ (tek çağrı, tek işlem) */
  t = await durumOku(ak, manifest)
  const bekleyen = t.filter((d) => d.asama === 'hata')
  if (bekleyen.length) throw new Error(`GEÇİŞ ÖNCESİ DURUM HATALI: ${bekleyen.map((d) => `${d.x.eski_sku}: ${d.hata}`).join('; ')} · geri al: --rollback ${yedek}`)
  const gecis = t.filter((d) => d.asama === 'gecis').flatMap((d) => [{ sku: d.x.yeni_sku, durum: 'yayinda' }, { sku: d.x.eski_sku, durum: 'taslak' }])
  if (gecis.length) await parcala(ak, 'katalog_model', gecis, false, { ad: 'katalog_model (geçiş)' })
  log(`4 geçiş: ${gecis.length / 2 || 0} model (yeni yayında, eski taslak) tek işlemde`)
  /* 5 ÇOCUK YAYIN */
  t = await durumOku(ak, manifest)
  const kYay = [], gYay = []
  for (const d of t.filter((x) => x.asama === 'cocuk-yayin')) {
    for (const k of d.yeniKademe) if (k.durum !== 'yayinda') kYay.push({ model_id: d.yeni.id, kademe_no: k.kademe_no, durum: 'yayinda' })
    for (const g of d.yeniGorsel) if (g.durum !== 'yayinda') gYay.push({ model_id: d.yeni.id, yol: g.yol, durum: 'yayinda' })
  }
  if (kYay.length) await parcala(ak, 'katalog_model_kademe', kYay, false, { ad: 'kademe (yayın)' })
  if (gYay.length) await parcala(ak, 'katalog_model_gorsel', gYay, false, { ad: 'görsel (yayın)' })
  log(`5 çocuk yayın: kademe ${kYay.length}, görsel ${gYay.length}`)
  /* 6 ÇİZİM TEMİZLE */
  t = await durumOku(ak, manifest)
  const hepsiBitti = t.every((d) => d.asama === 'bitti')
  if (hepsiBitti) {
    const temiz = (await ak.aileOku(AILE_KODLARI)).map((f) => ({ kod: f.kod, olcu_cizimi: olcuTemizle(f.olcu_cizimi, harita) })).filter((x) => x.olcu_cizimi)
    if (temiz.length) await parcala(ak, 'katalog_aile', temiz, false, { ad: 'aile olcu_cizimi (temizle)' })
    log(`6 çizim temizle: ${temiz.length} aile satırından eski anahtarlar kaldırıldı`)
  }
  /* GERİ OKUMA */
  const son = await durumOku(ak, manifest)
  const aileSon = await ak.aileOku(AILE_KODLARI)
  const yanlis = []
  for (const d of son) {
    if (d.asama !== 'bitti') yanlis.push(`${d.x.eski_sku}: aşama ${d.asama}${d.hata ? ` (${d.hata})` : ''}`)
    else if (d.eski.durum !== 'taslak' || d.yeni.durum !== 'yayinda') yanlis.push(`${d.x.eski_sku}: durum eski ${d.eski.durum} yeni ${d.yeni.durum}`)
  }
  for (const f of aileSon) for (const [eski, y] of harita) {
    const o = f.olcu_cizimi?.olcu ?? {}
    if (eski in o && !(y in o)) yanlis.push(`${f.kod}: ${eski} anahtarı yeniye taşınmadı`)
    if (hepsiBitti && eski in o) yanlis.push(`${f.kod}: eski anahtar ${eski} kaldı`)
  }
  if (yanlis.length) { console.error(`⛔ YAZILDI ama beklenen hâlde değil:\n  ${yanlis.join('\n  ')}\n  geri al: --rollback ${yedek}`); return 1 }
  log(`YAZILDI ve doğrulandı: ${son.length} model (yeni yayında, eski taslak, kademe ve görsel kopyalandı, çizim anahtarları taşındı).\nGERİ ALMA: node scripts/db/product-data/ktl241-yaz.mjs --cikti ${a.cikti} --rollback ${yedek} --beklenen-ozet ${ozet}${a.hedef === 'golge' ? ` --hedef golge --konteyner ${a.konteyner} --db ${a.db}` : ''}`)
  return 0
}

/* ───────────────────────── geri alma ───────────────────────── */
async function geriAl(a, manifest, ak, harita, ozet, log) {
  const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
  if (y.kiraci !== (a.kiraci ?? manifest.kiraci)) throw new Error('yedek dosyası bu kiracı için değil')
  if (y.manifestSha256 !== ozet) throw new Error('yedek bu manifestin koşusundan değil')
  const t = await durumOku(ak, manifest)
  const atlanan = []
  /* model: yalnız (yeni yayında, eski taslak) çiftleri geri çevrilir; tek işlem */
  const cevrilecek = t.filter((d) => d.eski && d.yeni && d.yeni.durum === 'yayinda' && d.eski.durum === 'taslak')
  for (const d of t) if (!cevrilecek.includes(d)) atlanan.push({ sku: d.x.eski_sku, neden: `geçiş yapılmamış ya da değişmiş (${d.asama})` })
  if (cevrilecek.length) {
    await parcala(ak, 'katalog_model', cevrilecek.flatMap((d) => [{ sku: d.x.eski_sku, durum: 'yayinda' }, { sku: d.x.yeni_sku, durum: 'taslak' }]), false, { ad: 'katalog_model (geri alma)' })
    const kT = [], gT = []
    for (const d of cevrilecek) {
      for (const k of d.yeniKademe) if (k.durum !== 'taslak') kT.push({ model_id: d.yeni.id, kademe_no: k.kademe_no, durum: 'taslak' })
      for (const g of d.yeniGorsel) if (g.durum !== 'taslak') gT.push({ model_id: d.yeni.id, yol: g.yol, durum: 'taslak' })
    }
    if (kT.length) await parcala(ak, 'katalog_model_kademe', kT, false, { ad: 'kademe (geri alma)' })
    if (gT.length) await parcala(ak, 'katalog_model_gorsel', gT, false, { ad: 'görsel (geri alma)' })
  }
  /* çizim: yedekteki ilk hâle dönülür; yalnız mevcut değer bizim yazdığımız iki hâlden biriyse */
  const aile = await ak.aileOku(AILE_KODLARI)
  const geri = []
  for (const f of aile) {
    const ilk = y.aile?.[f.kod]
    if (!ilk) continue
    const birlesik = olcuBirlestir(ilk, harita) ?? ilk
    const temiz = olcuTemizle(birlesik, harita) ?? birlesik
    const simdi = JSON.stringify(f.olcu_cizimi)
    if (simdi === JSON.stringify(ilk)) continue
    if (simdi === JSON.stringify(birlesik) || simdi === JSON.stringify(temiz)) geri.push({ kod: f.kod, olcu_cizimi: ilk })
    else atlanan.push({ aile: f.kod, neden: 'olcu_cizimi sonradan değişmiş' })
  }
  if (geri.length) await parcala(ak, 'katalog_aile', geri, false, { ad: 'aile olcu_cizimi (geri alma)' })
  writeFileSync(join(a.cikti, `geri-alma-ktl241-${damga()}.json`), JSON.stringify({ atlanan }, null, 1))
  log(`GERİ ALMA TAMAM · model ${cevrilecek.length} (eski yayında, yeni taslak; yeni satırlar silinmez) · çizim ${geri.length} · atlanan ${atlanan.length}`)
  return 0
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  if (!a.cikti) throw Object.assign(new Error('Kullanım: --cikti <dizin> [--hedef golge --konteyner <c> --db <db>] [--apply | --rollback <yedek.json>] [--beklenen-ozet <sha256>]'), { kod: 2 })
  const manifest = JSON.parse(readFileSync(MANIFEST_YOLU, 'utf8'))
  const ihlal = manifestIhlalleri(manifest)
  if (ihlal.length) { console.error(`⛔ MANIFEST İHLALİ (${ihlal.length}) — HİÇ YAZILMADI:\n  ${ihlal.join('\n  ')}`); return 3 }
  console.log(`MANIFEST ${MANIFEST_YOLU} · temiz`)
  return calis(a, manifest)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
