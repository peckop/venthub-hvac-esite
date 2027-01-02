import type { Dil } from '@/lib/dil'

/**
 * Seri ölçü çizimi (URN-286, SR-17/SR-102 ölçü maddeleri): `katalog_aile.olcu_cizimi` jsonb alanının SAF ayrıştırıcısı. Alan canlıda 87 seride
 * dolu; biçim (Katalog yazımı, 2026-12-22):
 *   { harf: ['A','B',...], olcu: { '<model kodu>': { A: 156, B: '106.5', ... } }, birim: 'mm',
 *     cizim: [{ gorsel: 'https://…png', modeller: ['<kod>',...], kaynakSayfa: 59 }], kaynak: { belge: '…', sayfa: '59, 63' } }
 * Değerler sayı ya da sayı gibi yazılmış metin olabilir; sayıya çevrilemeyen ya da eksik değer `null` olur (uydurma "0" yok). Biçim bozuksa `null`:
 * bölüm hiç çizilmez, sayfa düşmez. `cizim[].modeller` boşsa çizim serinin tamamına aittir.
 */

/** Ölçü değeri: sayı, ya da sayıya çevrilemeyen dolu metin olduğu gibi ("M12", "8x45º", "400–450"); boş, "-" ve eksik değer `null`. */
export type OlcuDegeri = number | string | null

export interface OlcuModeli {
  /** Model kodu (SKU), `olcu` anahtarı. */
  kod: string
  /** Harf → mm; değeri olmayan harf `null`. */
  degerler: Readonly<Record<string, OlcuDegeri>>
}

/** Harfin çizimdeki yeri: [x, y] resme oranla (0–1); ya da 'cizimde-yok' (harf bu çizimde gösterilmiyor) / 'veri-yok' (konum ölçülmemiş). */
export type OlcuKonumu = readonly [number, number] | 'cizimde-yok' | 'veri-yok'

export interface OlcuCizimiGorseli {
  src: string
  /** Bu çizimin geçerli olduğu model kodları; boş = serinin tamamı. */
  modeller: readonly string[]
  kaynakSayfa?: number
  /** Harf → konum; yoksa bu çizimde hiçbir harf konumu bilinmiyor ("konum yok" metni). */
  konum?: Readonly<Record<string, OlcuKonumu>>
  /** Aynı harfin çizimdeki ek yerleri (ör. iki yanda tekrar eden ölçü). */
  etiketEk?: Readonly<Record<string, ReadonlyArray<readonly [number, number]>>>
}

export interface OlcuCizimi {
  harf: readonly string[]
  birim: string
  modeller: readonly OlcuModeli[]
  cizimler: readonly OlcuCizimiGorseli[]
  /** "belge, s.59, 63" biçiminde tek satır; kaynak yoksa `undefined`. */
  kaynak?: string
  /**
   * Ölçü değerlerinin yeri (`olcuYeri`, prototip `olcu-cizimi-dizin.json`): `'cizim'` = değerler çizimin ÜSTÜNDE yazılı, ölçü tablosu çizilmez (harf ve model boş döner,
   * not `ds.olcu-notu-cizimde`); `'tablo'` ya da alan yok = bugünkü davranış.
   */
  olcuYeri?: 'cizim' | 'tablo'
}

const nokta = (v: unknown): readonly [number, number] | null => {
  if (!Array.isArray(v) || v.length < 2) return null
  const x = sayi(v[0])
  const y = sayi(v[1])
  return x === null || y === null || x < 0 || x > 1 || y < 0 || y > 1 ? null : [x, y]
}

const kayit = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function sayi(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v !== 'string') return null
  const t = v.trim().replace(',', '.')
  if (t === '') return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

const BOS_METIN = new Set(['', '-', '\u2013', '\u2014'])

/** Ölçü hücresi: sayıysa sayı; metin tümüyle sayıysa sayı ("106.5"); başka dolu metin olduğu gibi; boş ve "-" null. */
function olcuDegeri(v: unknown): OlcuDegeri {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v !== 'string') return null
  const t = v.trim()
  if (BOS_METIN.has(t)) return null
  if (/^-?\d+([.,]\d+)?$/.test(t)) {
    const n = sayi(t)
    if (n !== null) return n
  }
  return t
}

/** Model koduna göre doğal sıra: önce çap/ölçü kolonları değil, sayısal parçalara göre (VRT-9 < VRT-10). */
const dogalSira = (a: string, b: string): number => a.localeCompare(b, 'en', { numeric: true })

/** Prototip Aile.dc.html:163: modeller ØD (yoksa D) değerine göre artan, eşitte doğal sırada; değeri olmayan 0 sayılır. */
function capDegeri(satir: unknown): number {
  if (!kayit(satir)) return 0
  const n = Number(satir['ØD'] || satir.D || 0)
  return Number.isFinite(n) ? n : 0
}

/**
 * Ham jsonb değerini ayrıştırır. `harf` boş, hiç model yok ya da hiç çizim yoksa ve tablo da boşsa `null` (gösterecek bir şey yok).
 * Modeller prototipteki gibi çapa (ØD, yoksa D) göre artan, eşitte kod sırasıyla gelir (sunucu sırası değişse de sayfa kararlı kalır); harf sırası kayıttaki sıradır.
 */
export function olcuCizimiOku(ham: unknown, dil: Dil = 'tr'): OlcuCizimi | null {
  if (!kayit(ham)) return null
  const harf = Array.isArray(ham.harf) ? ham.harf.filter((h): h is string => typeof h === 'string' && h.trim() !== '').map((h) => h.trim()) : []
  const olcu = kayit(ham.olcu) ? ham.olcu : {}
  const modeller: OlcuModeli[] = []
  for (const kod of Object.keys(olcu).sort((a, b) => capDegeri(olcu[a]) - capDegeri(olcu[b]) || dogalSira(a, b))) {
    const satir = olcu[kod]
    if (!kayit(satir)) continue
    const degerler: Record<string, OlcuDegeri> = {}
    let dolu = false
    for (const h of harf) {
      const d = olcuDegeri(satir[h])
      degerler[h] = d
      if (d !== null) dolu = true
    }
    if (dolu) modeller.push({ kod, degerler })
  }
  const cizimler: OlcuCizimiGorseli[] = []
  if (Array.isArray(ham.cizim)) {
    for (const c of ham.cizim) {
      if (!kayit(c) || typeof c.gorsel !== 'string' || !/^https:\/\//.test(c.gorsel)) continue
      const modellerKodu = Array.isArray(c.modeller) ? c.modeller.filter((m): m is string => typeof m === 'string') : []
      const sayfa = sayi(c.kaynakSayfa)
      const konum: Record<string, OlcuKonumu> = {}
      if (kayit(c.konum)) {
        for (const [h, v] of Object.entries(c.konum)) {
          if (h === 'etiketEk') continue // ek yerler canlıda `konum.etiketEk` altında (OPS-801; harf anahtarı değildir)
          if (v === 'çizimde yok') konum[h] = 'cizimde-yok'
          else if (v === 'veri yok') konum[h] = 'veri-yok'
          else {
            const p = nokta(v)
            if (p !== null) konum[h] = p
          }
        }
      }
      const etiketEk: Record<string, Array<readonly [number, number]>> = {}
      const ekHam = kayit(c.konum) && kayit(c.konum.etiketEk) ? c.konum.etiketEk : kayit(c.etiketEk) ? c.etiketEk : null
      if (ekHam !== null) {
        for (const [h, v] of Object.entries(ekHam)) {
          const noktalar = Array.isArray(v) ? v.map(nokta).filter((p): p is readonly [number, number] => p !== null) : []
          if (noktalar.length > 0) etiketEk[h] = noktalar
        }
      }
      cizimler.push({
        src: c.gorsel,
        modeller: modellerKodu,
        ...(sayfa === null ? {} : { kaynakSayfa: sayfa }),
        ...(Object.keys(konum).length === 0 ? {} : { konum }),
        ...(Object.keys(etiketEk).length === 0 ? {} : { etiketEk }),
      })
    }
  }
  const olcuYeri = ham.olcuYeri === 'cizim' || ham.olcuYeri === 'tablo' ? ham.olcuYeri : undefined
  const tabloVar = olcuYeri !== 'cizim' && harf.length > 0 && modeller.length > 0
  if (!tabloVar && cizimler.length === 0) return null
  const k = kayit(ham.kaynak) ? ham.kaynak : null
  // KTL-223: İngilizce sayfada isteğe bağlı `belge_en` ve `sayfa_en` (ayrı, bağımsız alanlar) varsa onlar; boş ya da yoksa Türkçe alan aynen kalır. TR'de hiç okunmaz.
  const metinAlani = (tr: unknown, en: unknown): string => {
    const enMetni = dil === 'en' && (typeof en === 'string' || typeof en === 'number') ? String(en).trim() : ''
    if (enMetni !== '') return enMetni
    return typeof tr === 'string' || typeof tr === 'number' ? String(tr).trim() : ''
  }
  const belge = k !== null && typeof k.belge === 'string' ? metinAlani(k.belge, k.belge_en) : ''
  const sayfa = k !== null && (typeof k.sayfa === 'string' || typeof k.sayfa === 'number') ? metinAlani(k.sayfa, k.sayfa_en) : ''
  // Prototip: "<belge> · s.59, 63" (TR) / "<belge> · p.59, 63" (EN).
  const kaynak = belge === '' ? undefined : sayfa === '' ? belge : `${belge} · ${dil === 'tr' ? 's.' : 'p.'}${sayfa}`
  return {
    harf: tabloVar ? harf : [],
    birim: typeof ham.birim === 'string' && ham.birim.trim() !== '' ? ham.birim.trim() : 'mm',
    modeller: tabloVar ? modeller : [],
    cizimler,
    ...(kaynak === undefined ? {} : { kaynak }),
    ...(olcuYeri === undefined ? {} : { olcuYeri }),
  }
}

/**
 * Yalnız sayfada gerçekten yayında olan modellerin ölçü sütunları (URN-346): `olcu_cizimi` modelin durumuna bakmaz, taslağa inen model (sayfası 404) tabloda
 * düğme olarak kalırdı. Süzgeç kodda, veri silinmez; model yayına dönünce ölçüsü kendiliğinden gelir. Sütun kalmazsa ve çizim de yoksa `null` (bölüm çizilmez);
 * çizim varsa tablosuz kalır. Kalan sütunların değeri değişmez (harf → değer eşlemesi model başınadır, kayma olmaz).
 */
export function olcuyuYayindakilereSuz(o: OlcuCizimi | null, yayindakiSkular: ReadonlySet<string>): OlcuCizimi | null {
  if (o === null) return null
  const modeller = o.modeller.filter((m) => yayindakiSkular.has(m.kod))
  if (modeller.length === o.modeller.length) return o
  if (modeller.length === 0 && o.cizimler.length === 0) return null
  return { ...o, harf: modeller.length === 0 ? [] : o.harf, modeller }
}

/** Bir modelin çizimleri: o modeli adıyla anan çizimler; hiçbiri anmıyorsa modeli belirtmeyen (seri geneli) çizimler. */
export function modelCizimleri(o: OlcuCizimi, kod: string): readonly OlcuCizimiGorseli[] {
  const ozel = o.cizimler.filter((c) => c.modeller.includes(kod))
  return ozel.length > 0 ? ozel : o.cizimler.filter((c) => c.modeller.length === 0)
}
