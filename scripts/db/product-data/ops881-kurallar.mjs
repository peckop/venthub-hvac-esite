/**
 * OPS-881 (kart KTL-262): 41 kataloğun `katalogModu` kaydı (baslik, toplam, sayfa, giris, tablo/eğri metinleri, sütunlar, `katalog`), Venthub New aile dışa aktarımından.
 * Hedef: üst ailesi olan 13 katalogda `katalog_ust_aile.icerik.katalogModu`, ailesiz 28 tek seride `katalog_aile.seri_kaydi.katalogModu` (biçim ikisinde aynı, Lineo OPS-825 biçimi).
 * SAF fonksiyonlar (ağ yok, DB yok); koşucu `ops881-yaz.mjs`, testi `__tests__/ops881-paketi.test.ts`.
 * Metin prototipten aynen (çeviri/yeniden yazım yok); iki dilden biri boşsa o alan yazılmaz. Sayfa değerleri prototipteki gibi kalır ([tablo] tek elemanlı geçerlidir, ikinci sayı uydurulmaz).
 */
import { createHash } from 'node:crypto'
import { jsonbEsit } from '../../icerik-hatti/jsonb-esit.mjs'

export const sha = (x) => createHash('sha256').update(x).digest('hex')
const TR_HARF = /[çğıöşüÇĞİÖŞÜ]/
export const KATALOG_ADI = /^[a-z0-9-]+$/
export const SINIR_BAYT = 16 * 1024

const kayit = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const dolu = (v) => typeof v === 'string' && v.trim() !== ''
const cift = (tr, en) => (dolu(tr) && dolu(en) ? { tr: tr.trim(), en: en.trim() } : null)
const ciftDizi = (tr, en) => {
  const t = Array.isArray(tr) ? tr.filter(dolu).map((s) => s.trim()) : []
  const e = Array.isArray(en) ? en.filter(dolu).map((s) => s.trim()) : []
  return t.length && e.length ? { tr: t, en: e } : null
}

/**
 * Prototip `katalog` bloğundan (tr + en) katalogModu kaydı kurar. `slugHaritasi`: prototip seri slug'ı → canlı seri kodu (`_aileler.json`).
 * Dönen { km, uyari, hata }; hata varsa km güvenilmez.
 */
export function katalogModuKur(ad, tr, en, slugHaritasi) {
  const uyari = []
  const hata = []
  if (!KATALOG_ADI.test(ad)) hata.push(`${ad}: katalog adı biçimsiz`)
  if (!kayit(tr) || !kayit(en)) return { km: null, uyari, hata: [...hata, `${ad}: tr/en katalog bloğu yok`] }
  const baslik = cift(tr.baslik, en.baslik)
  if (!baslik) hata.push(`${ad}: baslik tr/en dolu değil`)
  if (typeof tr.toplam !== 'number' || tr.toplam <= 0) hata.push(`${ad}: toplam sayı değil ya da 0`)
  if (tr.toplam !== en.toplam) hata.push(`${ad}: toplam tr ${tr.toplam} / en ${en.toplam}`)
  const sayfa = {}
  const trS = tr.sayfa ?? {}
  if (JSON.stringify(trS) !== JSON.stringify(en.sayfa ?? {})) hata.push(`${ad}: sayfa eşlemesi tr ile en farklı`)
  for (const [slug, aralik] of Object.entries(trS)) {
    const kod = slugHaritasi[slug]
    if (!kod) { hata.push(`${ad}: sayfa anahtarı ${slug} seri haritasında yok`); continue }
    if (!Array.isArray(aralik) || (aralik.length !== 1 && aralik.length !== 2) || !aralik.every((n) => Number.isInteger(n) && n > 0)) { hata.push(`${ad}: ${slug} sayfa değeri geçersiz`); continue }
    sayfa[kod] = aralik
  }
  let giris = null
  if (kayit(tr.giris) && kayit(en.giris)) {
    const gBaslik = cift(tr.giris.baslik, en.giris.baslik)
    const gKaynak = cift(tr.giris.kaynakSayfa, en.giris.kaynakSayfa)
    const gMetin = ciftDizi(tr.giris.metin, en.giris.metin)
    if (gBaslik && gKaynak && gMetin && Number.isInteger(tr.giris.no) && tr.giris.no === en.giris.no) giris = { no: tr.giris.no, baslik: gBaslik, metin: gMetin, kaynakSayfa: gKaynak }
    else uyari.push(`${ad}: giris eksik ya da tr/en uyuşmuyor (yazılmaz)`)
  } else uyari.push(`${ad}: giris yok`)
  const km = { katalog: ad, baslik, toplam: tr.toplam, sayfa }
  if (giris) km.giris = giris
  for (const a of ['tabloBaslik', 'tabloMetin', 'egriBaslik', 'egriMetin']) {
    const c = cift(tr[a], en[a])
    if (c) km[a] = c
    else if (tr[a] != null || en[a] != null) uyari.push(`${ad}: ${a} tr/en dolu değil (yazılmaz)`)
  }
  const s = ciftDizi(tr.sutunlar, en.sutunlar)
  if (s) km.sutunlar = s
  else if (tr.sutunlar != null || en.sutunlar != null) uyari.push(`${ad}: sutunlar tr/en dolu değil (yazılmaz)`)
  return { km, uyari, hata }
}

/** Biçim ve dil denetimi: EN Türkçe harf taşımaz; garanti/stok/teslim sözü yok; boyut sınırı. */
export function kmIhlalleri(km) {
  const h = []
  if (!kayit(km)) return ['katalogModu nesne değil']
  const enlar = []
  const gez = (x) => { if (x && typeof x === 'object') { if (typeof x.en === 'string') enlar.push(x.en); if (Array.isArray(x.en)) enlar.push(...x.en); Object.values(x).forEach(gez) } }
  gez(km)
  for (const e of enlar) if (TR_HARF.test(e)) h.push(`EN metin Türkçe harf taşıyor: ${e.slice(0, 60)}`)
  const metin = JSON.stringify(km)
  if (Buffer.byteLength(metin) > SINIR_BAYT) h.push(`katalogModu ${Buffer.byteLength(metin)} bayt (sınır ${SINIR_BAYT})`)
  if (/\bgaranti(?! etmez)|\bstokta|teslim süresi|(?<!not )guarantee(?!d minimum)|in stock|delivery time/i.test(metin)) h.push('garanti/stok/teslim süresi ifadesi var')
  return h
}

/** Paket özeti: hedefler sıralı {tablo, kod, km}, görsel liste özeti ve kaynak dizin özeti. */
export function paketOzeti(hedefler, kaynakSha, listeSha) {
  const sirali = [...hedefler].sort((a, b) => (`${a.tablo}/${a.kod}` < `${b.tablo}/${b.kod}` ? -1 : 1)).map((x) => ({ tablo: x.tablo, kod: x.kod, km: x.km }))
  return sha(JSON.stringify({ hedefler: sirali, kaynakSha, listeSha }))
}

/** Depodan okunan dosya setinin özeti: satır sonu LF'ye normalize (git CRLF/LF farkı özeti değiştirmez). */
export function dizinOzeti(dosyalar) {
  return sha(JSON.stringify([...dosyalar].sort((a, b) => (a.ad < b.ad ? -1 : 1)).map((d) => [d.ad, sha(d.metin.replace(/\r\n/g, '\n'))])))
}

/**
 * Canlı satırdan hedef kararı. `kolon` üst ailede icerik, tek seride seri_kaydi.
 * - satır tam 1 ve yayında olmalı;
 * - zaten katalogModu varsa atlanır (yalnız boş anahtar);
 * - üst ailede icerik boşsa (OPS-880 henüz yazılmadı) atlanır: önce 880 yazılmalı, yoksa 880 icerik'i dolu sanıp atlardı;
 * - görsel kapısı: hedefin tüm sayfa görselleri yayında olmalı (`eksikGorsel` sayısı).
 */
export function kilit(tur, satirlar, kod, eksikGorsel) {
  const a = satirlar.filter((s) => s.kod === kod)
  if (a.length !== 1) return { karar: 'dur', sebep: `canlıda ${a.length} satır (tam 1 beklenir)` }
  const s = a[0]
  if (s.durum !== 'yayinda') return { karar: 'dur', sebep: `durum ${s.durum}, yayında olmalı` }
  const kolon = tur === 'UST' ? s.icerik : s.seri_kaydi
  if (kolon != null && typeof kolon === 'object' && kolon.katalogModu != null) return { karar: 'atla', sebep: 'katalogModu dolu (yazılmaz)' }
  if (tur === 'UST' && (kolon === null || kolon === undefined)) return { karar: 'atla', sebep: 'icerik boş: önce onay 880 yazılmalı' }
  if (eksikGorsel > 0) return { karar: 'atla', sebep: `${eksikGorsel} zemin görseli yayında değil: önce görseller yüklenmeli` }
  return { karar: 'yaz', sebep: '' }
}

/** Yeni kolon değeri: canlı değer korunur, yalnız katalogModu eklenir (tek seride seri_kaydi boşsa yalnız o anahtar). */
export function yeniKolon(canliKolon, km) {
  const taban = kayit(canliKolon) ? canliKolon : {}
  return { ...taban, katalogModu: km }
}

/** Geri alma kilidi: canlı yazılan değerse geri alınır, yedek değerse iş yok, üçüncü değer → DUR. */
export function geriAlmaKarari(canli, yazilan, yedek) {
  if (jsonbEsit(canli, yedek)) return 'is-yok'
  return jsonbEsit(canli, yazilan) ? 'geri-al' : 'dur'
}

/** Yedek denetimi: kiracı ve iş doğru; her satır {tablo, kod, kolon, onceki}. */
export function yedekDenetle(yedek, kiraci) {
  const h = []
  if (yedek?.is !== 'ops881' || yedek.kiraci !== kiraci) h.push('yedek dosyası bu iş ya da kiracı için değil')
  const s = yedek?.satirlar ?? []
  if (!s.length) h.push('yedekte satır yok')
  for (const x of s) {
    if (Object.keys(x).sort().join() !== 'kod,kolon,onceki,tablo') h.push(`yedek satırı {tablo, kod, kolon, onceki} taşımalı: ${x.kod}`)
    else if (!['katalog_ust_aile', 'katalog_aile'].includes(x.tablo) || !['icerik', 'seri_kaydi'].includes(x.kolon)) h.push(`${x.kod}: yedek tablo/kolon beklenen değil`)
  }
  return h
}
