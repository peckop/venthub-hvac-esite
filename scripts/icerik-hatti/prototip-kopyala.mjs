#!/usr/bin/env node
/**
 * KTL-321 adım 3 · Prototip (Venthub New) veri kopyasının KALICI tek yerine alınması: `venthub-pdf-ingestor/icerik-kaynak/prototip/`.
 * Neden: değer kaynağı geçici klasörlerde (C:/tmp/...) durmaz; fark üretici (`veri-farki-uret.mjs --prototip <bu klasör>`) hep aynı, özetli kopyadan okur.
 * Elle kopya YOKTUR: yenileme bu aracın tek komutudur (OPS şartı 25 Aralık). Üç şart: (1) ingestor deposunun PRIVATE olduğu ölçülmüştür
 * (gh repo view peckop/venthub-pdf-ingestor → PRIVATE, 25 Aralık), (2) kopyanın yanına KAYNAK.json yazılır (kaynak yolu, tarih, prototip sürümü, dosya özetleri),
 * (3) SHA256.json kilidi `--kilit` ile AYRI adımda (ayrı PR) güncellenir: görünür fark.
 *
 * Kopyalanan: yalnız .json; veri/icerik/** (seri tabloları, _dizin), veri/teknik-degerler-*, veri/kart-dili-modeller-*, icerik/** (aile, seri kaydı, ölçü).
 * KOPYALANMAYAN: `katalog-2026-10-04.json` ve diğer eski döküm dosyaları (teknik değer kaynağı değildir, pim-hatti §8); bu araç onları hiçbir koşulda almaz.
 *
 * KULLANIM: node scripts/icerik-hatti/prototip-kopyala.mjs --kaynak <vitrin/assets> --hedef <icerik-kaynak/prototip> --surum "<prototip sürümü>" [--yaz] [--kilit]
 *   --uzak-liste <json> [--uzak-onek project/assets/]  Design sürümünün dosya listesi (list_files çıktısı); yerel kopya dosya dosya kıyaslanır, tutmayan
 *            dosya "yerel birleşim" diye ayrı işaretlenir (sürümlü sayılmaz)
 *   --yaz    dosyaları kopyalar ve KAYNAK.json yazar (yoksa yalnız plan basılır, hiçbir şey yazılmaz)
 *   --kilit  hedefin üstündeki SHA256.json'a `prototip/<yol>` özetlerini işler (yalnız --yaz sonrası ayrı çağrıda; kopya ile birlikte gitmez)
 * ÇIKIŞ: 0 tamam · 1 kırmızı (eski dökümü kopyalama girişimi, kaynak bozuk) · 2 önkoşul.
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

const sha = (yol) => createHash('sha256').update(readFileSync(yol)).digest('hex')

/** Eski/yasak dökümler: adı bunlardan birine uyan dosya HİÇ kopyalanmaz. */
const YASAK_AD = /(^|\/)katalog-(grup-)?2026-1[01]-\d\d[a-z]?\.json$|(^|\/)katalog-dizini\.json$|(^|\/)ozellik-sozlugu-/

/** Göreli yol (assets köküne göre, eğik çizgili) kopyalanır mı? */
export function kopyalanirMi(rel) {
  if (!rel.endsWith('.json')) return false
  if (YASAK_AD.test(rel)) return false
  if (rel.startsWith('veri/icerik/')) return true
  if (/^veri\/(teknik-degerler|kart-dili-modeller)-[^/]+\.json$/.test(rel)) return true
  if (rel.startsWith('icerik/')) return true
  return false
}

/** KAYNAK.json'dan okunan yol aracın kendi kuralına uymalı ve hedefin İÇİNDE kalmalı (silme/özet okuma öncesi; aksi halde kırmızı, çıkış 1). */
export function kayitYoluDogrula(hedef, rel) {
  const p = resolve(hedef, rel)
  if (typeof rel !== 'string' || !kopyalanirMi(rel) || rel.split(/[\\/]/).includes('..') || !p.startsWith(resolve(hedef) + sep)) {
    console.error(`KIRMIZI: KAYNAK.json'da kural dışı yol: ${JSON.stringify(rel)}`)
    process.exit(1)
  }
}

function tara(kok, alt = '') {
  const cikis = []
  for (const e of readdirSync(join(kok, alt), { withFileTypes: true })) {
    const rel = alt ? `${alt}/${e.name}` : e.name
    if (e.isDirectory()) cikis.push(...tara(kok, rel))
    else cikis.push(rel)
  }
  return cikis
}

/** Plan: kaynaktan kopyalanacak dosyalar ve atlananlar (yasak ad). */
export function planla(kaynak) {
  const hepsi = [...tara(kaynak, 'veri'), ...tara(kaynak, 'icerik')]
  return {
    kopya: hepsi.filter(kopyalanirMi).sort(),
    yasakAtlanan: hepsi.filter((r) => r.endsWith('.json') && YASAK_AD.test(r)).sort(),
  }
}

/**
 * Sürüm kıyası: Design'ın o sürümdeki dosya listesi (claude-artifacts list_files çıktısı: `files[{path,size,sha256}]`) ile yerel kopya özet özet karşılaştırılır.
 * Tutan dosya sürümlüdür; tutmayan ya da listede olmayan "yerel birleşim"dir (sürümlü sayılmaz, ayrı işaretlenir).
 * @param {{path: string, size: number, sha256?: string}[]} uzakDosyalar
 * @param {string} onek listedeki yol öneki (ör. "project/assets/")
 */
export function surumKiyasi({ uzakDosyalar, onek, kopya, kaynakDizin }) {
  const uzak = new Map(uzakDosyalar.map((f) => [f.path, f]))
  const tutan = []; const tutmayan = []
  for (const rel of kopya) {
    const u = uzak.get(`${onek}${rel}`)
    if (!u) { tutmayan.push({ dosya: rel, sebep: 'sürümde yok' }); continue }
    const icerik = readFileSync(join(kaynakDizin, rel))
    if (u.sha256 ? u.sha256 === createHash('sha256').update(icerik).digest('hex') : u.size === icerik.length) tutan.push(rel)
    else tutmayan.push({ dosya: rel, sebep: 'özet tutmuyor', yerel_bayt: icerik.length, surum_bayt: u.size })
  }
  return { uzak_dosya_sayisi: uzakDosyalar.length, tutan: tutan.length, tutmayan }
}

export function kaynakKaydi({ kaynak, surum, kopya, kaynakDizin, kiyas = null, tarih = new Date().toISOString() }) {
  const dosyalar = {}
  let bayt = 0
  for (const rel of kopya) { dosyalar[rel] = sha(join(kaynakDizin, rel)); bayt += statSync(join(kaynakDizin, rel)).size }
  const yerelBirlesim = kiyas ? kiyas.tutmayan.map((x) => x.dosya) : kopya
  return { kaynak_yolu: kaynak, tarih, prototip_surumu: surum, surum_kiyasi: kiyas ? { tarih, ...kiyas, not: 'yerel kopya sürümle dosya dosya kıyaslandı; tutmayanlar sürümlü sayılmaz' } : { not: 'kıyas yapılmadı: hiçbir dosya sürümlü sayılmaz' }, kaynak_isareti: { surumlu: kiyas ? kiyas.tutan : 0, 'yerel birleşim (24 Aralık)': yerelBirlesim }, dosya_sayisi: kopya.length, toplam_bayt: bayt, kopyalanmayan: 'katalog-2026-10-04.json ve eski dökümler (pim-hatti-standard §8)', yenileme: 'node scripts/icerik-hatti/prototip-kopyala.mjs --kaynak <vitrin/assets> --hedef <bu klasör> --surum "<sürüm>" --yaz', dosyalar }
}

function main() {
  const argv = process.argv.slice(2)
  const arg = (ad) => { const i = argv.indexOf(ad); return i >= 0 ? argv[i + 1] : null }
  const KAYNAK = arg('--kaynak'); const HEDEF = arg('--hedef'); const SURUM = arg('--surum')
  const onkosul = (m) => { console.error(`ÖNKOŞUL: ${m}`); process.exit(2) }
  if (!KAYNAK || !HEDEF) onkosul('--kaynak <vitrin/assets> ve --hedef <icerik-kaynak/prototip> gerekli')
  if (!existsSync(join(KAYNAK, 'veri', 'icerik', '_dizin.json'))) onkosul(`kaynakta veri/icerik/_dizin.json yok: ${KAYNAK}`)
  const kaynakDizin = resolve(KAYNAK); const hedef = resolve(HEDEF)
  if (argv.includes('--kilit')) {
    const kaynakKayit = join(hedef, 'KAYNAK.json')
    if (!existsSync(kaynakKayit)) onkosul('--kilit için önce --yaz ile kopya ve KAYNAK.json gerekli')
    const kayit = JSON.parse(readFileSync(kaynakKayit, 'utf8'))
    for (const rel of Object.keys(kayit.dosyalar ?? {})) kayitYoluDogrula(hedef, rel)
    const kilitYolu = join(dirname(hedef), 'SHA256.json')
    const kilitHam = readFileSync(kilitYolu, 'utf8')
    const crlf = kilitHam.includes('\r\n') // mevcut satır sonu ve son satır korunur: yalnız eklenen satırlar fark olarak görünür
    const sonSatir = /\n$/.test(kilitHam)
    const kilit = JSON.parse(kilitHam)
    for (const k of Object.keys(kilit.dosyalar)) if (k.startsWith('prototip/')) delete kilit.dosyalar[k]
    for (const [rel, h] of Object.entries(kayit.dosyalar)) {
      if (sha(join(hedef, rel)) !== h) { console.error(`KIRMIZI: hedefteki dosya KAYNAK.json özetiyle tutmuyor: ${rel}`); process.exit(1) }
      kilit.dosyalar[`prototip/${rel}`] = h
    }
    kilit.dosyalar['prototip/KAYNAK.json'] = sha(kaynakKayit)
    const yeniMetin = JSON.stringify(kilit, null, 1) + (sonSatir ? '\n' : '')
    writeFileSync(kilitYolu, crlf ? yeniMetin.replace(/\n/g, '\r\n') : yeniMetin)
    console.log(`kilit güncellendi: ${Object.keys(kayit.dosyalar).length + 1} satır (prototip/...)`)
    return
  }
  if (!SURUM || !SURUM.trim()) onkosul('--surum "<prototip sürümü>" zorunlu (KAYNAK.json prototip sürümünü taşır; tahmin edilmez)')
  const { kopya, yasakAtlanan } = planla(kaynakDizin)
  if (kopya.some((r) => YASAK_AD.test(r))) { console.error('KIRMIZI: yasak döküm kopya listesine girdi'); process.exit(1) }
  if (!kopya.length) { console.error('KIRMIZI: kopyalanacak dosya yok'); process.exit(1) }
  let kiyas = null
  if (arg('--uzak-liste')) {
    const ham = readFileSync(arg('--uzak-liste'), 'utf8')
    const bas = ham.indexOf('{"authorship_notice"')
    const liste = JSON.parse(ham.slice(bas >= 0 ? bas : Math.max(0, ham.indexOf('{'))))
    if (!Array.isArray(liste.files)) onkosul('--uzak-liste list_files çıktısı değil (files dizisi yok)')
    kiyas = surumKiyasi({ uzakDosyalar: liste.files, onek: arg('--uzak-onek') ?? 'project/assets/', kopya, kaynakDizin })
  }
  const kayit = kaynakKaydi({ kaynak: kaynakDizin, surum: SURUM.trim(), kopya, kaynakDizin, kiyas })
  console.log(JSON.stringify({ kaynak: kaynakDizin, hedef, dosya: kayit.dosya_sayisi, bayt: kayit.toplam_bayt, yasakAtlanan }))
  if (!argv.includes('--yaz')) { console.log('PLAN (hiçbir şey yazılmadı; --yaz ile kopyalanır)'); return }
  // Eski kayıttaki dosyalardan bu sefer kaynakta olmayanlar silinir (yalnız KAYNAK.json'da yazılı olanlar; başka dosyaya dokunulmaz).
  const eskiYol = join(hedef, 'KAYNAK.json')
  if (existsSync(eskiYol)) {
    const eskiler = Object.keys(JSON.parse(readFileSync(eskiYol, 'utf8')).dosyalar ?? {})
    for (const rel of eskiler) kayitYoluDogrula(hedef, rel) // silmeden ÖNCE hepsi doğrulanır
    for (const rel of eskiler) if (!kopya.includes(rel) && existsSync(join(hedef, rel))) rmSync(join(hedef, rel))
  }
  for (const rel of kopya) {
    mkdirSync(dirname(join(hedef, rel)), { recursive: true })
    writeFileSync(join(hedef, rel), readFileSync(join(kaynakDizin, rel)))
  }
  writeFileSync(eskiYol, JSON.stringify(kayit, null, 1) + '\n')
  console.log(`kopyalandı: ${kopya.length} dosya + KAYNAK.json`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main()
