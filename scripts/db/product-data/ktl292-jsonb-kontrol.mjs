/**
 * KTL-292 · KTL-280 kontrolünün eksik kalan iki jsonb sütunu: `katalog_ust_aile.icerik` (çok serili ailelerin SSS, özet, sınır, ses notu, katalog girişi) ve
 * `katalog_aile.seri_kaydi` (tek serili ailelerin SSS'i). KTL-280 yalnız teknik/eğri/seri adı hücrelerine baktığı için bunlar "gerekçesiz boş 0"da görünmedi.
 * SAF hesap (ağ yok, dosya yok; testli). Çıktı: prototipte dolu, canlıda boş her öğe ya GEREKÇELİ (KTL-261/262/260 hariç listesinde ya da canlıda başka anahtar adıyla dolu)
 * ya GEREKÇESİZ (asıl kalan iş). Hariç yolları: ops880-haric (ust_aile aile.oge), ops881-haric (giriş), ops879-haric (seri_kaydi seri.oge).
 */
const bos = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0)
const ay = (s) => (s ?? '').toString().trim().toLowerCase()

/** Prototip ozet anahtarı → canlı anahtar adayları (canlıda 'vortice-' önekli; birkaç seri başka adla yazılmış). */
export const OZET_TAKMA = {
  'ca-md': 'vortice-vort-commercial-in-line-circular',
  'ca-rm-es': 'vortice-radon-range-roof',
  'ca-rm-rf-es': 'vortice-radon-range-circular',
  ad: 'vortice-hava-perdesi',
  'h-ad': 'vortice-h-ad-elektrikli',
}
export const ozetAdaylari = (sk) => [sk, `vortice-${sk}`, sk.replace(/^vort-/, 'vortice-'), `vortice-${sk.replace(/^vort-/, '')}`, OZET_TAKMA[sk]].filter(Boolean)
const canliOzet = (ozet, sk) => { const a = ozetAdaylari(sk).find((z) => ozet?.[z] !== undefined); return a ? { anahtar: a, deger: ozet[a] } : null }
const hariciMi = (haricOge, ...yollar) => yollar.some((y) => haricOge.has(y))

/**
 * girdi: protoAile[kod] = aile.en.json içeriği; canliUst[kod] = katalog_ust_aile.icerik; haricUst[kod] = hariç yol listesi (ops880);
 * haricGiris[kod] = sebep (ops881).
 */
export function ustAileHesapla({ protoAile, canliUst, haricUst, haricGiris }) {
  const r = { ailede: 0, gerekcesiz: [], gerekceli: [], canlida_baska_adla: [] }
  for (const [kod, ic] of Object.entries(canliUst)) {
    const p = protoAile[kod]
    if (!p) continue
    r.ailede++
    const hz = new Set(haricUst[kod] ?? [])
    const cs = new Set((ic?.sss ?? []).map((x) => ay(x.s?.en)))
    ;(p.sss ?? []).forEach((x, i) => { if (!cs.has(ay(x.soru))) (hz.has(`sss[${i}]`) ? r.gerekceli : r.gerekcesiz).push(`${kod} sss[${i}]`) })
    for (const [sk, o] of Object.entries(p.ozet ?? {})) {
      const c = canliOzet(ic?.ozet, sk)
      for (const a of ['metin', 'sinir']) {
        if (bos(o?.[a])) continue
        if (c && !bos(c.deger?.[a]?.en)) { if (c.anahtar !== `vortice-${sk}` && c.anahtar !== sk) r.canlida_baska_adla.push(`${kod} ${sk}.${a} → ${c.anahtar}`); continue }
        const yol = ozetAdaylari(sk).map((z) => `ozet.${z}.${a}`)
        ;(hariciMi(hz, ...yol) ? r.gerekceli : r.gerekcesiz).push(`${kod} ozet.${sk}.${a}`)
      }
    }
    if (!bos(p.sesNot) && bos(ic?.sesNot?.en)) (hz.has('sesNot') ? r.gerekceli : r.gerekcesiz).push(`${kod} sesNot`)
    if (!bos(p.katalog?.giris?.metin) && bos(ic?.katalogModu?.giris?.metin)) {
      if (haricGiris[kod]) r.gerekceli.push(`${kod} giris`)
      else if (!ic?.katalogModu) r.gerekceli.push(`${kod} giris (katalogModu bütünüyle yok: zemin görselleri yayında değil, KTL-262/ops881 hedefe dokunmadı)`)
      else r.gerekcesiz.push(`${kod} giris`)
    }
  }
  return r
}

/** seri_kaydi: proto seri-kaydi sss (EN soru) canlı seri_kaydi.sss'te yoksa ops879 hariç yolunda mı? */
export function seriKaydiHesapla({ protoSeri, canliSeri, haricSeri }) {
  const r = { seride: 0, gerekcesiz: [], gerekceli: [] }
  for (const [f, k] of Object.entries(protoSeri)) {
    const c = canliSeri[f]
    if (!c) continue
    r.seride++
    const hz = new Set(haricSeri[f] ?? [])
    const cs = new Set((c.sss ?? []).map((x) => ay(x.s?.en)))
    ;(k.sss ?? []).forEach((x, i) => { if (x.s?.en && !cs.has(ay(x.s.en))) (hz.has(`sss[${i}]`) ? r.gerekceli : r.gerekcesiz).push(`${f} sss[${i}]`) })
  }
  return r
}

/** Prototip ozet anahtarı → canlı AİLE kodu (ozet anahtarı ile aile kodu farklı yazılanlar; KTL-333). */
export const OZET_AILE_TAKMA = {
  'bravo-s': 'vortice-vortice-bravo-s', fc101: 'danfoss-fc101', fc102: 'danfoss-fc102', fc51: 'danfoss-fc51',
  'deumido-ng': 'vortice-deumido-range', enkelfan: 'avens-enkelfan-ec-plug', k: 'vortice-k-range',
  adh: 'nicotra-gebhardt-adh', at: 'nicotra-gebhardt-at', dd: 'nicotra-gebhardt-dd', rdh: 'nicotra-gebhardt-rdh',
  nimax: 'avens-nimax', nimus: 'avens-nimus', 'nordik-hvls': 'vortice-vort-nordik-hvls', 'qe-b-kasa': 'avens-qe-b-kasa',
  jet: 'jet-serisi', seat: 'seat-serisi', storm: 'storm-serisi', 'vort-hr': 'vortice-isi-geri-kazanim',
}
const aileAdaylari = (sk) => [...ozetAdaylari(sk), OZET_AILE_TAKMA[sk]].filter(Boolean)

/**
 * KTL-333 · `katalog_aile.seri_kaydi.ozetMetin` (SERİ SAYFASI özet paragrafı + "ne zaman uygun değil" cümlesi). Önceki iki hesap bunu hiç okumuyordu
 * (üst aile `ozet` ayrı yüzeydir). protoOzet: { seriKodu: {tr:{metin,sinir}, en:{metin,sinir}} } (icerik/aile/*.tr|en.json ozet bölümü);
 * canliAile: { aileKodu: seri_kaydi }. Çıktı: prototipte dolu, canlıda boş her (seri, alan, dil); canlıda aile bulunamayan seri ayrı listelenir.
 */
export function ozetMetinHesapla({ protoOzet, canliAile }) {
  const r = { seri: 0, aileYok: [], bos: [], metinBos: 0, sinirBos: 0 }
  for (const [sk, o] of Object.entries(protoOzet)) {
    const kod = aileAdaylari(sk).find((z) => z in canliAile)
    if (!kod) { r.aileYok.push(sk); continue }
    r.seri++
    const c = canliAile[kod]?.ozetMetin
    let metinEksik = false, sinirEksik = false
    for (const a of ['metin', 'sinir']) {
      for (const dil of ['tr', 'en']) {
        if (bos(o?.[dil]?.[a])) continue
        if (!bos(c?.[a]?.[dil])) continue
        r.bos.push(`${kod} ozetMetin.${a}.${dil} (prototip ozet.${sk})`)
        if (a === 'metin') metinEksik = true; else sinirEksik = true
      }
    }
    if (metinEksik) r.metinBos++
    if (sinirEksik) r.sinirBos++
  }
  return r
}

export function jsonbOzetSatirlari(u, s, om) {
  const ozetMetin = om
    ? [`katalog_aile.seri_kaydi.ozetMetin (${om.seri} seri, canlıda aile bulunamayan ${om.aileYok.length}): metin boş ${om.metinBos} seri · sınır boş ${om.sinirBos} seri`, ...om.aileYok.map((x) => `  AİLE YOK ${x}`)]
    : []
  return [
    `ust_aile.icerik (${u.ailede} aile): gerekçesiz boş ${u.gerekcesiz.length} · gerekçeli ${u.gerekceli.length} · canlıda başka adla dolu ${u.canlida_baska_adla.length}`,
    ...u.gerekcesiz.map((x) => `  GEREKÇESİZ ${x}`),
    `katalog_aile.seri_kaydi (${s.seride} seri): gerekçesiz boş SSS ${s.gerekcesiz.length} · gerekçeli ${s.gerekceli.length}`,
    ...s.gerekcesiz.map((x) => `  GEREKÇESİZ ${x}`),
    ...ozetMetin,
  ]
}
