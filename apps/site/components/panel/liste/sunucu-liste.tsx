'use client'

import { usePathname, useRouter } from 'next/navigation'
import { startTransition, useEffect, useRef, useState } from 'react'

import type { FilterRailBlok } from '@/components/ds/listing/FilterRail'
import type { ListToolbarSuzgec } from '@/components/ds/listing/ListToolbar'
import { adresiOku, adresiYaz } from '@/lib/panel/liste/adres'
import type { KimlikSonucu, ListeDurumu, SunucuSayfasi } from '@/lib/panel/liste/tipler'

import { ListeCekirdegi } from './cekirdek'
import { listeyiIndir } from './indir'
import type { ListeOrtak, SunucuDisaAktarSonucu, SunucuRayi, SunucuSeciliDisaAktar } from './tipler'

/**
 * SUNUCU kipi (şartname D-2): durum (arama, süzgeçler, sıralama, sayfa) ADRESTEDİR; veri sunucu bileşeninden sayfa başına gelir.
 * Bu bileşen veriyi ÇEKMEZ: çağıran sayfa `sayfaVerisi` (sayfa satırları + toplam) ve `sorgu` (sayfanın searchParams'ından üretilmiş
 * `lk-` sorgusu) verir; durum her çizimde `sorgu`'dan türetilir. Değişiklikte `router.replace` sunucuyu yeni parametrelerle yeniden çizdirir.
 * Gruplama ve özet bu kipte YOKTUR (bütün kayıtlar bellekte değil). Süzgeç seçenekleri ve sayıları sunucudan gelir (`suzgecSecenekleri`).
 * Sorgu parametreleri: `lib/panel/liste/sunucu.ts` (`sunucuSorgusu`) ve RPC `katalog_panel_model_liste` imzası. useSearchParams KULLANILMAZ.
 */
export interface SunucuListeProps<T> extends ListeOrtak<T> {
  sayfaVerisi: SunucuSayfasi<T>
  sorgu: string
  /** Sütun kimliği → seçenekler (kod, görünen ad, isteğe bağlı sayı). */
  suzgecSecenekleri?: Readonly<Record<string, ReadonlyArray<{ deger: string; ad?: string; n?: number }>>>
  /** Süzgeç bloğunda "Hepsi" öğesi seçeneklerin adetleri toplamını da yazar (prototip VHListe: Hepsi n); yalnız her seçenek adet bildirdiğinde. Varsayılan false (bugünkü). */
  suzgecHepsiSayili?: boolean
  /** Süzgeç bloğu başlıkları (varsayılan sütun adı). */
  suzgecBasliklari?: Readonly<Record<string, string>>
  /** Araç çubuğu süzgecinde "Hepsi" seçeneğinin yeri (sütun kimliği → `bas` ya da `son`); verilmeyen sütunda `bas` (bugünkü). Yalnız `suzgecYeri = 'arac'`. */
  suzgecHepsiYeri?: Readonly<Record<string, 'bas' | 'son'>>
  /**
   * Süzgeç rayında kalıbın kendi Görünüm (Liste · Özet tablo), Grupla ve İndir blokları (ALT-476; prototip PanelUrunIliski). Sunucu kipinde bütün kayıtlar bellekte olmadığından Özet tablo
   * ve gruplama öğeleri devre dışı "Henüz açık değil" gelir (arka uç yok); İndir yalnız `disaAktar` yuvası verilince etkindir ve İZ YAZILAMAZSA DOSYA VERİLMEZ (`SunucuDisaAktarSonucu`).
   * Verilmezse kalıp bu blokları üretmez (ekran kendi `ekBloklar`ını verir; Ürünler böyle).
   */
  ray?: SunucuRayi<T>
  /** Sol sütunda süzgeç bloklarından sonra çizilen ek bloklar (ör. arka ucu olmayan "Henüz açık değil" blokları). */
  ekBloklar?: FilterRailBlok[]
  /** Süzgeç seçeneklerinde seçilemeyen (bilgi satırı) değerler: seçilince hiçbir şey değişmez (ör. okunamayan seri listesi için "Henüz açık değil"). */
  secilemezDegerler?: readonly string[]
  /**
   * Araç çubuğu süzgeçlerinin son düzeni (yalnız `suzgecYeri = 'arac'`): `suzgecSecenekleri`nden üretilen süzgeçler kimliğiyle verilir; ekran
   * kendi süzgeçlerini (ör. ağaçtan Grup, Tür, Marka; verisi olmayan "Henüz açık değil" düğmeleri) ekleyip SIRAYI belirler. Verilmezse üretilenler olduğu gibi.
   */
  aracSuzgecDuzeni?: (uretilen: ReadonlyMap<string, ListToolbarSuzgec>) => ListToolbarSuzgec[]
  /**
   * "Süzgece uyan N satırın hepsini seç" (URN-435): o anki `lk-` sorgusuna uyan BÜTÜN satırların kimliğini döner (yalnız kimlik, satır verisi yok). Genellikle bir sunucu eylemidir:
   * kiracı ve yetki sunucuda çözülür, istemci kiracı vermez, `sorgu` sunucuda beyaz listeden geçer. Verilmezse düğme çıkmaz.
   */
  tumKimlikler?: (istek: { readonly sorgu: string }) => Promise<KimlikSonucu>
  /**
   * SEÇİLİ satırların iz yazan dışa aktarma yuvası (URN-435, ALT-476 kalıbı): seçili Excel/CSV düğmeleri seçili kimlikleri sunucu eylemine gönderir; dosya yalnız
   * `ok: true` + `iz: 'yazildi'` dönüşünden üretilir. Kiracı ve yetki sunucuda çözülür, seçim süzgeçle kesişmez. Verilmezse kaydı elde olmayan seçili satırda dışa aktarma çalışmaz.
   */
  seciliDisaAktar?: SunucuSeciliDisaAktar<T>
}

/** Sunucudan yanıt gelmezse bekleyen sorgu bu süre sonra bırakılır (başarısız istek durumda takılı kalmaz). */
const BEKLEYEN_SURE_MS = 8000

export function SunucuListe<T>(p: SunucuListeProps<T>) {
  const router = useRouter()
  const yol = usePathname()
  const M = (k: string): string => p.metin[k] ?? ''
  // Bekleyen sorgu: `router.replace` sunucudan yanıt gelene dek `p.sorgu` eski kalır. Yanıt gelmeden ikinci bir değişiklik eski
  // sorgudan kurulursa ilkini silerdi; bu yüzden gönderilmiş ama henüz yanıtlanmamış sorgu durumda tutulur ve sonraki değişiklik
  // onun ÜSTÜNE uygulanır (son durum kazanır, ilk değişiklik kaybolmaz). Bekleyen KESİN düşer: `p.sorgu` değiştiğinde (yanıt geldi;
  // sonradan aynı eski sorguya dönülse bile eski bekleyen dirilmez: S0 → A → S0) ve yanıt hiç gelmezse (istek başarısız) süre dolunca.
  const [bekleyen, setBekleyen] = useState<{ from: string; sorgu: string } | null>(null)
  const [gorulenSorgu, setGorulenSorgu] = useState(p.sorgu)
  if (gorulenSorgu !== p.sorgu) {
    setGorulenSorgu(p.sorgu)
    setBekleyen(null)
  }
  useEffect(() => {
    if (bekleyen === null) return undefined
    const t = window.setTimeout(() => setBekleyen(null), BEKLEYEN_SURE_MS)
    return () => window.clearTimeout(t)
  }, [bekleyen])
  const etkinSorgu = bekleyen !== null && bekleyen.from === p.sorgu ? bekleyen.sorgu : p.sorgu
  const durum: ListeDurumu = { ...adresiOku(etkinSorgu), grup: null, ozet: null }

  // Dışa aktarma (ALT-476, fail-closed): dosya YALNIZ yuvanın `ok: true` + `iz: 'yazildi'` dönüşünden üretilir. İzi yazan sunucu eylemidir (KVKK: iz yazılamazsa dosya yok);
  // kalıp başka her sonucu (`ok: false`, beklenmeyen şekil, fırlatılan hata, dosya üretiminin kendi hatası) dosyasız bir iletiye çevirir. Çift tıklama ikinci istek açmaz.
  const [indirMesaji, setIndirMesaji] = useState<string | null>(null)
  const [indiriyor, setIndiriyor] = useState(false)
  // Çift tıklama kilidi ref'tedir: durum güncellemesi bir sonraki çizime kadar eski kalır, aynı çizim içindeki ikinci tıklama `indiriyor`u hâlâ false görürdü.
  const indiriyorRef = useRef(false)
  const disaAktar = p.ray?.disaAktar
  const tumKimlikler = p.tumKimlikler
  const excelIndir = async (): Promise<void> => {
    if (disaAktar === undefined || indiriyorRef.current) return
    indiriyorRef.current = true
    setIndiriyor(true)
    setIndirMesaji(null)
    try {
      const sonuc: SunucuDisaAktarSonucu<T> = await disaAktar({ sorgu: etkinSorgu })
      if (typeof sonuc === 'object' && sonuc !== null && sonuc.ok === true && sonuc.iz === 'yazildi' && Array.isArray(sonuc.kayitlar)) {
        listeyiIndir('xlsx', p.ad, p.sutunlar, sonuc.kayitlar, p.dil)
      } else if (typeof sonuc === 'object' && sonuc !== null && sonuc.ok === false && sonuc.hata === 'yetkisiz') {
        setIndirMesaji(M('liste.yetkisiz'))
      } else if (typeof sonuc === 'object' && sonuc !== null && sonuc.ok === false && sonuc.hata === 'iz-yazilamadi') {
        setIndirMesaji(M('liste.indir-iz-yazilamadi') || M('liste.okunamadi'))
      } else if (typeof sonuc === 'object' && sonuc !== null && sonuc.ok === false && sonuc.hata === 'cok-istek') {
        setIndirMesaji(M('liste.cok-istek') || M('liste.indir-yapilamadi') || M('liste.okunamadi'))
      } else {
        setIndirMesaji(M('liste.indir-yapilamadi') || M('liste.okunamadi'))
      }
    } catch {
      setIndirMesaji(M('liste.indir-yapilamadi') || M('liste.okunamadi'))
    } finally {
      indiriyorRef.current = false
      setIndiriyor(false)
    }
  }
  const rayBloklari: FilterRailBlok[] =
    p.ray === undefined
      ? []
      : [
          {
            id: '__gorunum',
            baslik: M('t.gorunum'),
            ogeler: [
              { ad: M('t.liste'), secili: true },
              { ad: M('liste.ozet-tablo'), disabled: true, ipucu: p.ray.henuzAcik },
            ],
          },
          ...((p.ray.grupAdaylari?.length ?? 0) === 0
            ? []
            : [
                {
                  id: '__grupla',
                  baslik: M('t.grupla'),
                  ogeler: [{ ad: M('t.gruplama-yok'), secili: true }, ...(p.ray.grupAdaylari ?? []).map((a) => ({ ad: a.ad, disabled: true, ipucu: p.ray?.henuzAcik }))],
                },
              ]),
          {
            id: '__indir',
            baslik: M('ds.belge-indir'),
            ogeler: [
              disaAktar === undefined
                ? { ad: M('liste.excel'), disabled: true, ipucu: p.ray.henuzAcik }
                : { ad: M('liste.excel'), disabled: indiriyor || p.sayfaVerisi.toplam === 0 || undefined, onClick: () => void excelIndir() },
            ],
          },
        ]

  const onDurum = (yeni: ListeDurumu): void => {
    const qs = adresiYaz(etkinSorgu, { ...yeni, grup: null, ozet: null })
    setBekleyen({ from: p.sorgu, sorgu: qs })
    startTransition(() => router.replace(qs === '' ? yol : `${yol}?${qs}`, { scroll: false }))
  }

  const suzgecBloklari: FilterRailBlok[] = Object.entries(p.suzgecSecenekleri ?? {}).flatMap(([id, secenekler]) => {
    if (secenekler.length === 0) return []
    const secili = durum.suzgec[id]
    const degistir = (deger: string | null): void => {
      if (deger !== null && p.secilemezDegerler?.includes(deger) === true) return
      const yeni: Record<string, string> = { ...durum.suzgec }
      if (deger === null) delete yeni[id]
      else yeni[id] = deger
      onDurum({ ...durum, suzgec: yeni, sayfa: 1 })
    }
    return [
      {
        id,
        baslik: p.suzgecBasliklari?.[id] ?? p.sutunlar.find((s) => s.id === id)?.ad ?? id,
        ogeler: [
          {
            ad: M('isv.s-hepsi'),
            ...(p.suzgecHepsiSayili === true && secenekler.every((o) => typeof o.n === 'number') ? { n: secenekler.reduce((t, o) => t + (o.n ?? 0), 0) } : {}),
            secili: secili === undefined,
            onClick: () => degistir(null),
          },
          ...secenekler.map((o) => ({ ad: o.ad ?? o.deger, n: o.n, secili: secili === o.deger, onClick: () => degistir(secili === o.deger ? null : o.deger) })),
        ],
      },
    ]
  })

  // Araç çubuğu kipi (AS-8): aynı seçenekler araç çubuğunda süzgeç düğmesi olur; sol blok çizilmez.
  const uretilenAracSuzgecleri = new Map<string, ListToolbarSuzgec>(
    p.suzgecYeri !== 'arac'
      ? []
      : Object.entries(p.suzgecSecenekleri ?? {}).flatMap(([id, secenekler]): Array<[string, ListToolbarSuzgec]> => {
          if (secenekler.length === 0) return []
          const secili = durum.suzgec[id]
          const hepsi = { deger: '', ad: M('isv.s-hepsi') }
          const ogeler = secenekler.map((o) => ({ deger: o.deger, ad: o.ad ?? o.deger }))
          return [
            [
              id,
              {
                baslik: p.suzgecBasliklari?.[id] ?? p.sutunlar.find((s) => s.id === id)?.ad ?? id,
                secenekler: p.suzgecHepsiYeri?.[id] === 'son' ? [...ogeler, hepsi] : [hepsi, ...ogeler],
                secili: secili ?? '',
                onSec: (v: string) => {
                  if (p.secilemezDegerler?.includes(v) === true) return
                  const yeni: Record<string, string> = { ...durum.suzgec }
                  if (v === '') delete yeni[id]
                  else yeni[id] = v
                  onDurum({ ...durum, suzgec: yeni, sayfa: 1 })
                },
              },
            ],
          ]
        }),
  )
  const aracSuzgecleri: ListToolbarSuzgec[] | undefined =
    p.suzgecYeri !== 'arac' ? undefined : p.aracSuzgecDuzeni === undefined ? [...uretilenAracSuzgecleri.values()] : p.aracSuzgecDuzeni(uretilenAracSuzgecleri)

  return (
    <ListeCekirdegi
      {...p}
      kapat={{
        gruplama: 'Sunucu kipinde bütün kayıtlar bellekte değil (D-2)',
        ozet: 'Sunucu kipinde bütün kayıtlar bellekte değil (D-2)',
        // Dışa aktarma kapısı (ALT-476, fail-closed, URN-435): sunucu kipinde dosya YALNIZ iz yazan yuvadan çıkar. Seçili satırların toplu CSV/Excel düğmeleri bu kapıyı atlayıp
        // tarayıcıdaki satırlardan dosya üretirdi (iz yok, KVKK; "seçim kalır" kuralı seçimi sayfalar arası büyütür); bu yüzden seçili dışa aktarma yuvası (`seciliDisaAktar`)
        // verilmemişse (ray olsun olmasın) VARSAYILAN KAPALIDIR.
        ...(p.seciliDisaAktar === undefined ? { disaAktar: 'Sunucu kipinde dosya yalnız iz yazan dışa aktarma yuvasından verilir (ALT-476); bu ekranda yuva yok' } : {}),
        ...p.kapat,
      }}
      durum={durum}
      onDurum={onDurum}
      satirlar={p.sayfaVerisi.satirlar}
      toplam={p.sayfaVerisi.toplam}
      sayfa={p.sayfaVerisi.sayfa}
      suzgecBloklari={p.suzgecYeri === 'arac' ? [] : suzgecBloklari}
      aracSuzgecleri={aracSuzgecleri}
      tumKimlikleriYukle={tumKimlikler === undefined ? undefined : () => tumKimlikler({ sorgu: etkinSorgu })}
      ekBloklar={[...rayBloklari, ...(p.ekBloklar ?? [])]}
      ust={
        indirMesaji === null ? (
          p.ust
        ) : (
          <>
            {p.ust}
            <p role="alert">{indirMesaji}</p>
          </>
        )
      }
    />
  )
}
