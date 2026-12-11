/**
 * KATALOG · İçerik eğrisi → UnoPIM aktarım planı (KTL-137) — SAF KURALLAR. Hiçbir yere yazmaz, ağa çıkmaz.
 *
 * NİÇİN: UnoPIM'deki 140 `pq_curve` ile vitrin `c.pq`, canlı veritabanından gelen 3 noktalı, formülle kurulmuş
 * (ölçülmemiş) eğrilerdir (docs/audits/ktl7-pq-egri-olcumu-2026-10-08.md). Design İçerik'in PDF vektör/görüntü
 * grafiğinden okuduğu 16 noktalı eğriler (`icerik-veri/*.json` → `egri`) hiçbir yere taşınmadı; taşıyan betik de yoktu.
 *
 * ÇIKTI: ürün başına bir plan satırı. Satır DURUMU:
 *   hazir       — görsel örnekleme doğrulaması geçti (aile örneği), UnoPIM'de ürün var, nokta dizisi geçerli
 *   bekliyor    — aile doğrulamada SAPMA verdi ya da kaynak PDF yok (neden satırda); yazıma GİRMEZ
 *   gecersiz    — nokta dizisi bozuk (q azalan, negatif, <3 nokta, sayı değil)
 *   unopimde-yok — İçerik'te eğri var ama UnoPIM'de o SKU yok
 *   cift-kayit  — aynı SKU iki İçerik dosyasında ve eğriler farklı
 *
 * CETVEL: docs/standards/spec-axis-standard.md §2.3 (etiket: kitapcik_tablo | kitapcik_grafik | turetilmis; bu plan
 * yalnız `kitapcik_grafik` üretir) ve catalog-ingestion-standard.md §6.3 ("Eğri çizimi": nokta uydurulmaz).
 * "Hazır" = AİLE ÖRNEĞİ doğrulandı, ürün başına tek tek DEĞİL; bu, planın `dogrulama` alanında açıkça yazılır.
 */

/** Bu aileler görsel doğrulamada elendi (9 Aralık 2026, 64 aile, aile başına 1 ürün, ölçüt Pmax'ın %5'i). */
export const BEKLEYEN_AILELER = {
  'phantom': 'sapma: baş ve orta kesim %12-31 Pmax düşük (10927 grafik s.87)',
  'vorticel-mp': 'sapma: debi ekseni sıfırdan başlamıyor (700-4000), İçerik sol kenarı Q=0 almış; %9-18 Pmax',
  'vorticel-a-e-es': 'sapma: orta debilerde %14-23 Pmax düşük; grafik raster, "vektör" iddiası dayanaksız',
  // 9 Aralık: ELP, MHP, EHP, EHP ES, CRC-A, CRC-R eğrileri 164034 PDF'iyle doğrulandı
  // (vektör yol, sapma en çok %0,52 Pmax); "kaynak-pdf-yok" bekleme nedeni kalktı.
}

/** Kod-eğri karışması şüphesi (9 Aralık taraması): eğrinin azami debisi aynı ürünün tablo debisinden %10'dan fazla ayrılıyor
 *  ya da aynı eğri farklı debili iki ürüne yazılmış. Kaynak sayfayla çözülene kadar yazım planına girmez. */
export const SUPHELI_SKULAR = {
  // 9 Aralık kaynak sayfa okumasıyla ÇÖZÜLEN (listeden çıktı): 17179 ve 41459 (doğru eğri yeniden okumada), 41154 / 11177 / 11903
  // (eğri doğru ürünün; fark katalog içi çelişki ya da tablo satırı karışıklığı, Design'a not).
  // KALANLAR: karışma doğrulandı, doğru eğri yalnız ORTA güvenle okundu (piksel ölçümü / başlık yazım şüphesi); yazılmaz.
  '12416': 'vario-i: eğri 12413 ile aynı (1050); doğru grafik 186926 s.52 "300/12 AR LL S" (0-1850), güven orta (başlık ARI yerine AR)',
  '30141': 'vorticent-cms 16/6 M4: eğri 14/5 ile aynı; doğru grafik 193646 s.11 gömülü resim (piksel ölçümü), güven orta',
  '30149': 'vorticent-cms 16/6 T4: eğri 14/5 ile aynı; doğru grafik 193646 s.12 gömülü resim (piksel ölçümü), güven orta',
}

/** Doğrulamada bulunan yanlış sayfa atıfları: değer doğru, `sku_kaynak` metnindeki sayfa yanlış. */
export const SAYFA_DUZELTME = {
  'phantom': [{ eski: 's.77', yeni: 's.87', not: 'IOT H kodu 10927 grafiği s.87; s.77 BP/BP H kodlarına ait' }],
  'c-atex': [{ eski: 's.23', yeni: 's.107', not: 'industrial_Ventilation.pdf' }],
  'torrette-tr-e': [{ eski: 's.39', yeni: 's.123', not: 'industrial_Ventilation.pdf' }],
  'torrette-tr-e-v': [{ eski: 's.49', yeni: 's.133', not: 'industrial_Ventilation.pdf' }],
  'torrette-tr-ed': [{ eski: 's.56', yeni: 's.140', not: 's.56 VORT JET bölümü' }],
  'torrette-tr-ed-v': [{ eski: 's.66', yeni: 's.150', not: 's.66 MPC-HP tablosu' }],
  'torrette-rf-eu': [{ eski: 's.33', yeni: 's.117', not: 's.33 MPC-E tablosu' }],
  'vorticent-c-e': [{ eski: 's.9', yeni: 's.93', not: 'industrial_Ventilation.pdf' }],
  'lineo-quiet': [{ eski: 's.14', yeni: 's.20', not: 's.14 ES varyantı; AC sürüm eğrisi s.20' }],
  'avens-nimax': [{ eski: 's.254/255/260', yeni: 'PDF s.21/22/27 (basılı 221-222 = PDF s.26/27)', not: 'iki numaralandırma karışık' }],
  'avens-nimus': [{ eski: 's.246/247/253', yeni: 'kesit PDF s.14-19 (basılı 209-214)', not: 'dosya adındaki numara basılı sayfa değil' }],
  'avens-plug-fanlar': [{ eski: 's.20', yeni: 'PDF s.22 (basılı s.20, CV092024)', not: 'basılı numara' }],
}

/** `ariett-veri-2026-10-16.json` → `ariett`. */
export function aileAdi(dosya) {
  return String(dosya).replace(/-veri-\d{4}-\d{2}-\d{2}\.json$/, '')
}

const sayi = (x) => typeof x === 'number' && Number.isFinite(x)

/** [[q,p],…] geçerli mi? Hata metni ya da null. */
export function noktaHatasi(pq) {
  if (!Array.isArray(pq)) return 'dizi değil'
  if (pq.length < 3) return `yalnız ${pq.length} nokta`
  let onceki = -Infinity
  for (const n of pq) {
    if (!Array.isArray(n) || n.length !== 2 || !sayi(n[0]) || !sayi(n[1])) return 'nokta [q,p] sayı çifti değil'
    if (n[0] < 0 || n[1] < 0) return 'negatif değer'
    if (n[0] < onceki) return 'q azalıyor'
    onceki = n[0]
  }
  return null
}

/**
 * Okuma gürültüsünü mekanik olarak temizler; NOKTA EKLENMEZ, EĞRİ ŞEKLİ DEĞİŞMEZ.
 *  - basınç negatifse ve |değer| ≤ %3 Pmax ise 0 olur (grafik kuyruğunun sıfır çizgisinin altına okunması);
 *  - debi q∈[-1,0) ise 0 olur (ilk noktanın piksel yuvarlama taşması).
 * Eşiği aşan negatif değer DOKUNULMADAN bırakılır (noktaHatasi yakalar, satır `gecersiz` olur).
 */
export const NEGATIF_BASINC_ESIGI_YUZDE = 3
export function noktaTemizle(pq) {
  if (!Array.isArray(pq)) return { pq, notlar: [] }
  const pmax = Math.max(0, ...pq.filter((n) => Array.isArray(n) && Number.isFinite(n[1])).map((n) => n[1]))
  const notlar = []
  const temiz = pq.map((n) => {
    if (!Array.isArray(n) || n.length !== 2) return n
    let [q, p] = n
    if (Number.isFinite(q) && q < 0 && q >= -1) { notlar.push(`q ${q}→0`); q = 0 }
    if (Number.isFinite(p) && p < 0 && pmax > 0 && (-p / pmax) * 100 <= NEGATIF_BASINC_ESIGI_YUZDE) { notlar.push(`p ${p}→0`); p = 0 }
    return [q, p]
  })
  return { pq: temiz, notlar }
}

/** UnoPIM'deki mevcut metin biçimi: `[[0, 750], [3860, 420]]` (python json.dumps ayracı). */
export function pqMetni(pq) {
  return '[' + pq.map(([q, p]) => `[${q}, ${p}]`).join(', ') + ']'
}

const ad = (a) => (a && typeof a === 'object' ? a.tr ?? a.en ?? '' : String(a ?? ''))

/** Kademeler arasından "en yüksek hız": en büyük q ucu, eşitse en büyük başlangıç basıncı. */
export function enYuksekKademe(egriler) {
  return [...egriler].sort((a, b) => {
    const qa = a.pq.at(-1)[0], qb = b.pq.at(-1)[0]
    return qb - qa || b.pq[0][1] - a.pq[0][1]
  })[0]
}

/**
 * Tek bir İçerik veri dosyasından plan satırları.
 * @param {string} dosya dosya adı  @param {any} veri çözülmüş JSON
 * @param {{sku:string, pq_curve?:string}|undefined} unopimDe  (anahtar: UnoPIM SKU) → { sku, onceki }
 */
export function planSatirlari(dosya, veri, unopimBul, yenidenOkumalar = []) {
  const aile = aileAdi(dosya)
  const egri = veri?.egri
  if (!egri || typeof egri !== 'object') return []
  const bilgi = veri.egriBilgi ?? {}
  const satirlar = []
  const yo = yenidenOkumalar.find((y) => y?.aile === aile)
  for (const [anahtar, icerikKademeleri] of Object.entries(egri)) {
    // Yeniden okuma varsa İçerik'in eğrisinin yerine geçer (kaynak PDF'ten bağımsız yeniden okundu).
    const yeni = yo?.urunler?.[anahtar]
    const kademeler = yeni
      ? (Array.isArray(yeni.kademeler) ? yeni.kademeler.map((k) => ({ ad: k.kademe ?? 'kademe', pq: k.pq })) : [{ ad: yeni.kademe ?? 'tek hız', pq: yeni.pq }])
      : icerikKademeleri
    const kay = veri.kaynak?.[anahtar]
    const kaynakMetni = kay && typeof kay === 'object' ? kay.tr ?? '' : String(kay ?? '')
    const temel = { icerik_anahtar: anahtar, aile, dosya, kalite: bilgi.kalite ?? null, basinc_turu: bilgi.basinc_turu ?? null, yontem: bilgi.yontem ?? null }
    const unopim = unopimBul(anahtar)
    if (!unopim) { satirlar.push({ ...temel, sku: null, durum: 'unopimde-yok', neden: 'UnoPIM\'de VRT-/AVE- önekli SKU yok' }); continue }
    const gecerli = []
    let hata = null
    const temizlikNotlari = []
    for (const k of Array.isArray(kademeler) ? kademeler : []) {
      const t = noktaTemizle(k?.pq)
      const h = noktaHatasi(t.pq)
      if (h) { hata = `${ad(k?.ad) || 'kademe'}: ${h}`; break }
      if (t.notlar.length) temizlikNotlari.push(`${ad(k.ad) || 'kademe'}: ${t.notlar.join(', ')}`)
      gecerli.push({ ad: ad(k.ad), pq: t.pq, pw: Array.isArray(k.pw) ? k.pw : null })
    }
    if (!Array.isArray(kademeler) || kademeler.length === 0) hata = 'kademe listesi boş'
    if (hata) { satirlar.push({ ...temel, sku: unopim.sku, durum: 'gecersiz', neden: hata }); continue }
    const enYuksek = enYuksekKademe(gecerli)
    const yeniQ = enYuksek.pq.at(-1)[0]
    let ucFark = null
    if (unopim.onceki) {
      try {
        const eski = JSON.parse(unopim.onceki)
        const eskiQ = eski.at(-1)[0]
        ucFark = eskiQ > 0 ? Math.round(((yeniQ - eskiQ) / eskiQ) * 1000) / 10 : null
      } catch { ucFark = null }
    }
    const bekle = yeni ? null : (BEKLEYEN_AILELER[aile] ?? (SUPHELI_SKULAR[anahtar] ? `kod-egri-supheli: ${SUPHELI_SKULAR[anahtar]}` : undefined))
    satirlar.push({
      ...temel,
      sku: unopim.sku,
      durum: bekle ? 'bekliyor' : 'hazir',
      neden: bekle ?? null,
      pq_curve: pqMetni(enYuksek.pq),
      pq_curve_kaynak: 'kitapcik_grafik',
      kademe_sayisi: gecerli.length,
      kademeler: gecerli.map((k) => ({ ad: k.ad, nokta: k.pq.length })),
      pq_curves: gecerli.map((k) => ({ kademe: k.ad, noktalar: k.pq })),
      kaynak_metni: kaynakMetni,
      sayfa_duzeltme: SAYFA_DUZELTME[aile] ?? null,
      temizlik_notu: temizlikNotlari.length ? temizlikNotlari : null,
      onceki_pq_curve: unopim.onceki ?? null,
      // URN-179: faz4-teknik-yukle.py technical_specs=is.null koşullu; dolu eğrinin üzerine yazmaz, ayrı yazım yolu gerekir.
      yazim_turu: unopim.onceki ? 'uzerine-yaz' : 'bos-doldur',
      onceki_uc_fark_yuzde: ucFark,
      dogrulama: bekle ? 'elendi' : yeni ? 'yeniden-okundu' : 'aile-ornegi',
      yeniden_okuma_guveni: yeni?.guven ?? null,
      yeniden_okuma_notu: yeni?.not ?? null,
      yeniden_okuma_kaynagi: yeni ? (yo.kaynak ?? null) : null,
    })
  }
  return satirlar
}

/** Aynı SKU birden çok dosyada ise: eğriler aynıysa ilkini bırak, farklıysa ikisini de `cift-kayit` yap. */
export function ciftKayitlariBirlestir(satirlar) {
  const gruplar = new Map()
  for (const s of satirlar) {
    if (!s.sku) continue
    if (!gruplar.has(s.sku)) gruplar.set(s.sku, [])
    gruplar.get(s.sku).push(s)
  }
  const at = new Set()
  const sonuc = []
  for (const [sku, grup] of gruplar) {
    if (grup.length < 2) continue
    const ayni = grup.every((g) => g.pq_curve && g.pq_curve === grup[0].pq_curve)
    if (ayni) { grup.slice(1).forEach((g) => at.add(g)); continue }
    for (const g of grup) { g.durum = 'cift-kayit'; g.neden = `aynı SKU iki dosyada, eğriler farklı: ${grup.map((x) => x.dosya).join(' ⇄ ')}` }
    sonuc.push(sku)
  }
  return { satirlar: satirlar.filter((s) => !at.has(s)), ciftSkular: sonuc }
}

/** Özet sayımı: durum ve aile bazında. */
export function ozet(satirlar) {
  const durum = {}
  const aile = {}
  for (const s of satirlar) {
    durum[s.durum] = (durum[s.durum] ?? 0) + 1
    aile[s.aile] ??= {}
    aile[s.aile][s.durum] = (aile[s.aile][s.durum] ?? 0) + 1
  }
  const eskiVar = satirlar.filter((s) => s.onceki_pq_curve).length
  const ucSapan = satirlar.filter((s) => s.onceki_uc_fark_yuzde !== null && Math.abs(s.onceki_uc_fark_yuzde) > 5).length
  const hazir = satirlar.filter((s) => s.durum === 'hazir')
  const yazimTuru = { 'uzerine-yaz': hazir.filter((s) => s.yazim_turu === 'uzerine-yaz').length, 'bos-doldur': hazir.filter((s) => s.yazim_turu === 'bos-doldur').length }
  return { toplam: satirlar.length, durum, aile, degisecek_mevcut_3_nokta: eskiVar, mevcut_ucu_5yuzden_fazla_degisen: ucSapan, hazir_yazim_turu: yazimTuru }
}
