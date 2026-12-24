#!/usr/bin/env node
/**
 * KTL-305 (OPS-908) manifest üreticisi (SALT OKUMA: canlıdan yalnız katalog_model.sku,durum,teknik GET). Yazmaz.
 * Girdi: prototip `assets/veri/icerik` klasörü, KTL-301 ölçüm dosyası (güç hücreleri). Çıktı: manifest json + liste json.
 * Kullanım: node --env-file=<.env> ktl305-guc-akim-besleme-manifest-uret.mjs --prototip <icerik dizini> --guc-kaynak <k301-sonuc.json> --manifest <çıktı.json> --liste <çıktı.json>
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { akimKatalogta, ONAYLI_KIRACI } from './ktl305-guc-akim-besleme-kurallar.mjs'

const arg = (ad) => { const i = process.argv.indexOf(`--${ad}`); return i > 0 ? process.argv[i + 1] : undefined }
const P = arg('prototip')
const GUC = arg('guc-kaynak')
const J = (y) => JSON.parse(readFileSync(y, 'utf8'))
const dizin0 = J(`${P}/_dizin.json`)
const dizin = dizin0.sku ?? dizin0
const seri = new Map()
const veri = (sku) => {
  const [f, kod] = dizin[sku]
  if (!seri.has(f)) seri.set(f, J(`${P}/${f}.json`))
  return { j: seri.get(f), kod, f }
}
const ekstra = (sku, re) => { const { j, kod } = veri(sku); return ((j.ekstra ?? {})[kod] ?? []).filter((r) => re.test(r[0].tr)).map((r) => r[1]).join(';') }

const AKIM = ['SEA-61103110', 'VRT-40203', 'VRT-40303', 'VRT-40403', 'VRT-40503', 'VRT-41153', 'VRT-40356', 'VRT-40456', 'VRT-40556', 'VRT-40756', 'VRT-40956', 'VRT-41154', 'VRT-41206', 'VRT-41457', 'VRT-41506']
/** Prototip değeri kataloğun başka model satırına ait: VRT-41154 kodu katalogda iki satırda basılı (E 454 T ve E 504 T); canlı model 504 T satırı (4800 m³/h), prototip 454 T satırı (3900 m³/h). */
const AKIM_HARIC = { 'VRT-41154': 'kodu katalogda iki satırda basılı (E 454 T ve E 504 T); canlı model 504 T satırı (4800 m³/h, akım 0,74-0,43 · 0,74-0,43), prototip 454 T satırı (0,69-0,40 · 0,72-0,42); prototip değeri bu modelin kademelerinde değil' }
const JETA = ['VRT-45612', 'VRT-45613', 'VRT-45616', 'VRT-45617', 'VRT-45633', 'VRT-45634', 'VRT-45637', 'VRT-45638', 'VRT-45642', 'VRT-45644', 'VRT-45650', 'VRT-45652']
const VORTICEL = ['VRT-40356', 'VRT-40456', 'VRT-40556', 'VRT-40756', 'VRT-40956', 'VRT-41154', 'VRT-41206', 'VRT-41457', 'VRT-41506', 'VRT-42354', 'VRT-42364']

const liste = { dolu: [], yayinda_degil: [], canlida_yok: [], alinmayan: [] }
const t = []
// 1) güç (rated_power_w): KTL-301 ölçümündeki 'guc' hücreleri (ENKEC ve Nicotra); NIC-11909 kapsam dışı
for (const x of J(GUC).filter((x) => x.id === 'guc' && x.sku !== 'NIC-11909')) {
  t.push({ sku: x.sku, alan: 'rated_power_w', deger: Number(x.proto_deger), kaynak: `prototip ${veri(x.sku).f}.json D[${veri(x.sku).kod}].W[0] (W); Güç satırı prototipte "Motor gücü"nden ayrı çizilir`, alinti: `W=${JSON.stringify(veri(x.sku).j.D[veri(x.sku).kod].W)}` })
}
// 2) akım
for (const sku of AKIM) {
  if (AKIM_HARIC[sku]) { liste.alinmayan.push({ sku, alan: 'absorbed_current_a', neden: AKIM_HARIC[sku] }); continue }
  const metin = ekstra(sku, /ak[ıi]m/i)
  const g = k301Akim(sku)
  if (!akimKatalogta(g, metin)) { liste.alinmayan.push({ sku, alan: 'absorbed_current_a', neden: `prototip değeri ${g} katalog metninde yok (${metin})` }); continue }
  t.push({ sku, alan: 'absorbed_current_a', deger: g, kaynak: `prototip ${veri(sku).f}.json ekstra "Akım" satırında gösterilen ilk sayı; katalog metni: ${metin}`, alinti: metin, katalog_metni: metin })
}
function k301Akim(sku) {
  const x = J(GUC).find((y) => y.sku === sku && y.id === 'akim')
  return Number(x.proto_deger)
}
// 3) besleme
for (const sku of JETA) {
  const m = ekstra(sku, /besleme/i)
  t.push({ sku, alan: 'voltage_v', deger: 230, kaynak: 'prototip "Besleme (katalog)" satırı: 230 V (tek hızlı); katalog Industrial Ventilation s.46 V~50HZ 230', alinti: m })
  t.push({ sku, alan: 'frequency_hz', deger: 50, kaynak: 'katalog Industrial Ventilation s.46 başlık "V~50HZ" (prototip metninde frekans yok)', alinti: 'V~50HZ' })
}
for (const sku of VORTICEL) {
  const m = ekstra(sku, /besleme/i)
  if (!/50 Hz/.test(m)) { liste.alinmayan.push({ sku, alan: 'frequency_hz', neden: `prototip besleme metninde 50 Hz yok (${m})` }); continue }
  t.push({ sku, alan: 'frequency_hz', deger: 50, kaynak: 'prototip "Besleme (katalog)" satırı: 50 Hz', alinti: m })
}

// canlı: yalnız boş hücre, yalnız yayındaki model
const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
const H = { apikey: key, Authorization: `Bearer ${key}` }
const skular = [...new Set(t.map((x) => x.sku))]
const canli = new Map()
for (let i = 0; i < skular.length; i += 40) {
  const r = await fetch(`${url}/rest/v1/katalog_model?select=sku,durum,teknik&tenant_id=eq.${ONAYLI_KIRACI}&sku=in.(${skular.slice(i, i + 40).join(',')})`, { headers: H, signal: AbortSignal.timeout(30000) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  for (const m of await r.json()) canli.set(m.sku, m)
}
const bos = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')
const yazilacak = []
for (const x of t) {
  const m = canli.get(x.sku)
  if (!m) { liste.canlida_yok.push(`${x.sku}.${x.alan}`); continue }
  if (m.durum !== 'yayinda') { liste.yayinda_degil.push(`${x.sku}.${x.alan}`); continue }
  if (!bos(m.teknik?.[x.alan])) { liste.dolu.push({ sku: x.sku, alan: x.alan, canli: m.teknik[x.alan], paket: x.deger }); continue }
  yazilacak.push(x)
}
const sayim = {}
for (const x of yazilacak) sayim[x.alan] = (sayim[x.alan] ?? 0) + 1
const manifest = { kiraci: ONAYLI_KIRACI, uretim: new Date().toISOString(), sayim, model: new Set(yazilacak.map((x) => x.sku)).size, model_teknik: yazilacak }
writeFileSync(arg('manifest'), JSON.stringify(manifest, null, 1))
writeFileSync(arg('liste'), JSON.stringify(liste, null, 1))
console.log(JSON.stringify({ sayim, model: manifest.model, dolu: liste.dolu.length, yayinda_degil: liste.yayinda_degil.length, canlida_yok: liste.canlida_yok.length, alinmayan: liste.alinmayan.map((a) => `${a.sku}.${a.alan}`) }, null, 1))
