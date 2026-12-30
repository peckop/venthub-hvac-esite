'use client'

import { useContext, useEffect, useState, useSyncExternalStore } from 'react'

import { DepoKapsamiBaglam, kapsamliAnahtar } from '@/components/ds/listing/DepoKapsami'
import type { FilterRailBlok } from '@/components/ds/listing/FilterRail'
import type { ListToolbarSuzgec } from '@/components/ds/listing/ListToolbar'
import { adresiOku, adresiYaz } from '@/lib/panel/liste/adres'
import { csvUret, dosyaAdi,excelUret } from '@/lib/panel/liste/disa-aktar'
import { ADAY_KAYIT_SINIRI, type Grup, grupAdaylari, grupla, ozetle, ozetOlculeri } from '@/lib/panel/liste/grup-ozet'
import { type EslesmeFonksiyonu,motor, otoSuzgecSutunlari, suzgecSayilari } from '@/lib/panel/liste/motor'
import { saklananOku, saklananYaz, siraKaydiYaz, tarayiciDeposu } from '@/lib/panel/liste/tercih'
import { type ListeDurumu,OLCU_KAYIT_SAYISI, SAYFA_BOYUTU } from '@/lib/panel/liste/tipler'

import { ListeCekirdegi } from './cekirdek'
import { dosyaIndir, listeyiIndir } from './indir'
import { ozetIndirimi,OzetTablosu } from './ozet-tablosu'
import type { ListeOrtak, ListeSutunu } from './tipler'

/**
 * İSTEMCİ kipi (şartname D-2): veri dizisi (≤2000 kayıt) bellekte süzülür, aranır, sıralanır ve sayfalanır. Durum adreste `lk-` parametreleridir
 * (LK-5); yazım `history.replaceState` iledir (geri tuşu kirlenmez), `popstate`'te durum adresten yeniden kurulur. `useSearchParams` KULLANILMAZ:
 * başlangıç sorgusu sayfanın `searchParams`'ından prop olarak gelir (sunucu ve istemci ilk çizimi aynıdır).
 */
export interface IstemciListeProps<T> extends ListeOrtak<T> {
  kayitlar: readonly T[]
  /** Sayfanın `searchParams`'ından üretilmiş sorgu dizgisi (başında `?` olmadan). */
  sorgu?: string
  /** Süzgeç sütunları; verilmezse `suzgec` ayarı olan sütunlar, o da yoksa otomatik (LK-4). */
  suzgecSutunlari?: readonly string[]
  /** Bir süzgeç sütununun KODU kullanıcı başına tarayıcıda saklanır (yalnız kod, kişisel veri değil). */
  suzgecTercihi?: { sutun: string; anahtar: string }
  eslesir?: EslesmeFonksiyonu
  aramaMetni?: (kayit: T) => string
  /** Arama metni adrese yazılır mı (varsayılan evet). Kişisel veri içeren listelerde false: arama yalnız bellekte kalır (URL'e sızmaz). */
  aramaAdreste?: boolean
  /** TSR-304d: süzgeç sütunu ve araç açılırı sayıları, ekranda seçili başka süzgeçleri YOK SAYARAK sayılır (varsayılan false: seçili süzgeçle diğer değerlerin sayısı düşer). Arama yine uygulanır. */
  sayilarSabit?: boolean | readonly string[]
  /**
   * Liste durumunun (arama metni ve süzgeç sütunu değerleri) DIŞARIYA bildirimi: ekran, başlıktaki dışa aktarma düğmesine "ekranda süzülen küme"yi vermek için bellekte tutar
   * (Teklifler CSV). Çağrı yalnız bildirimdir, durum değiştirmez; arama metni kişisel veri olabilir: alan onu ADRESE, günlüğe ya da kalıcı depoya YAZMAMALIDIR.
   * Kimlik kararlı olmalıdır (`useCallback`). `SunucuListe`'de karşılığı YOKTUR (yalnız `IstemciListe`'de çalışır).
   */
  durumIzle?: (durum: Pick<ListeDurumu, 'arama' | 'suzgec'> & { aramaAlan?: string }) => void
  /**
   * Araç çubuğunda açılır (menü) süzgeç olarak da çizilecek süzgeç sütunları (prototip Talepler: Bölüm ▾ Tür ▾). Sütun, sol süzgeç sütunundakiyle AYNI süzgeç durumunu
   * kullanır (adreste `lk-f-<sütun>`); `suzgec` ayarı olan bir sütun olmalıdır. İlk seçenek "Hepsi" (`hepsi`), öteki seçenekler `oge(ad, n)` ile adlanır.
   */
  aracSuzgecAyarlari?: readonly AracSuzgeci[]
}

export interface AracSuzgeci {
  sutun: string
  baslik: string
  /** "Hepsi" seçeneğinin adı; `toplam` bütün seçeneklerin sayılarının toplamıdır. */
  hepsi: (toplam: number) => string
  /** "Hepsi" seçeneğinin yeri: `bas` (varsayılan, bugünkü) ya da `son` (prototip Talepler durum süzgeci: `.concat([{ id: '*' }])`). */
  hepsiYeri?: 'bas' | 'son'
  /** Seçenek adı: `ad` sütunun süzgeç etiketi, `n` o değerin kayıt sayısı. */
  oge: (ad: string, n: number) => string
  /**
   * Yalnız bu araç açılırında, sayısı 0 olsa da görünecek değerler (prototip Talepler: süzgeç sonucu boşken de "Tür" açılırı çizilir, her değer 0 sayılı).
   * Sol rayı ve sayı sırasını ETKİLEMEZ: kayıtlarda gerçekten bulunan değerler kendi sırasında kalır, eksik olanlar sona 0 ile eklenir.
   */
  tohum?: readonly string[]
}

const sabitAbone = (): (() => void) => () => undefined

/**
 * Grup sırası ve toplamı (TSR-263, Satış isteği). Motor gruplara Türkçe doğal (alfabetik) sıra verir; gruplanan sütunun süzgeç ayarı `degerler` bildiriyorsa
 * gruplar O sırada gelir (görünen adlarıyla; listede olmayanlar kendi sırasıyla sonda, boş değer en sonda). Sütunda `toplamlayici` varsa grup toplamı onun
 * yazısıdır (ondalık kaybı çağıranın biçimindedir), yoksa motorun ortak birimli toplamı kalır.
 */
export function gruplariDuzenle<T>(gruplar: Grup<T>[], sutunlar: readonly ListeSutunu<T>[], grupSutunu: string): Grup<T>[] {
  const sutun = sutunlar.find((s) => s.id === grupSutunu)
  const kodlar = sutun?.suzgec?.degerler
  const adlar = kodlar === undefined ? undefined : kodlar.map((k) => sutun?.suzgec?.etiket?.(k) ?? k)
  const yer = (d: string): number => {
    const i = adlar?.indexOf(d) ?? -1
    return i < 0 ? Number.MAX_SAFE_INTEGER : i
  }
  const kodlu = (g: Grup<T>): Grup<T> => {
    const i = adlar?.indexOf(g.deger) ?? -1
    const kod = i < 0 ? undefined : kodlar?.[i]
    return kod === undefined ? g : { ...g, kimlik: kod }
  }
  const sirali = adlar === undefined ? gruplar : [...gruplar].map(kodlu).sort((a, b) => (a.deger === '' ? (b.deger === '' ? 0 : 1) : b.deger === '' ? -1 : yer(a.deger) - yer(b.deger)))
  const toplayicilar = sutunlar.filter((s) => s.toplamlayici !== undefined)
  if (toplayicilar.length === 0) return sirali
  return sirali.map((g) => {
    const toplamlar = { ...g.toplamlar }
    for (const s of toplayicilar) {
      const yazi = s.toplamlayici?.(g.kayitlar)
      if (yazi !== undefined && yazi !== '') toplamlar[s.id] = yazi
    }
    return { ...g, toplamlar }
  })
}

export function IstemciListe<T>(p: IstemciListeProps<T>) {
  const { kayitlar, sutunlar, kimlik, metin, dil, kapat = {}, suzgecTercihi } = p
  const M = (k: string): string => metin[k] ?? ''
  // Depo kapsamı (kullanıcı+kiracı, TSR-299): süzgeç tercihi ve sıra kaydı anahtarları buna bağlanır; kapsam yoksa sıra kaydı yazılmaz.
  const kapsam = useContext(DepoKapsamiBaglam)
  const tercihAnahtari = suzgecTercihi === undefined ? undefined : kapsamliAnahtar(suzgecTercihi.anahtar, kapsam)
  const [durumHam, setDurum] = useState<ListeDurumu>(() => {
    const ilk = adresiOku(p.sorgu ?? '')
    return p.aramaAdreste === false ? { ...ilk, arama: '' } : ilk
  })
  const aramaAdreste = p.aramaAdreste !== false
  useEffect(() => {
    // aramaAdreste=false iken arama adresten OKUNMAZ (kişisel veri URL'den girmesin): geri/ileri tuşunda aramayı bellekteki değer korur.
    const f = (): void => setDurum((onceki) => (aramaAdreste ? adresiOku(window.location.search) : { ...adresiOku(window.location.search), arama: onceki.arama }))
    window.addEventListener('popstate', f)
    return () => window.removeEventListener('popstate', f)
  }, [aramaAdreste])

  const tercihSutunu = suzgecTercihi === undefined ? undefined : sutunlar.find((s) => s.id === suzgecTercihi.sutun)
  const gecerliKodlar = tercihSutunu?.suzgec?.degerler ?? []
  const sakli = useSyncExternalStore(
    sabitAbone,
    () => (tercihAnahtari === undefined ? null : saklananOku(tarayiciDeposu('local'), tercihAnahtari, gecerliKodlar)),
    () => null,
  )
  const [elle, setElle] = useState(false)
  // `aramaAlanlari`: seçilen arama alanı bellekte tutulur (adrese yazılmaz); alan seçiliyken arama yalnız o alanın metninde yürür.
  const [aramaAlan, setAramaAlan] = useState('')
  const alanMetni = p.aramaAlanMetni
  const aramaMetniEtkin = aramaAlan !== '' && alanMetni !== undefined ? (k: T): string => alanMetni(k, aramaAlan) : p.aramaMetni

  const grupIzinli = kapat.gruplama === undefined
  const ozetIzinli = kapat.ozet === undefined
  const temel: ListeDurumu = {
    ...durumHam,
    grup: grupIzinli ? durumHam.grup : null,
    ozet: ozetIzinli ? durumHam.ozet : null,
    sira: durumHam.sira ?? p.varsayilanSira ?? null,
  }
  const durum: ListeDurumu =
    suzgecTercihi !== undefined && !elle && sakli !== null && temel.suzgec[suzgecTercihi.sutun] === undefined
      ? { ...temel, suzgec: { ...temel.suzgec, [suzgecTercihi.sutun]: sakli } }
      : temel

  const { durumIzle } = p
  const izlenenArama = durum.arama
  const izlenenSuzgec = durum.suzgec
  // `aramaAlan`: etkin arama alanı (alan seçiliyken arama yalnız o alanın metninde yürür; dışa aktarma bunu bilmez, bu yüzden bildirilir). Alan metni verilmediyse etkin değildir.
  const izlenenAlan = alanMetni !== undefined ? aramaAlan : ''
  useEffect(() => {
    durumIzle?.({ arama: izlenenArama, suzgec: izlenenSuzgec, aramaAlan: izlenenAlan })
  }, [durumIzle, izlenenArama, izlenenSuzgec, izlenenAlan])

  const onDurum = (yeni: ListeDurumu): void => {
    if (suzgecTercihi !== undefined) {
      const yd = yeni.suzgec[suzgecTercihi.sutun] ?? null
      if ((durum.suzgec[suzgecTercihi.sutun] ?? null) !== yd) {
        setElle(true)
        saklananYaz(tarayiciDeposu('local'), tercihAnahtari ?? suzgecTercihi.anahtar, yd)
      }
    }
    setDurum(yeni)
    try {
      // Varsayılan sıralama adrese yazılmaz (adres yalnız kullanıcının seçtiği durumu taşır; arama yazınca adres kımıldamaz).
      const v = p.varsayilanSira
      const sira = yeni.sira !== null && v !== undefined && yeni.sira.id === v.id && yeni.sira.yon === v.yon ? null : yeni.sira
      const yazilacak: ListeDurumu = { ...yeni, sira }
      const qs = adresiYaz(window.location.search, p.aramaAdreste === false ? { ...yazilacak, arama: '' } : yazilacak)
      window.history.replaceState(window.history.state, '', `${window.location.pathname}${qs === '' ? '' : `?${qs}`}${window.location.hash}`)
    } catch {
      // Adres yazılamıyorsa durum yalnız bellekte kalır.
    }
  }

  const acikSuzgec = suzgecSutunlariBul(p)
  const tohumlar: Record<string, readonly string[]> = {}
  for (const s of sutunlar) if (s.suzgec?.degerler !== undefined) tohumlar[s.id] = s.suzgec.degerler

  const tumu = (durum.grup !== null || durum.ozet !== null) && sutunlar.length > 0
  const sonuc = motor({ kayitlar, sutunlar, kimlik, durum, dil, boyut: SAYFA_BOYUTU, eslesir: p.eslesir, tumu, aramaMetni: aramaMetniEtkin })

  const idImza = sonuc.ids.join('|')
  // LK-13: süzülmüş ve sıralı kimlik listesi oturum deposuna (kayıt kartında önceki/sonraki).
  useEffect(() => {
    siraKaydiYaz(tarayiciDeposu('session'), p.ad, idImza === '' ? [] : idImza.split('|'), kapsam)
  }, [p.ad, idImza, kapsam])

  const aracSayilari = (p.aracSuzgecAyarlari ?? []).map((a) => a.sutun).filter((id) => !acikSuzgec.includes(id))
  // TSR-304d `sayilarSabit`: blok ve açılır sayıları ekrandaki başka süzgeçlerden etkilenmez (prototip Talepler/Kullanıcılar: sayı süzgeçle 0'a düşmez); arama yine uygulanır.
  // `sayilarSabit` bir sütun kimliği listesiyse yalnız o sütunların sayıları sabittir; ötekiler seçili süzgeci izler (prototip Talepler: durum sayıları sabit, kaynak ve tür durum süzgecini izler).
  const sayilarSuzgecId = [...acikSuzgec, ...aracSayilari]
  const sabitListe: readonly string[] = Array.isArray(p.sayilarSabit) ? p.sayilarSabit : []
  const sayilarIzleyen = suzgecSayilari(kayitlar, sutunlar, p.sayilarSabit === true ? { ...durum, suzgec: {} } : durum, sayilarSuzgecId, dil, p.eslesir, tohumlar, aramaMetniEtkin)
  const sayilar = sabitListe.length === 0
    ? sayilarIzleyen
    : { ...sayilarIzleyen, ...Object.fromEntries(Object.entries(suzgecSayilari(kayitlar, sutunlar, { ...durum, suzgec: {} }, sayilarSuzgecId, dil, p.eslesir, tohumlar, aramaMetniEtkin)).filter(([id]) => sabitListe.includes(id))) }
  const suzgecDegistir = (id: string, deger: string | null): void => {
    const yeni: Record<string, string> = { ...durum.suzgec }
    if (deger === null) delete yeni[id]
    else yeni[id] = deger
    onDurum({ ...durum, suzgec: yeni, sayfa: 1 })
  }
  // Araç çubuğu açılırları: aynı süzgeç durumu (`durum.suzgec`), ilk seçenek "Hepsi" (boş değer = süzgeç yok).
  const aracSuzgecleri: ListToolbarSuzgec[] = (p.aracSuzgecAyarlari ?? []).flatMap((a) => {
    const s = sutunlar.find((x) => x.id === a.sutun)
    const sayimli = sayilar[a.sutun] ?? []
    const liste = a.tohum === undefined ? sayimli : [...sayimli, ...a.tohum.filter((d) => !sayimli.some((x) => x.deger === d)).map((deger) => ({ deger, n: 0 }))]
    if (s === undefined || liste.length === 0) return []
    const etiket = s.suzgec?.etiket ?? ((d: string) => d)
    const hepsi = { deger: '', ad: a.hepsi(liste.reduce((t, x) => t + x.n, 0)) }
    const ogeler = liste.map((x) => ({ deger: x.deger, ad: a.oge(etiket(x.deger), x.n) }))
    return [
      {
        baslik: a.baslik,
        secenekler: a.hepsiYeri === 'son' ? [...ogeler, hepsi] : [hepsi, ...ogeler],
        secili: durum.suzgec[a.sutun] ?? '',
        onSec: (v: string) => suzgecDegistir(a.sutun, v === '' ? null : v),
      },
    ]
  })
  const suzgecBloklari: FilterRailBlok[] = acikSuzgec.flatMap((id) => {
    const s = sutunlar.find((x) => x.id === id)
    const liste = sayilar[id] ?? []
    if (s === undefined || liste.length === 0) return []
    const etiket = s.suzgec?.etiket ?? ((d: string) => d)
    const secili = durum.suzgec[id]
    return [
      {
        id,
        baslik: s.suzgec?.baslik ?? s.ad,
        ogeler: [
          { ad: M('isv.s-hepsi'), n: liste.reduce((t, x) => t + x.n, 0), secili: secili === undefined, onClick: () => suzgecDegistir(id, null) },
          ...liste.map((x) => ({ ad: etiket(x.deger), n: x.n, secili: secili === x.deger, onClick: () => suzgecDegistir(id, secili === x.deger ? null : x.deger) })),
        ],
      },
    ]
  })

  // Gruplama ve özet adayları ilk 2000 kayıttan, süzgeç sütunları zorunlu aday (LK-7, LB-11).
  const adaylar = grupIzinli || ozetIzinli ? grupAdaylari(kayitlar.slice(0, ADAY_KAYIT_SINIRI), sutunlar, acikSuzgec) : []
  const adAl = (id: string): string => sutunlar.find((x) => x.id === id)?.ad ?? id
  const ekBloklar: FilterRailBlok[] = []
  // TSR-304d (prototip Talepler): süzgeç sonucu boşken ray yalnız süzgeç blokları + İndir taşır; Görünüm ve Gruplama blokları çizilmez.
  if (adaylar.length > 0 && sonuc.suzulen.length > 0) {
    if (ozetIzinli) {
      ekBloklar.push({
        id: '__gorunum',
        baslik: M('t.gorunum'),
        ogeler: [
          { ad: M('t.liste'), secili: durum.ozet === null, onClick: () => onDurum({ ...durum, ozet: null, sayfa: 1 }) },
          { ad: M('liste.ozet-tablo'), secili: durum.ozet !== null, onClick: () => onDurum({ ...durum, grup: null, ozet: durum.ozet ?? { satir: adaylar[0] ?? null, sutun: null, olcu: OLCU_KAYIT_SAYISI }, sayfa: 1 }) },
        ],
      })
    }
    if (durum.ozet === null && grupIzinli) {
      ekBloklar.push({
        id: '__grupla',
        baslik: M('t.grupla'),
        ogeler: [
          { ad: M('t.gruplama-yok'), secili: durum.grup === null, onClick: () => onDurum({ ...durum, grup: null, sayfa: 1 }) },
          ...adaylar.map((id) => ({ ad: adAl(id), secili: durum.grup === id, onClick: () => onDurum({ ...durum, grup: durum.grup === id ? null : id, sayfa: 1 }) })),
        ],
      })
    }
    if (durum.ozet !== null) {
      const oz = durum.ozet
      ekBloklar.push({
        id: '__satir',
        baslik: M('ia.hl-satir'),
        ogeler: adaylar.map((id) => ({ ad: adAl(id), secili: oz.satir === id, onClick: () => onDurum({ ...durum, ozet: { ...oz, satir: id, sutun: oz.sutun === id ? null : oz.sutun } }) })),
      })
      ekBloklar.push({
        id: '__sutun',
        baslik: M('liste.ozet-sutun'),
        ogeler: [
          { ad: M('t.gruplama-yok'), secili: oz.sutun === null, onClick: () => onDurum({ ...durum, ozet: { ...oz, sutun: null } }) },
          ...adaylar.filter((id) => id !== oz.satir).map((id) => ({ ad: adAl(id), secili: oz.sutun === id, onClick: () => onDurum({ ...durum, ozet: { ...oz, sutun: id } }) })),
        ],
      })
      ekBloklar.push({
        id: '__olcu',
        baslik: M('ds.bk-k-olcu'),
        ogeler: [
          { ad: M('liste.ozet-n'), secili: oz.olcu === OLCU_KAYIT_SAYISI, onClick: () => onDurum({ ...durum, ozet: { ...oz, olcu: OLCU_KAYIT_SAYISI } }) },
          ...ozetOlculeri(sonuc.suzulen, sutunlar, dil).map((id) => ({ ad: adAl(id), secili: oz.olcu === id, onClick: () => onDurum({ ...durum, ozet: { ...oz, olcu: id } }) })),
        ],
      })
    }
  }

  const ozetSonucu = durum.ozet === null ? null : ozetle(sonuc.suzulen, sutunlar, durum.ozet, dil)
  const satirAdi = durum.ozet?.satir == null ? '' : adAl(durum.ozet.satir)
  const ozetGovdesi =
    durum.ozet === null ? undefined : ozetSonucu === null ? (
      <p>{M('liste.ozet-yok')}</p>
    ) : (
      <OzetTablosu ozet={ozetSonucu} satirAd={satirAdi} metin={metin} dil={dil} etiket={p.etiket} />
    )

  // LB-9: İndir bloğu, özet açıkken özet tablosunu, kapalıyken süzülmüş listeyi indirir.
  if (kapat.disaAktar === undefined && sonuc.n > 0) {
    const indir = (tur: 'csv' | 'xlsx'): void => {
      if (ozetSonucu !== null) {
        const o = ozetIndirimi(ozetSonucu, satirAdi, metin, dil)
        dosyaIndir(
          dosyaAdi(`${p.ad}-ozet`, tur),
          tur === 'csv' ? csvUret(o.sutunlar, o.kayitlar, dil) : excelUret(o.sutunlar, o.kayitlar, `${p.ad}-ozet`, dil),
          tur === 'csv' ? 'text/csv;charset=utf-8' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        )
      } else {
        listeyiIndir(tur, p.ad, sutunlar, sonuc.suzulen, dil)
      }
    }
    ekBloklar.push({
      id: '__indir',
      baslik: M('ds.belge-indir'),
      ogeler: [
        { ad: M('kh.csv'), onClick: () => indir('csv') },
        { ad: M('liste.excel'), onClick: () => indir('xlsx') },
      ],
    })
  }

  const gruplu = durum.grup === null ? undefined : { gruplar: gruplariDuzenle(grupla(sonuc.suzulen, sutunlar, durum.grup, dil), sutunlar, durum.grup) }

  return (
    <ListeCekirdegi
      {...p}
      durum={durum}
      onDurum={onDurum}
      satirlar={sonuc.gorunen}
      toplam={sonuc.n}
      sayfa={sonuc.sayfa}
      suzgecBloklari={suzgecBloklari}
      aracSuzgecleri={aracSuzgecleri.length === 0 ? undefined : aracSuzgecleri}
      ekBloklar={ekBloklar}
      tumKayitlar={sonuc.suzulen}
      gruplu={gruplu}
      ozetGovdesi={ozetGovdesi}
      tumu={tumu}
      aramaAlan={aramaAlan}
      onAramaAlan={(id) => {
        setAramaAlan(id)
        if (durum.sayfa !== 1) onDurum({ ...durum, sayfa: 1 })
      }}
    />
  )
}

function suzgecSutunlariBul<T>(p: IstemciListeProps<T>): readonly string[] {
  if (p.suzgecSutunlari !== undefined) return p.suzgecSutunlari
  const acik = p.sutunlar.filter((s) => s.suzgec !== undefined).map((s) => s.id)
  return acik.length > 0 ? acik : otoSuzgecSutunlari(p.kayitlar, p.sutunlar)
}
