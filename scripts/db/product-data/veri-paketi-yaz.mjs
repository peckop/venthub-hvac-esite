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
 * OPS-ONAY-NO: paket
 * (KTL-306 B7: `_ops-onay.mjs` giriş betiğinin ilk 4 KB'ında TAM BİR bu satırı arar; değeri sabit işaret `paket` olmalıdır, bu dosya her paketle değişmez. İşaret iş numarasını
 * paketten okumayı söyler: numara `paketler/<ad>.json` içindeki `onay_no` alanıdır ve yalnız, diskteki paket ile `origin/master`'daki paket ve master'daki
 * `onayli-ozetler.json` kaydı birbirine eşitse geçerlidir (`paketOnayNo`). İşaret yalnız bu dosya için geçerlidir; başka betik taşırsa kapı o betiği durdurur.)
 * ONAY: paketin `onay_no` alanı OPS iş numarasıdır; yazım ve geri alma bayrakları yalnız OPS penceresinde, Recep "yaz" dedikten sonra,
 * `--beklenen-ozet <sha256>` (diskteki paket dosyasının özeti) ve `_ops-onay.mjs` kapısıyla koşulur (bu pencere koşmaz). Yazılı onay yolunda
 * ayrıca `paketler/onayli-ozetler.json` içinde `onay_no` için kayıtlı özet diskteki dosyayla eşleşmelidir (onaydan sonra veri değişirse yeni onay ister).
 * `--paket` yalnız bir kez verilir (`_paket-arguman.mjs`: kapı ve yazıcı aynı çözümleyiciyi kullanır).
 * KTL-334: düz kolonlar ve boşaltma (`yeni: null`, yalnız dolu `beklenen_eski` ile). Geri alma canlıdan geri okur; atlanan satır ya da eski hâle dönmeyen hücre varsa çıkış 1.
 * KTL-334 D1d: model ad_en, adres (slug_tr, slug_en: yalnız TASLAK modelde; yayındaki adres dondurulmuştur), ekstra, kontrol, hız profili ve ısı eğrisi
 * (kaynaklarıyla), aile kapak görseli (medyada HEAD 200 değilse hiçbir şey yazılmaz). `durum` yazılmaz.
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/veri-paketi-yaz.mjs --paket <ad> --cikti <dizin> [yazım bayrağı | geri alma bayrağı <yedek.json>] [--beklenen-ozet <sha256>]
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { kaynakDosyaKapisi } from './_kaynak-ozeti.mjs'
import { betikIsaretiPaket, onayDurumu, paketOnayNo } from './_ops-onay.mjs'
import { argumanlar } from './_paket-arguman.mjs'
import { SSS_TABLO, sssGeriAlKarari, sssGeriAlSatirlari, sssKarari, sssKumeEsit, sssNorm, sssParcala, sssRpcDenetle, sssRpcSatirlari, sssYedekIhlalleri, sssYeniMetinleri } from './veri-paketi-sss.mjs'
import { yasakMi } from './yayin-paketi-kurallar.mjs'
import { ADRES_KOLONLARI, DUZ_ALANLARI, PAKET_AD, TABLOLAR, YENI_SATIR_TABLO, bilesikAyir, degerEsit, eskiSapmalari, hucreAyir, hucreGeriAl, hucreKarari, jsonbEsit, kademeKapilari, kolonEsit, modelDegeriKapisi, paketIhlalleri, rpcDenetle, yeniSatirGeriAl, yeniSatirKarari, yeniSatirRpc } from './veri-paketi-kurallar.mjs'

const sapmaMetni = (sapma) => sapma.map((x) => `${x.anahtar}.${x.hucre} (RPC eski=${JSON.stringify(x.eski)}, beklenen=${JSON.stringify(x.beklenen)})`).join(', ')

const BURASI = dirname(fileURLToPath(import.meta.url))
const PAKET_DIZINI = join(BURASI, 'paketler')
const OZETLER_YOLU = join(PAKET_DIZINI, 'onayli-ozetler.json')
const sha = (x) => createHash('sha256').update(x).digest('hex')
const damga = () => new Date().toISOString().replace(/[:.]/g, '-')

const BETIK = fileURLToPath(import.meta.url)

/**
 * Başlıkta TAM BİR `OPS-ONAY-NO:` satırı olmalı ve değeri sabit işaret `paket` olmalı (KTL-306 B7): başlık artık numara taşımaz, numara paketten okunur
 * (`paketOnayNo`). Sayı ya da ikinci bir satır varsa hata: kapıya numara veren başka bir kanal açılamaz.
 */
export function baslikNoKapisi(betik = BETIK) {
  if (!betikIsaretiPaket(betik)) throw new Error('BAŞLIK İŞARETİ YOK: veri-paketi-yaz.mjs başlığında tam bir "OPS-ONAY-NO: paket" satırı bulunamadı (sayı biçimi bu yazıcıda kabul edilmez)')
}

/** KTL-313: SSS kümelerindeki YENİ metinlerde sağlık beyanı sözcüğü taraması (`yayin-paketi-kurallar.mjs`); onay kapısının zincirine girmesin diye kurallar dosyasında değil burada. */
export const sssIcerikIhlalleri = (paket) => sssYeniMetinleri(paket).filter((x) => typeof x.metin === 'string' && yasakMi(x.metin)).map((x) => `${x.yer}: sağlık beyanı sözcüğü var`)

/** KTL-334: düz metin kolonlarına (ve metin dizisine) yazılan YENİ metinler SSS ile aynı sağlık beyanı taramasından geçer (grup kodu ve görsel adresi görünen metin değildir). */
export const metinIcerikIhlalleri = (paket) => (paket?.satirlar ?? [])
  .filter((s) => {
    const k = DUZ_ALANLARI[`${s?.tablo}.${s?.hucre}`]
    return !!k && !k.taramasiz && (k.tur === 'metin' || k.tur === 'metin-dizisi') && [s.yeni].flat().some(yasakMi)
  })
  .map((s) => `${s.tablo}/${s.anahtar}.${s.hucre}: sağlık beyanı sözcüğü var`)

export const paketYolu = (ad) => {
  if (!PAKET_AD.test(ad ?? '')) throw Object.assign(new Error(`--paket adı geçersiz: ${ad}`), { kod: 2 })
  return join(PAKET_DIZINI, `${ad}.json`)
}
export const paketOzeti = (yol) => sha(readFileSync(yol, 'utf8').replace(/\r\n/g, '\n'))

/** KTL-334 D1d: kapak görseli medyada var mı (`yayin-paketi-yaz.mjs` kuralı: yönlendirme izlenmez; 200 dışı ve ağ hatası "yok"). */
async function medyadaVar(adres) {
  try {
    return (await fetch(adres, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(10000) })).status === 200
  } catch { return false }
}

/** Komut satırı çözümlemesi `_paket-arguman.mjs`'te TEK yerdedir (kapı da aynısını kullanır); `--paket` yinelenirse hata. */
export { argumanlar }

/** Yazım onayı yazımın yapıldığı işlevde aranır; kuru koşu onay istemez. */
export function yazimOnayi(a, paket, yol, env = process.env, ozetlerYolu = OZETLER_YOLU) {
  if (!a.apply && !a.rollback) return
  baslikNoKapisi()
  if (!a['beklenen-ozet']) throw new Error('YAZIM ONAYI YOK (--beklenen-ozet <sha256> zorunlu: OPS kartta onaylanan paket özetini verir)')
  const disk = paketOzeti(yol)
  if (a['beklenen-ozet'] !== disk) throw new Error('YAZIM ONAYI YOK (verilen --beklenen-ozet diskteki paket dosyasının özetiyle eşleşmiyor: onaylanan paket değil)')
  // KTL-306 B7: numara paketten gelir ve ancak diskteki paket = master'daki paket = master'daki onaylı özet çifti tutuyorsa geçerlidir (`paketOnayNo`).
  // Eski "başlık = onay_no" eşitliğinin yerini bu doğrulama alır ve İKİ YOLDA DA ŞARTTIR (YOL 1 dahil): tutmuyorsa (git/ağ yok, paket master'a birleşmemiş,
  // özet kaydı yok, numara biçimsiz) hiçbir yazım yapılmaz. Böylece birleşmemiş ya da kayıtsız hiçbir paket yeşile dönmez; birleşmiş her KAYITLI paket YOL 1'de açıktır (eskiden yalnız başlıktaki numara). Emekli paketin özet kaydı silinerek kapatılır.
  const onayNo = paketOnayNo(a.paket)
  if (onayNo === null || onayNo !== String(paket.onay_no)) throw new Error("YAZIM ONAYI YOK (paketin onay_no değeri master'daki onaylı paket ve özet kaydıyla doğrulanamadı: paket birleşmiş ve paketler/onayli-ozetler.json'da kayıtlı olmalı, git ve ağ erişilebilir olmalı)")
  const d = onayDurumu([a.rollback ? '--rollback' : '--apply'], env, undefined, { isNo: onayNo })
  if (!d.izin) throw new Error(`YAZIM ONAYI YOK (${d.sebep}): canlı yazım yalnız OPS penceresinde, Recep "yaz" dedikten sonra koşulur`)
  if (a.rollback) {
    // yedek yalnız seçim yapar; geri alınacak değerler PAKETTEN gelir
    const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
    const ihlal = (y.hucreler ?? []).filter((x) => !paket.satirlar?.some((s) => s.tablo === x.tablo && s.anahtar === x.anahtar && s.hucre === x.hucre)).map((x) => `${x.tablo}/${x.anahtar}.${x.hucre}`)
    if (ihlal.length) throw new Error(`YAZIM ONAYI YOK (yedek paketle uyuşmuyor: ${ihlal.join(', ')})`)
    // KTL-310: yedekteki eklenen satırlar paketin yeni_satirlar listesinde olmalı (yedek yalnız seçim yapar)
    const eklenenIhlal = (y.eklenen ?? []).filter((x) => !paket.yeni_satirlar?.some((s) => s.anahtar === x.anahtar)).map((x) => x.anahtar)
    if (eklenenIhlal.length) throw new Error(`YAZIM ONAYI YOK (yedekteki eklenen satırlar paketle uyuşmuyor: ${eklenenIhlal.join(', ')})`)
    // KTL-313: yedekteki SSS kümeleri paketin sss_kumeler listesiyle aynı olmalı (yedek yalnız seçim yapar)
    const sssIhlal = sssYedekIhlalleri(y, paket)
    if (sssIhlal.length) throw new Error(`YAZIM ONAYI YOK (yedekteki SSS kümeleri paketle uyuşmuyor: ${sssIhlal.join('; ')})`)
  }
  if (d.yol === 'anahtar') return
  let kayitli
  try { kayitli = JSON.parse(readFileSync(ozetlerYolu, 'utf8'))[String(paket.onay_no)] } catch { kayitli = undefined }
  if (!kayitli || kayitli !== disk) throw new Error(`YAZIM ONAYI YOK (paket onaylı özette değil: paketler/onayli-ozetler.json içinde ${paket.onay_no} için kayıtlı özet diskteki dosyayla eşleşmiyor; yeni içerik yeni onay ister)`)
  const ihlal = paketIhlalleri(paket)
  if (ihlal.length) throw new Error(`YAZIM ONAYI YOK (paket ihlali: ${ihlal.join('; ')})`)
  if (a.rollback && JSON.parse(readFileSync(a.rollback, 'utf8')).paketSha256 !== kayitli) throw new Error('YAZIM ONAYI YOK (yedek bu paketin yazımından değil)')
}

export async function calis(a, paket, yol) {
  yazimOnayi(a, paket, yol)
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) throw new Error('SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const kiraci = paket.kiraci
  const baslik = { apikey: anahtar, Authorization: `Bearer ${anahtar}`, 'Content-Type': 'application/json' }
  const istek = async (y, secenek = {}) => {
    const r = await fetch(`${url}/rest/v1/${y}`, { ...secenek, headers: baslik, signal: AbortSignal.timeout(30000) })
    const g = await r.json().catch(() => null)
    // URN-409: panelde açılan seri (kaynak=panel) paketle ezilemez; kod aynıysa parti bu hatayla düşer, HİÇBİR satır yazılmaz
    const ipucu = /panel kaynaklı seriyi paket yazamaz/.test(g?.message ?? '')
      ? ' · İPUCU: bu seri panelde açılmış (kaynak=panel) ve paket sahibi değil; paketten o seri satırını çıkar ya da seriyi panelden yönet. Kod ya da slug_tr çakışması panel serisiyle olabilir.'
      : ''
    if (!r.ok) throw new Error(`${y.split('?')[0]}: HTTP ${r.status} ${g?.message ?? ''}${ipucu}`)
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
  const yeniSatirlar = paket.yeni_satirlar ?? []
  const tablolar = [...new Set([...paket.satirlar.map((s) => s.tablo), ...(yeniSatirlar.length ? [YENI_SATIR_TABLO] : [])])]
  /** tablo → anahtar → canlı satır (anahtar, durum, paketteki kolonlar) */
  /** sku → { id, durum } (bileşik anahtarlı tablolar için; model_id canlıda sku'dan çözülür) ve tersi */
  const modeller = new Map()
  const skuOfId = new Map()
  const oku = async (tablo, anahtarlar) => {
    const t = TABLOLAR[tablo]
    const kolonlar = [...new Set([...paket.satirlar.filter((s) => s.tablo === tablo).map((s) => hucreAyir(s.hucre).kolon), ...(tablo === YENI_SATIR_TABLO ? yeniSatirlar.flatMap((s) => Object.keys(s.kolonlar)) : [])])]
    const out = new Map()
    if (t.bilesik) {
      // KTL-306 D1b: anahtar `<sku>#<kademe_no>`; ebeveyn modelin sku→id/durum çözümü, sonra o modellerin kademe satırları. Kademe satırı yoksa EKLENMEZ (anahtar haritada olmaz → 'canlida-yok').
      const cozulen = anahtarlar.map((x) => bilesikAyir(x)).filter(Boolean)
      const skular = [...new Set(cozulen.map((c) => c.sku))]
      for (let i = 0; i < skular.length; i += 40) {
        for (const m of await istek(`katalog_model?select=id,sku,durum,ses:teknik->>noise_lpa_3m_db&tenant_id=eq.${k}&sku=in.(${skular.slice(i, i + 40).map(encodeURIComponent).join(',')})`)) {
          modeller.set(m.sku, { id: m.id, durum: m.durum, ses: m.ses ?? null })
          skuOfId.set(m.id, m.sku)
        }
      }
      const idler = skular.map((s) => modeller.get(s)?.id).filter(Boolean)
      for (let i = 0; i < idler.length; i += 40) {
        // KTL-306 D1c-a: kademe kapıları (ses-yok, monotonluk) için pakette olmayan kolonlar da okunur
        const okunacak = [...new Set([...kolonlar, 'etiket_tr', 'guc_w', 'debi_m3h', 'ses_lp_dba', 'ses_lp', 'durum'])]
        for (const r of await istek(`${tablo}?select=model_id,kademe_no,${okunacak.join(',')}&tenant_id=eq.${k}&model_id=in.(${idler.slice(i, i + 40).join(',')})&order=model_id,kademe_no`)) {
          const sku = skuOfId.get(r.model_id)
          out.set(`${sku}#${r.kademe_no}`, { ...r, satir_durum: r.durum, durum: modeller.get(sku)?.durum })
        }
      }
      return out
    }
    for (let i = 0; i < anahtarlar.length; i += 40) {
      for (const m of await istek(`${tablo}?select=${t.anahtar},durum,${kolonlar.join(',')}&tenant_id=eq.${k}&${t.anahtar}=in.(${anahtarlar.slice(i, i + 40).map(encodeURIComponent).join(',')})`)) out.set(m[t.anahtar], m)
    }
    return out
  }
  const anahtarlariOf = (tablo) => [...new Set([...paket.satirlar.filter((s) => s.tablo === tablo).map((s) => s.anahtar), ...(tablo === YENI_SATIR_TABLO ? yeniSatirlar.map((s) => s.anahtar) : [])])]
  mkdirSync(a.cikti, { recursive: true })
  const ad = paket.paket
  const ozet0 = paketOzeti(yol)

  /* KTL-313: kategori SSS kümeleri (kategori başına SİL-YAZ). Kategori kodu → { id, satirlar } (kategori canlıda yoksa null); kategori ASLA RPC dilimleri arasında bölünmez. */
  const sssKumeler = paket.sss_kumeler ?? []
  const sssSecili = 'kategori_id,sira,soru_tr,soru_en,cevap_tr,cevap_en,durum,kaynak'
  const sssOku = async (kodlar) => {
    const out = new Map()
    if (!kodlar.length) return out
    const kategoriler = new Map((await istek(`katalog_kategori?select=id,kod&tenant_id=eq.${k}&kod=in.(${kodlar.map(encodeURIComponent).join(',')})`)).map((x) => [x.kod, x.id]))
    for (const kod of kodlar) {
      const id = kategoriler.get(kod)
      if (!id) { out.set(kod, null); continue }
      out.set(kod, { id, satirlar: (await istek(`${SSS_TABLO}?select=${sssSecili}&tenant_id=eq.${k}&kategori_id=eq.${id}&order=sira`)).map(sssNorm) })
    }
    return out
  }
  const yukleSss = async (satirlar, kuru) => {
    const parcalar = []
    for (const dilim of sssParcala(satirlar)) {
      parcalar.push(await istek('rpc/katalog_yukle', { method: 'POST', body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: SSS_TABLO, p_satirlar: dilim, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }) }))
    }
    const ozet = {}
    for (const r of parcalar) for (const [kl, v] of Object.entries(r.ozet ?? {})) ozet[kl] = typeof v === 'number' ? (ozet[kl] ?? 0) + v : (ozet[kl] ?? v)
    return { ok: parcalar.every((r) => r.ok), ozet, satirlar: parcalar.flatMap((r) => r.satirlar ?? []), silinecek_kategoriler: parcalar.flatMap((r) => r.silinecek_kategoriler ?? []) }
  }
  /** Rapor beklentisi: yazılacak kümeler için toplam (yeni satır), silinecek (canlıdaki satır), kategori → canlı satır sayısı */
  const sssBeklentisi = (liste, satirSecici) => ({
    toplam: liste.reduce((t, x) => t + satirSecici(x).length, 0),
    sil: liste.reduce((t, x) => t + x.canli.length, 0),
    silinecek: new Map(liste.filter((x) => x.canli.length).map((x) => [x.id, x.canli.length])),
  })

  /** (tablo, anahtar) için kolon değerlerini biriktirip RPC satırlarına çevirir. */
  const rpcSatirlari = (tablo, birikim) => [...birikim.entries()].map(([anahtarDegeri, kol]) => {
    if (!TABLOLAR[tablo].bilesik) return { [TABLOLAR[tablo].anahtar]: anahtarDegeri, ...kol }
    const b = bilesikAyir(anahtarDegeri)
    const id = b ? modeller.get(b.sku)?.id : undefined
    if (!id) throw new Error(`${tablo}/${anahtarDegeri}: model kimliği çözülemedi (kısmi satır gönderilmez)`)
    return { model_id: id, kademe_no: b.kademe_no, ...kol }
  })
  /** RPC satırından paket anahtarı: tekli tabloda anahtar kolonu, bileşikte `<sku>#<kademe_no>` */
  const rpcAnahtari = (tablo, x) => (TABLOLAR[tablo].bilesik ? `${skuOfId.get(x.model_id)}#${x.kademe_no}` : x[TABLOLAR[tablo].anahtar])
  /** KTL-309: RPC raporundaki eski değerler ↔ plan anındaki bütün kolon + yazılacak hücrelerin beklenen eskisi */
  const eskiDenetimi = (tablo, rapor, satirlar) => eskiSapmalari(rapor, satirlar, yazilacakHucreler.get(tablo) ?? [], (x) => rpcAnahtari(tablo, x), anlik.get(tablo) ?? null)

  /* GERİ ALMA: yalnız yazılan değer yerindeyse eski hâle döner; sonradan değişene dokunmaz. */
  if (a.rollback) {
    const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
    if (y.kiraci !== kiraci || y.paket !== ad) throw new Error('yedek dosyası bu paket ya da kiracı için değil')
    const atlanan = []
    // KTL-334: yazımdan sonra canlıdan geri okunup eski hâle dönmediği görülenler
    const dogrulanamayan = []
    let toplam = 0
    for (const tablo of tablolar) {
      const secili = (y.hucreler ?? []).filter((x) => x.tablo === tablo)
      const simdi = await oku(tablo, [...new Set(secili.map((x) => x.anahtar))])
      const birikim = new Map()
      for (const x of secili) {
        const s = paket.satirlar.find((r) => r.tablo === tablo && r.anahtar === x.anahtar && r.hucre === x.hucre)
        const { kolon } = hucreAyir(x.hucre)
        // KTL-334: satır canlıda yoksa boşaltılmış hücre "boş" görünür; önce satırın varlığı denetlenir
        if (!simdi.get(x.anahtar)) { atlanan.push({ tablo, anahtar: x.anahtar, hucre: x.hucre, neden: 'satır canlıda yok' }); continue }
        if (ADRES_KOLONLARI.includes(`${tablo}.${kolon}`) && simdi.get(x.anahtar).durum !== 'taslak') { atlanan.push({ tablo, anahtar: x.anahtar, hucre: x.hucre, neden: 'model taslak değil (adres dondurulmuş)' }); continue }
        const biriken = birikim.get(x.anahtar)
        const gecerli = biriken && Object.hasOwn(biriken, kolon) ? biriken[kolon] : simdi.get(x.anahtar)[kolon]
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
        // KTL-334: RPC raporu yetmez; canlı geri okunur ve yazılan bütün kolonlar eski hâlinde olmalı
        const sonra = await oku(tablo, [...birikim.keys()])
        for (const [anahtarDegeri, kol] of birikim) {
          const c = sonra.get(anahtarDegeri)
          for (const [kolon, v] of Object.entries(kol)) if (!c || !kolonEsit(c[kolon], v)) dogrulanamayan.push(`${tablo}/${anahtarDegeri}.${kolon}`)
        }
      }
    }
    // KTL-310: eklenen satırlar silinmez (DB fiziksel silmeyi engeller); yazılan değerler yerindeyse `arsiv` olur, değişmiş satıra dokunulmaz
    const eklenenSecili = (y.eklenen ?? []).map((x) => yeniSatirlar.find((s) => s.anahtar === x.anahtar)).filter(Boolean)
    if (eklenenSecili.length) {
      const simdi = await oku(YENI_SATIR_TABLO, eklenenSecili.map((s) => s.anahtar))
      const arsivle = []
      for (const s of eklenenSecili) {
        const g = yeniSatirGeriAl(simdi.get(s.anahtar), s)
        if (g.durum === 'geri') arsivle.push({ model_id: modeller.get(bilesikAyir(s.anahtar).sku).id, kademe_no: bilesikAyir(s.anahtar).kademe_no, durum: 'arsiv' })
        else atlanan.push({ tablo: YENI_SATIR_TABLO, anahtar: s.anahtar, hucre: '(satir)', neden: g.durum === 'yok' ? 'satır canlıda yok' : g.durum === 'zaten-arsiv' ? 'satır zaten arşivde' : 'canlı satır yazılan değerlerden farklı' })
      }
      if (arsivle.length) {
        const sorun = rpcDenetle(await yukle(YENI_SATIR_TABLO, arsivle, true), arsivle.length, { izinli: ['durum'] })
        if (sorun.length) throw new Error(`GERİ ALMA KURU KOŞUSU REDDEDİLDİ (${YENI_SATIR_TABLO} satır arşivleme)\n  ${sorun.join('\n  ')}`)
        await yukle(YENI_SATIR_TABLO, arsivle, false)
        toplam += arsivle.length
        const sonra = await oku(YENI_SATIR_TABLO, eklenenSecili.map((s) => s.anahtar))
        for (const x of arsivle) {
          const anahtarDegeri = rpcAnahtari(YENI_SATIR_TABLO, x)
          if (sonra.get(anahtarDegeri)?.satir_durum !== 'arsiv') dogrulanamayan.push(`${YENI_SATIR_TABLO}/${anahtarDegeri}.(satir)`)
        }
      }
    }
    // KTL-313: SSS kümeleri: canlı küme yazılan yeni kümeyle birebir aynıysa eski küme PAKETTEN yazılır (eski boşsa yeni satırlar arsiv); değişmişse dokunulmaz
    const sssSeciliKodlar = (y.sss ?? []).map((x) => x.kod)
    if (sssSeciliKodlar.length) {
      const simdi = await sssOku(sssSeciliKodlar)
      const geri = []
      for (const kod of sssSeciliKodlar) {
        const kume = sssKumeler.find((x) => x.kod === kod)
        const c = simdi.get(kod)
        if (!c) { atlanan.push({ tablo: SSS_TABLO, anahtar: kod, hucre: '(kume)', neden: 'kategori canlıda yok' }); continue }
        if (sssGeriAlKarari(c.satirlar, kume).durum !== 'geri') { atlanan.push({ tablo: SSS_TABLO, anahtar: kod, hucre: '(kume)', neden: 'canlı küme yazılan kümeyle aynı değil (sonradan değişmiş)' }); continue }
        geri.push({ kume, id: c.id, canli: c.satirlar })
      }
      if (geri.length) {
        const satirlar = geri.flatMap((x) => sssGeriAlSatirlari(x.kume, x.id))
        const sorun = sssRpcDenetle(await yukleSss(satirlar, true), sssBeklentisi(geri, (x) => sssGeriAlSatirlari(x.kume, x.id)))
        if (sorun.length) throw new Error(`GERİ ALMA KURU KOŞUSU REDDEDİLDİ (${SSS_TABLO})\n  ${sorun.join('\n  ')}`)
        await yukleSss(satirlar, false)
        toplam += satirlar.length
        const sonra = await sssOku(geri.map((x) => x.kume.kod))
        for (const x of geri) {
          const c = sonra.get(x.kume.kod)
          if (!c || !sssKumeEsit(c.satirlar, sssGeriAlSatirlari(x.kume, x.id))) dogrulanamayan.push(`${SSS_TABLO}/${x.kume.kod}.(kume)`)
        }
      }
    }
    // KTL-334: dosya her durumda yazılır; atlanan satır ya da doğrulanamayan hücre varsa program hata ile biter
    writeFileSync(join(a.cikti, `geri-alma-${ad}-${damga()}.json`), JSON.stringify({ atlanan, dogrulanamayan }, null, 1))
    if (dogrulanamayan.length) console.error(`⛔ GERİ ALMA DOĞRULANAMADI: canlı eski hâlde değil: ${dogrulanamayan.join(', ')}`)
    if (atlanan.length) console.error(`⛔ GERİ ALMA KISMİ: ${atlanan.length} satır atlandı (yazılan satır ${toplam})`)
    if (atlanan.length || dogrulanamayan.length) return 1
    console.log(`GERİ ALMA TAMAM ve doğrulandı · satır ${toplam} · atlanan 0`)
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
  // KTL-309: eski değer denetimi için plan anındaki bütün kolon değerleri ve yalnız YAZILACAK hücreler (tablo → ...)
  const anlik = new Map() // tablo → Map(anahtar → { kolon: planDaOkunanHamDeğer })
  const yazilacakHucreler = new Map() // tablo → paket satırları (durum 'yazilacak')
  const eklenecekSatirlar = [] // KTL-310: RPC satırları (yeni kademe satırı)
  for (const tablo of tablolar) {
    const mevcut = await oku(tablo, anahtarlariOf(tablo))
    const birikim = new Map()
    const tabloAnlik = new Map()
    const tabloHucreleri = []
    anlik.set(tablo, tabloAnlik)
    yazilacakHucreler.set(tablo, tabloHucreleri)
    for (const s of paket.satirlar.filter((r) => r.tablo === tablo)) {
      const m = mevcut.get(s.anahtar)
      const kimlik = { tablo, anahtar: s.anahtar, hucre: s.hucre }
      if (!m) { rapor.push({ ...kimlik, durum: 'canlida-yok' }); continue }
      const { kolon } = hucreAyir(s.hucre)
      const adres = ADRES_KOLONLARI.includes(`${tablo}.${kolon}`)
      if (!adres && TABLOLAR[tablo].yayindaSart && m.durum !== 'yayinda') { rapor.push({ ...kimlik, durum: 'yayinda-degil' }); continue }
      const biriken = birikim.get(s.anahtar)
      const kr = hucreKarari(biriken && Object.hasOwn(biriken, kolon) ? biriken[kolon] : m[kolon], s)
      // KTL-334 D1d: adres yalnız taslak modele yazılır; medyada olmayan kapak görseli bağlanmaz
      let durum = kr.durum
      if (durum === 'yazilacak' && adres && m.durum !== 'taslak') durum = 'adres-donuk'
      else if (durum === 'yazilacak' && kolon === 'kapak_gorsel_yol' && s.yeni !== null && !(await medyadaVar(s.yeni))) durum = 'gorsel-yok'
      rapor.push({ ...kimlik, durum, onceki: kr.onceki ?? null })
      if (durum === 'yazilacak') {
        birikim.set(s.anahtar, { ...(birikim.get(s.anahtar) ?? {}), [kolon]: kr.yeniKolon })
        onceki.push({ ...kimlik, onceki: kr.onceki })
        tabloHucreleri.push(s)
        const gorulen = tabloAnlik.get(s.anahtar) ?? {}
        if (!Object.hasOwn(gorulen, kolon)) tabloAnlik.set(s.anahtar, { ...gorulen, [kolon]: m[kolon] ?? null })
      }
    }
    yazilacak.set(tablo, birikim)
    // KTL-306 D1c-a: kademe tablosunda canlı satırlara bağlı iki kapı (ses değeri olmadan mesafe yok; hız sırasında azalan güç/debi yok)
    if (TABLOLAR[tablo].bilesik) {
      for (const g of kademeKapilari(mevcut, birikim)) rapor.push({ tablo, anahtar: g.anahtar, hucre: '(kapı)', durum: g.durum, ayrinti: g.ayrinti })
    }
    // KTL-310: satır ekleme planı. Model canlıda yoksa/yayında değilse, modelin canlıda herhangi bir kademe satırı varsa (aynı numara dahil) kırmızı; en yüksek kademe model değeriyle aynı olmalı.
    if (tablo === YENI_SATIR_TABLO && yeniSatirlar.length) {
      const modelBazli = new Map()
      for (const s of yeniSatirlar) {
        const b = bilesikAyir(s.anahtar)
        ;(modelBazli.get(b.sku) ?? modelBazli.set(b.sku, []).get(b.sku)).push({ no: b.kademe_no, kol: s.kolonlar, s })
      }
      for (const [sku, parcalar] of modelBazli) {
        const model = modeller.get(sku)
        const canliSatirlar = [...mevcut.entries()].filter(([an]) => bilesikAyir(an)?.sku === sku).map(([, r]) => r)
        const kararlar = parcalar.map((p) => ({ p, kr: yeniSatirKarari(model, canliSatirlar, p.no) }))
        const kapi = kararlar.every((x) => x.kr.durum === 'eklenecek') ? modelDegeriKapisi(parcalar, model?.ses) : { durum: 'tamam' }
        for (const { p, kr } of kararlar) {
          const durum = kr.durum === 'eklenecek' && kapi.durum !== 'tamam' ? kapi.durum : kr.durum
          rapor.push({ tablo, anahtar: p.s.anahtar, hucre: '(satir)', durum, ...(durum === kapi.durum && kapi.ayrinti ? { ayrinti: kapi.ayrinti } : {}) })
          if (durum === 'eklenecek') eklenecekSatirlar.push(yeniSatirRpc(model.id, p.no, p.s))
        }
      }
    }
  }
  // KTL-313: SSS kümeleri planı. Canlı küme beklenen eski kümeyle birebir aynı değilse (ya da kategori yoksa) hiçbir şey yazılmaz; yeni kümeyle aynıysa zaten-yeni.
  const sssYazilacak = [] // { kume, id, canli }
  if (sssKumeler.length) {
    const canliKumeler = await sssOku(sssKumeler.map((x) => x.kod))
    for (const kume of sssKumeler) {
      const c = canliKumeler.get(kume.kod)
      const kr = sssKarari(c?.satirlar ?? null, kume)
      rapor.push({ tablo: SSS_TABLO, anahtar: kume.kod, hucre: '(kume)', durum: kr.durum, ...(kr.ayrinti ? { ayrinti: kr.ayrinti } : {}) })
      if (kr.durum === 'yazilacak') sssYazilacak.push({ kume, id: c.id, canli: c.satirlar })
    }
  }
  const sha1 = sha(JSON.stringify(rapor))
  writeFileSync(join(a.cikti, `plan-${ad}.json`), JSON.stringify({ uretim: new Date().toISOString(), paketSha256: ozet0, planSha256: sha1, satirlar: rapor }, null, 1))
  const say = rapor.reduce((m, r) => ({ ...m, [r.durum]: (m[r.durum] ?? 0) + 1 }), {})
  console.log(`PLAN ${[...yazilacak.entries()].map(([t, b]) => `${t} ${b.size} satır`).join(' · ')} / ${paket.satirlar.length} hücre`)
  console.log(`SAYIM ${JSON.stringify(say)}\nPARMAK İZİ paket ${ozet0} · plan ${sha1}`)
  const durdur = rapor.filter((r) => ['canlida-yok', 'yayinda-degil', 'dolu-farkli', 'ses-yok', 'monoton-ihlali', 'satir-var', 'model-kademeli', 'model-degeri-yok', 'model-degeri-farkli', 'adres-donuk', 'gorsel-yok', 'kategori-yok', 'sss-eski-farkli'].includes(r.durum))
  if (durdur.length) { console.error(`⛔ ÖN KOŞUL İHLALİ (${durdur.length}) — HİÇ YAZILMADI: ${durdur.map((r) => `${r.anahtar}.${r.hucre}(${r.durum}${r.ayrinti ? `: ${r.ayrinti}` : ''})`).join(', ')}`); return 3 }
  if (![...yazilacak.values()].some((b) => b.size) && !eklenecekSatirlar.length && !sssYazilacak.length) { console.log('Yazılacak satır yok (hepsi zaten yeni hâlde).'); return 0 }

  const hazir = []
  for (const [tablo, birikim] of yazilacak) {
    if (!birikim.size) continue
    const satirlar = rpcSatirlari(tablo, birikim)
    const kuru = await yukle(tablo, satirlar, true)
    console.log(`RPC kuru koşu ${tablo}: ${JSON.stringify(kuru.ozet)}`)
    const sorun = rpcDenetle(kuru, satirlar.length, { izinli: [...new Set([...birikim.values()].flatMap((o) => Object.keys(o)))] })
    if (sorun.length) { console.error(`⛔ KURU KOŞU REDDEDİLDİ (${tablo})\n  ${sorun.join('\n  ')}`); return 3 }
    // KTL-309: RPC'nin kuru koşuda O ANDA okuduğu eski değer paketin beklediğiyle aynı olmalı (plan okumasıyla kuru koşu arasında araya giren yazım yakalanır)
    const sapma = eskiDenetimi(tablo, kuru, satirlar)
    if (sapma.length) { console.error(`⛔ EKSİK ÖN KOŞUL: plan okumasından sonra hücre değişmiş (${tablo}) — HİÇ YAZILMADI\n  ${sapmaMetni(sapma)}`); return 3 }
    hazir.push({ tablo, satirlar, izinli: [...new Set([...birikim.values()].flatMap((o) => Object.keys(o)))] })
  }
  if (eklenecekSatirlar.length) {
    // KTL-310: eklenen satırlar ayrı denetlenir: RPC'nin bildirdiği ekleme sayısı = paketin bildirdiği tavan, güncelleme 0; eski değer denetimi uygulanmaz (eski satır yok)
    // eklenen satırın RPC raporunda anahtar kolonlar (model_id, kademe_no) da `fark` içinde görünür; yazılan kolonlar dışında bir şey değişmemeli
    const izinli = [...new Set(eklenecekSatirlar.flatMap((x) => Object.keys(x)))]
    const kuru = await yukle(YENI_SATIR_TABLO, eklenecekSatirlar, true)
    console.log(`RPC kuru koşu ${YENI_SATIR_TABLO} (satır ekleme): ${JSON.stringify(kuru.ozet)}`)
    const sorun = rpcDenetle(kuru, eklenecekSatirlar.length, { izinli, ekleBeklenen: eklenecekSatirlar.length })
    if (sorun.length) { console.error(`⛔ KURU KOŞU REDDEDİLDİ (${YENI_SATIR_TABLO} satır ekleme)\n  ${sorun.join('\n  ')}`); return 3 }
    hazir.push({ tablo: YENI_SATIR_TABLO, satirlar: eklenecekSatirlar, izinli, ekle: eklenecekSatirlar.length })
  }
  let sssHazir = null
  if (sssYazilacak.length) {
    // KTL-313: sil-yaz kuru koşusu: silinecek satır = canlıdaki eski küme, eklenecek = yeni küme, güncelleme 0
    const satirlar = sssYazilacak.flatMap((x) => sssRpcSatirlari(x.kume, x.id))
    const kuru = await yukleSss(satirlar, true)
    console.log(`RPC kuru koşu ${SSS_TABLO} (küme sil-yaz): ${JSON.stringify(kuru.ozet)}`)
    const sorun = sssRpcDenetle(kuru, sssBeklentisi(sssYazilacak, (x) => x.kume.yeni))
    if (sorun.length) { console.error(`⛔ KURU KOŞU REDDEDİLDİ (${SSS_TABLO})\n  ${sorun.join('\n  ')}`); return 3 }
    sssHazir = { satirlar }
  }
  if (!a.apply) { console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.'); return 0 }

  const yedek = join(a.cikti, `yedek-${ad}-${damga()}.json`)
  writeFileSync(yedek, JSON.stringify({ kiraci, paket: ad, paketSha256: ozet0, planSha256: sha1, hucreler: onceki, eklenen: eklenecekSatirlar.map((x) => ({ anahtar: `${skuOfId.get(x.model_id)}#${x.kademe_no}` })), sss: sssYazilacak.map((x) => ({ kod: x.kume.kod, kategori_id: x.id, eski: x.canli, yeni: x.kume.yeni.map(sssNorm) })) }, null, 1))
  console.log(`Yedek (yazımdan önce): ${yedek}`)
  // KTL-309: gerçek yazımdan hemen önce kuru koşu YENİDEN koşulur (yedek ve onay sonrası pencereyi milisaniyelere indirir); koşullu güncelleme RPC'de yoktur
  for (const { tablo, satirlar, izinli, ekle } of hazir) {
    const yeniden = await yukle(tablo, satirlar, true)
    const sorun = rpcDenetle(yeniden, satirlar.length, { izinli, ekleBeklenen: ekle ?? 0 })
    const sapma = ekle ? [] : eskiDenetimi(tablo, yeniden, satirlar)
    if (sorun.length || sapma.length) { console.error(`⛔ YAZIM ÖNCESİ KURU KOŞU REDDEDİLDİ (${tablo}) — HİÇ YAZILMADI\n  ${[...sorun, ...(sapma.length ? [sapmaMetni(sapma)] : [])].join('\n  ')}`); return 3 }
  }
  if (sssHazir) {
    // KTL-313: yazımdan hemen önce canlı kümeler YENİDEN okunur (yedek ve onay sonrası araya yazım girdiyse hiçbir şey yazılmaz) ve kuru koşu yeniden koşulur
    const yeniden = await sssOku(sssYazilacak.map((x) => x.kume.kod))
    const degisen = sssYazilacak.filter((x) => sssKarari(yeniden.get(x.kume.kod)?.satirlar ?? null, x.kume).durum !== 'yazilacak').map((x) => x.kume.kod)
    const sorun = degisen.length ? [`canlı küme plan okumasından sonra değişmiş: ${degisen.join(', ')}`] : sssRpcDenetle(await yukleSss(sssHazir.satirlar, true), sssBeklentisi(sssYazilacak, (x) => x.kume.yeni))
    if (sorun.length) { console.error(`⛔ YAZIM ÖNCESİ KURU KOŞU REDDEDİLDİ (${SSS_TABLO}) — HİÇ YAZILMADI\n  ${sorun.join('\n  ')}`); return 3 }
  }
  const yazilanTablolar = []
  for (const { tablo, satirlar, ekle } of hazir) {
    const yazim = await yukle(tablo, satirlar, false)
    yazilanTablolar.push(tablo)
    const kalan = hazir.map((h) => h.tablo).filter((t) => !yazilanTablolar.includes(t))
    const durumMetni = `yazılan tablolar: ${yazilanTablolar.join(', ')} · YAZILMAYAN: ${kalan.length ? kalan.join(', ') : 'yok'}`
    writeFileSync(join(a.cikti, `yazim-${ad}-${tablo}-${damga()}.json`), JSON.stringify(yazim, null, 1))
    // yazımın kendi raporu eski değeri bildirir: son pencerede araya giren yazım ezildiyse değerler dosyaya alınır (geri yükleme için), işlem hata ile biter
    let ezilen
    try {
      ezilen = ekle ? [] : eskiDenetimi(tablo, yazim, satirlar)
      if (ekle && yazim.ozet?.ekle !== ekle) throw new Error(`RPC ${yazim.ozet?.ekle ?? 0} satır eklediğini bildirdi, paket ${ekle}`)
    } catch (e) {
      console.error(`⛔ YAZILDI ama rapor doğrulanamadı (${tablo}): ${e.message} · ${durumMetni} · yedek: ${yedek}`)
      return 1
    }
    if (ezilen.length) {
      const dosya = join(a.cikti, `ezilen-${ad}-${tablo}-${damga()}.json`)
      writeFileSync(dosya, JSON.stringify({ kiraci, paket: ad, tablo, ezilen }, null, 1))
      console.error(`⛔ YAZILDI ama DOLU DEĞER EZİLDİ (${tablo}): ${sapmaMetni(ezilen)} · ezilen değerler (bütün kolon eski hâliyle): ${dosya} · ${durumMetni} · yedek: ${yedek}`)
      return 1
    }
  }

  if (sssHazir) {
    // KTL-313: SSS kümeleri: yazım sil-yazdır; rapor beklentiyle aynı olmalı (silinen = eski küme, eklenen = yeni küme, güncelleme 0)
    const yazim = await yukleSss(sssHazir.satirlar, false)
    writeFileSync(join(a.cikti, `yazim-${ad}-${SSS_TABLO}-${damga()}.json`), JSON.stringify(yazim, null, 1))
    const sorun = sssRpcDenetle(yazim, sssBeklentisi(sssYazilacak, (x) => x.kume.yeni))
    if (sorun.length) { console.error(`⛔ YAZILDI ama rapor beklenenle aynı değil (${SSS_TABLO}): ${sorun.join('; ')} · yedek: ${yedek}`); return 1 }
  }

  const yanlis = []
  for (const x of sssYazilacak) {
    const sonra = (await sssOku([x.kume.kod])).get(x.kume.kod)
    if (!sonra || !sssKumeEsit(sonra.satirlar, x.kume.yeni)) yanlis.push(`${SSS_TABLO}/${x.kume.kod}.(kume)`)
  }
  for (const { tablo, satirlar } of hazir) {
    const sonra = await oku(tablo, satirlar.map((x) => rpcAnahtari(tablo, x)))
    for (const s of paket.satirlar.filter((r) => r.tablo === tablo && satirlar.some((x) => rpcAnahtari(tablo, x) === r.anahtar))) {
      // KTL-334: satır okunamadıysa boşaltma "zaten-yeni" sayılmasın
      const c = sonra.get(s.anahtar)
      if (!c || hucreKarari(c[hucreAyir(s.hucre).kolon], s).durum !== 'zaten-yeni') yanlis.push(`${tablo}/${s.anahtar}.${s.hucre}`)
    }
  }
  // KTL-310: eklenen satırlar geri okunur; her yazılan kolon canlıda yazılan değerde olmalı
  if (yeniSatirlar.length && eklenecekSatirlar.length) {
    const sonra = await oku(YENI_SATIR_TABLO, yeniSatirlar.map((s) => s.anahtar))
    for (const s of yeniSatirlar) {
      const c = sonra.get(s.anahtar)
      const uyar = c && c.satir_durum === 'yayinda' && Object.entries(s.kolonlar).every(([kol, v]) => (kol === 'kaynak' ? jsonbEsit(c[kol], v) : degerEsit(c[kol], v)))
      if (!uyar) yanlis.push(`${YENI_SATIR_TABLO}/${s.anahtar}.(satir)`)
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
  baslikNoKapisi()
  const ihlal = [...paketIhlalleri(paket), ...sssIcerikIhlalleri(paket), ...metinIcerikIhlalleri(paket)]
  if (ihlal.length) { console.error(`⛔ PAKET İHLALİ (${ihlal.length}) — HİÇ YAZILMADI:\n  ${ihlal.join('\n  ')}`); return 3 }
  // §6.9 kaynak dosya özeti kapısı: kuru koşu dahil HER koşuda diskteki prototip dosyaları okunur; değişmişse durur
  if (paket.kaynak_dosyalar.length) kaynakDosyaKapisi(paket)
  console.log(`PAKET ${yol} · temiz · onay_no ${paket.onay_no} · kaynak dosya ${paket.kaynak_dosyalar.length}`)
  return calis(a, paket, yol)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().then((c) => process.exit(c), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
