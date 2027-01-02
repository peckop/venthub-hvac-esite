'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState, useSyncExternalStore } from 'react'

import { SelectField } from '@/components/ds/form/SelectField'
import { type FilterRailBlok } from '@/components/ds/listing/FilterRail'
import { ListToolbar } from '@/components/ds/listing/ListToolbar'
import { Panel } from '@/components/ds/surface/Panel'
import { type ListeEylemi, type ListeSutunu, IstemciListe } from '@/components/panel/liste'
import { dosyaIndir } from '@/components/panel/liste/indir'
import type { DisaAktarSonucu } from '@/lib/panel/kullanicilar/disa-aktar'
import type { ListeDili } from '@/lib/panel/liste/sayi'
import type { TopluSonuc } from '@/lib/panel/liste/secim'
import type { KullaniciSonucu, TopluSonucu } from '@/lib/panel/kullanicilar/yazma'

import { kullaniciHataMetni } from './rol-degistir'
import { RolPaneli } from './rol-paneli'
import type { KullaniciListesiMetni, KullaniciSatiri } from './toplu-rol'

/**
 * Kullanıcılar MASAÜSTÜ tablosu (STS-135): ortak liste kalıbının (`IstemciListe`) tablo, arama, sıralama, satıra tıkla hızlı bakış ve çoklu seçim özellikleriyle çizilir
 * (prototip `kullanicilar-mantik.js:18`: Kullanıcı · Rol · Durum · Son giriş). Her genişlikte tek bileşen çizilir; `toplu-rol.tsx` yalnız boş durumu ve bu tabloyu bağlar.
 *
 * Prototip düzeni (PanelKullanicilar.dc.html, `VHListe.sar`): arama satırı yok; seçim kutusu sütunu var; sol rayda Durum · Görünüm · Grupla · İndir; durum şeridi
 * "{n} etkin". Hesap kapatma işlevi olmadığından okunan her personel etkindir (Durum sütunu "Etkin"); son giriş okunmaz ("–").
 *
 * YAZMA YOLU YENİ DEĞİLDİR: tek rol `RolDegistir` (mevcut form ve sunucu eylemi, hızlı bakış çekmecesinde); yetki kapısı, son sahip kuralı ve kendi rolünü değiştirememe
 * SUNUCU eyleminde ve veritabanındadır. Toplu rol kodu yerinde durur ama toplu menüde YOKTUR (bu dilimde açık değil); toplu menünün prototip öğeleri (Dışa aktar, Excel)
 * izli bir seçili-kayıt yolu olmadığından "Henüz açık değil" der.
 *
 * KVKK: kalıbın tarayıcıda dosya üreten dışa aktarma menüsü kapalıdır (`kapat.disaAktar`): `admin_audit_log` izini atlatırdı. Rayın İndir bloğu dosyayı SUNUCU
 * eylemiyle alır (önce iz yazılır, iz yoksa dosya yok; ilk hücre formül koruması `csv.ts`'te); eylem verilmezse (ölçüm yolu) öğe devre dışıdır ve hiçbir çağrı yapılmaz.
 * Arama kutusu prototipte yoktur (`kapat.arama`); kalıbın Kayıtlı görünümler bloğu `ListToolbar.gorunumKayit` deposundan gelir.
 */

export interface KullaniciTablosuProps {
  satirlar: readonly KullaniciSatiri[]
  secenekler: readonly { deger: string; ad: string }[]
  metin: KullaniciListesiMetni
  /** Kalıp ve DS sözcükleri (sunucuda `tabloMetniDilden`). */
  tabloMetni: Readonly<Record<string, string>>
  dil: ListeDili
  topluSinir: number
  rolEylemi?: (hedefId: string, yeniRol: string) => Promise<KullaniciSonucu>
  topluEylemi?: (hedefIdler: string[], yeniRol: string) => Promise<TopluSonucu>
  /** Denetim izli dışa aktarma sunucu eylemleri (sayfaya bağlı). Rayda prototipteki gibi yalnız Excel öğesi vardır; CSV eylemi bu tabloda kullanılmaz. VERİLMEZSE (ölçüm yolu) İndir öğesi devre dışıdır. */
  csvEylemi?: (dil: string) => Promise<DisaAktarSonucu>
  excelEylemi?: (dil: string, suzgec?: string) => Promise<DisaAktarSonucu>
  /** Alt durum şeridi yazısı ("{n} etkin"); telefonda alt yazının altına kabuk taşır. */
  durumMetni: string
}

const EXCEL_TURU = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
/** Durum süzgeci kodu: hesap kapatma işlevi olmadığından okunan her personel etkindir. */
const ETKIN = 'etkin'
/** Süresi dolmuş davetli satırın durum kodu (yalnız ölçüm örneğinde; `govde.tsx`). Kod sırası `etkin` < `sure-doldu`: ray prototip sırasını (Etkin, Süresi doldu) verir. */
const SURE_DOLDU = 'sure-doldu'

/** Kayıtlı görünüm deposu (DS `ListToolbar.gorunumKayit`) değişince `vh-gorunum` olayı gelir; blok bu olayla yenilenir. */
const gorunumAbone = (f: () => void): (() => void) => {
  window.addEventListener('vh-gorunum', f)
  return () => window.removeEventListener('vh-gorunum', f)
}

/** Verisi okunamayan hücre (durum ve son giriş sitede yoktur). */
const VERISIZ = '—'

const doldur = (sablon: string, degerler: Readonly<Record<string, string | number>>): string => {
  let s = sablon
  for (const [k, v] of Object.entries(degerler)) s = s.split(`{${k}}`).join(String(v))
  return s
}

interface Bekleyen {
  readonly kayitlar: readonly KullaniciSatiri[]
  readonly coz: (sonuc: TopluSonuc | undefined) => void
}

interface Ozet {
  readonly basarili: number
  readonly basarisiz: number
  readonly hatalar: readonly { id: string; kod: string }[]
}

export function KullaniciTablosu({ satirlar, secenekler, metin, tabloMetni, dil, topluSinir, rolEylemi, topluEylemi, excelEylemi, durumMetni }: KullaniciTablosuProps) {
  const router = useRouter()
  const [rol, setRol] = useState(secenekler[0]?.deger ?? '')
  const [bekleyen, setBekleyen] = useState<Bekleyen | null>(null)
  const [bekliyor, setBekliyor] = useState(false)
  const [hata, setHata] = useState<string | null>(null)
  const [ozet, setOzet] = useState<Ozet | null>(null)
  // "Rolü değiştir" çekmecesinin hedefi (kullanıcı kimliği); null: kapalı. Prototipte ad bağlantısı, satır menüsü ve hızlı bakışın ana eylemi bunu açar.
  const [rolHedefi, setRolHedefi] = useState<string | null>(null)
  // Çift tıklama koruması: state güncellenmeden gelen ikinci çağrıyı eşzamanlı ref keser.
  const surer = useRef(false)
  const [indirBekliyor, setIndirBekliyor] = useState(false)
  const [indirIleti, setIndirIleti] = useState<{ tur: 'durum' | 'uyari'; metin: string } | null>(null)
  const indirSurer = useRef(false)
  // Sunucu ve ilk istemci çizimi `[]` görür (hydration uyuşmaz olmaz); depo istemcide okunur.
  const kayitliHam = useSyncExternalStore(gorunumAbone, ListToolbar.gorunumKayit.ham, () => '[]')

  const kim = (s: KullaniciSatiri): string => s.ad ?? s.eposta ?? '—'
  const adBul = (id: string): string => {
    const s = satirlar.find((x) => x.id === id)
    return s === undefined ? '—' : kim(s)
  }
  const rolAdiBul = (kod: string): string => secenekler.find((s) => s.deger === kod)?.ad ?? kod
  const durumAdi = (kod: string): string => (kod === SURE_DOLDU ? metin.sureDoldu : metin.etkin)

  const sutunlar: ListeSutunu<KullaniciSatiri>[] = [
    {
      id: 'kim',
      ad: metin.kimSutunu,
      esnek: true,
      metin: (s) => `${kim(s)} ${s.eposta ?? ''}`.trim(),
      siraAnahtar: (s) => kim(s).toLocaleLowerCase(dil),
      // Prototip (mantik:21): ana `ad · siz`; alt satır e-posta YALNIZ ad varken (adı olmayanda e-posta zaten ana satırdır). Prototipte ad teal ve tıklanır: ilk hücre düğmesi
      // `onSatir` = `rolAc_` (kullanicilar-mantik.js:17-18; DS bundle `hucre(h, ana, id)` 26233), yani "Rolü değiştir" çekmecesini AÇAR (hızlı bakışı değil; hızlı bakış satırın başka
      // yerine tek tıktır). Rolü değiştirilemeyen satırda (kendisi, firma sahibi) çekmece anlamsızdır: ad hızlı bakışı açar (orada "değiştirilemez" açıklaması var).
      hucre: (s, ac) => ({ baglanti: { ad: s.ben ? `${kim(s)} · ${metin.ben}` : kim(s), alt: s.ad !== null && s.eposta !== null ? s.eposta : undefined, onClick: s.degistirilebilir ? () => setRolHedefi(s.id) : ac, altDugmede: true, vurgu: 'duz' } }),
    },
    // Prototip (mantik:20): Rol düz metindir (rozet yok). Sol rayda Rol bloğu YOKTUR: prototip süzgeci Durum'dur.
    { id: 'rol', ad: metin.rolSutunu, genislik: 'var(--sutun-rozet)', metin: (s) => s.rolAdi, hucre: (s) => s.rolAdi },
    // Durum (prototip mantik:20): rozet "Etkin" (nesnel). Hesap kapatma işlevi olmadığından okunan her personel etkindir (özet kartı da öyle sayar); Durum sol rayın süzgecidir.
    // Süresi dolmuş davetin e-postasıyla eşleşen satır (yalnız ölçüm örneği) "Süresi doldu" rozetidir (soluk, davet tablosundaki gibi); öteki satırlar Etkin. Sol ray her iki değeri sayar (prototip: Hepsi · Etkin · Süresi doldu).
    { id: 'durum', ad: metin.durumSutunu, genislik: 'var(--sutun-rozet)', metin: (s) => durumAdi(s.durum), suzgecDeger: (s) => s.durum, suzgec: { baslik: metin.durumSutunu, etiket: durumAdi }, hucre: (s) => ({ rozetler: [{ ad: durumAdi(s.durum), sinif: s.durum === 'etkin' ? 'nesnel' : 'soluk' }] }) },
    // Son giriş auth tarafında tutulur ve bu ekranda okunmaz: okunamayan hücre "—". Prototip kartı Rol · Durum · Son giriş üçlüsünü HEP yazar (veri yoksa "–"); DataTable kartı
    // `tanimsiz` ve düz "—" hücreyi gizler, bu yüzden değer yazı hücresi olarak verilir (kartta "Son giriş: —" görünür).
    { id: 'son', ad: metin.sonSutunu, genislik: 'var(--sutun-orta)', metin: () => VERISIZ, hucre: () => ({ ana: VERISIZ }) },
  ]
  /** Denetim izli indirme: sunucu eylemi ÖNCE iz yazar, iz yazılamazsa dosya vermez; istemci yalnız iner. */
  const excelIste = async (suzgec: string | null): Promise<void> => {
    if (indirSurer.current || excelEylemi === undefined) return
    indirSurer.current = true
    setIndirBekliyor(true)
    setIndirIleti(null)
    try {
      // Prototip: İndir ekrandaki SÜZÜLMÜŞ listeyi verir. Süzgeç yoksa ikinci argüman hiç gitmez (sunucu tüm listeyi verir); varsa yalnız KOD gider, sunucu doğrular.
      const sonuc = suzgec === null ? await excelEylemi(dil) : await excelEylemi(dil, suzgec)
      if (!sonuc.ok) {
        setIndirIleti({ tur: 'uyari', metin: sonuc.hata.kod === 'iz-yazilamadi' ? metin.csvHataIz : sonuc.hata.kod === 'yetkisiz' ? metin.hata.yetkisiz : sonuc.hata.kod === 'cok-istek' ? (tabloMetni['liste.cok-istek'] ?? metin.csvHata) : metin.csvHata })
        return
      }
      dosyaIndir(sonuc.dosyaAdi, Uint8Array.from(atob(sonuc.icerik), (k) => k.charCodeAt(0)), EXCEL_TURU)
      setIndirIleti({ tur: 'durum', metin: doldur(sonuc.kesildi ? `${metin.csvIndi} ${metin.csvKesildi}` : metin.csvIndi, { n: sonuc.satir }) })
    } catch {
      setIndirIleti({ tur: 'uyari', metin: metin.csvHata })
    } finally {
      indirSurer.current = false
      setIndirBekliyor(false)
    }
  }
  /**
   * Süzgeç rayı blokları (prototip `liste-kalip.js`: Kayıtlı görünümler önce, kalıbın blokları: Durum · Görünüm · Grupla, İndir sonda). Kayıtlı görünüm yoksa blok çizilmez;
   * adres sorgusu yalnız durum süzgecini taşır (kişisel veri saklanmaz). İndir: "Listeyi Excel'e indir"; kayıt varsa çizilir, eylem verilmediyse (ölçüm yolu) devre dışıdır.
   */
  const rayDuzeni = (varsayilan: FilterRailBlok[]): FilterRailBlok[] => {
    const depo = ListToolbar.gorunumKayit
    const kayitli = depo.coz(kayitliHam)
    const sorgu = kayitli.length === 0 ? '' : depo.sorgu()
    const baslangic: FilterRailBlok[] =
      kayitli.length === 0
        ? []
        : [
            {
              id: '__kayitli',
              baslik: tabloMetni['tk.tt-gorunumler'] ?? '',
              ogeler: kayitli.map((g) => ({
                id: `k:${g.id}`,
                ad: `\u2605 ${g.ad}`,
                secili: sorgu === g.q,
                onClick: () => depo.ac(g),
                sil: { etiket: `${tabloMetni['lt.gorunum-sil'] ?? ''}: ${g.ad}`, onClick: () => depo.sil(g.id) },
              })),
            },
          ]
    // Ekrandaki Durum süzgeci: kalıbın Durum bloğunda "Hepsi" dışındaki seçili öğenin KODU (öğe adından çözülür); İndir bu KODU sunucuya taşır. Sunucu yalnız `etkin` kodunu tanır:
    // `sure-doldu` yalnız davet örneği olan ölçüm yolunda çıkar ve orada indirme zaten kapalıdır; üretimde böyle satır yoktur.
    const durumBlogu = varsayilan.find((b) => b.id === 'durum')
    const secili = durumBlogu?.ogeler?.find((o, i) => i > 0 && o.secili === true)
    const suzgec = secili === undefined ? null : secili.ad === metin.sureDoldu ? SURE_DOLDU : ETKIN
    const indir: FilterRailBlok[] =
      satirlar.length === 0
        ? []
        : [
            {
              id: '__indir',
              baslik: tabloMetni['ds.belge-indir'] ?? '',
              ogeler: [{ ad: tabloMetni['liste.excel'] ?? '', disabled: indirBekliyor || excelEylemi === undefined, ipucu: excelEylemi === undefined ? metin.henuzAcik : undefined, onClick: () => void excelIste(suzgec) }],
            },
          ]
    // Grupla: prototipte aday öğeler görünür ama işlevi bu dilimde yok; "Gruplama yok" (seçili durum) kalır, adaylar devre dışı "Henüz açık değil" der (tıklanabilir görünen her öğenin işlevi vardır).
    const duzenli = varsayilan.map((b) => (b.id === '__grupla' ? { ...b, ogeler: (b.ogeler ?? []).map((o, i) => (i === 0 ? o : { ad: o.ad, secili: o.secili, disabled: true, ipucu: metin.henuzAcik })) } : b))
    return [...baslangic, ...duzenli, ...indir]
  }

  const kapaliEylem = (ad: string, tehlike = false): ListeEylemi => ({ ad: `${ad} (${metin.henuzAcik})`, disabled: true, tehlike })

  /** Toplu rol: yalnız DEĞİŞTİRİLEBİLİR satırlar eyleme gider (aynı sunucu eylemi, aynı yetki kapısı); öteki satırlar nedeniyle başarısız sayılır. */
  const uygula = async (b: Bekleyen): Promise<void> => {
    if (surer.current || topluEylemi === undefined) return
    surer.current = true
    setBekliyor(true)
    setHata(null)
    try {
      const gidecek = b.kayitlar.filter((s) => s.degistirilebilir)
      const engelli = b.kayitlar.filter((s) => !s.degistirilebilir).map((s) => ({ id: s.id, kod: s.ben ? 'kendi-rol' : 'sahip' }))
      const sonuc = gidecek.length === 0 ? null : await topluEylemi(gidecek.map((s) => s.id), rol)
      if (sonuc !== null && !sonuc.ok) {
        setHata(kullaniciHataMetni(sonuc.hata.kod, metin.hata))
        return
      }
      const hatalar = [...engelli, ...(sonuc === null ? [] : sonuc.hatalar)]
      setBekleyen(null)
      setOzet({ basarili: sonuc === null ? 0 : sonuc.basarili, basarisiz: hatalar.length, hatalar })
      b.coz({ basarili: sonuc === null ? [] : gidecek.map((s) => s.id).filter((id) => !hatalar.some((h) => h.id === id)), hatali: hatalar.map((h) => h.id) })
      router.refresh()
    } catch {
      setHata(metin.hata.ag)
      // Sıralı yazımın ortasında bağlantı kopmuş olabilir: sunucudaki gerçek roller yeniden okunur.
      router.refresh()
    } finally {
      surer.current = false
      setBekliyor(false)
    }
  }

  const vazgec = (): void => {
    if (surer.current || bekleyen === null) return
    bekleyen.coz(undefined)
    setBekleyen(null)
    setHata(null)
  }

  // Çekmece yalnız değiştirilebilir satır için çizilir (gösterim; yetkiyi sunucu eylemi denetler). Satır listeden düşmüşse (süzgeç/yenileme) çekmece de kapanır.
  const rolSatiri = rolHedefi === null ? undefined : satirlar.find((x) => x.id === rolHedefi && x.degistirilebilir)
  const secimSayisi = bekleyen?.kayitlar.length ?? 0
  const sinirAsildi = secimSayisi > topluSinir

  return (
    <>
      {/* İndirme iletisi LİSTENİN ÜSTÜNDE: listenin yapışkan durum şeridi (`durumYeri="baslik"`) altındaki içeriğin üstüne biner ve iletiyi yarım keserdi (URN-438 ölçümü, 1366). */}
      {indirIleti === null ? null : (
        <p data-indir-ileti="" role={indirIleti.tur === 'uyari' ? 'alert' : 'status'} style={{ margin: 0 }}>
          {indirIleti.metin}
        </p>
      )}

      <IstemciListe<KullaniciSatiri>
        // Prototip kaynağı ölçülemedi (Kullanıcılar için urunler-mantik benzeri bir `yaz` bulunamadı); liste-kalip.js ortak kuralı varsayıldı: OPS karar verene dek 'kal'.
        secimKurali="kal"
        ad="kullanicilar"
        etiket={metin.listeEtiketi}
        sutunAnahtar="ku-liste"
        sutunlar={sutunlar}
        kimlik={(s) => s.id}
        kayitlar={satirlar}
        metin={tabloMetni}
        dil={dil}
        suzgecSutunlari={['durum']}
        aramaAdreste={false}
        // Varsayılan sıralama YOK: prototipte açılışta sıralama oku görünmez. Satırlar sunucuda ada göre sıralı gelir (`adaGoreSirala`); başlığa basınca sıralama yine çalışır.
        // Prototipte durum şeridi vardır ("{n} etkin"); telefonda kabuk bunu alt yazının altına taşır.
        durumMetni={durumMetni}
        durumYeri="baslik"
        // TSR-304b (prototip Kullanıcılar): araç satırı süzgeç rayının yanında, Görünüm kaydet yok. Telefonda sayı yazısı VAR: PanelKullanicilar.dc.html 375'te alt yazının
        // altında "3 etkin · 0 davet bekliyor" der (yan yana bakış 12-27, DOM: span x16 y243); bu yüzden `telefonSayi="yok"` verilmez, `durumYeri="baslik"` yeter.
        panelYerlesimi="rail-yanda"
        sutunSagda
        sutunTelefonda
        sutunKartta
        durumKabukta
        durumSagda
        // TSR-307: şerit akışa yükseklik katmaz (prototipte şerit main dışında; akış aralığı 20 + şerit 32 − main alt dolgusu 40 = +12 px sayfa boyu farkı, Tasarım ölçümü 1366/1351).
        durumYerTutmaz
        gorunumKaydet={false}
        suzgecBlokDuzeni={rayDuzeni}
        kapat={{
          disaAktar: 'Kalıbın tarayıcı menüsü dosyayı istemcide üretir ve admin_audit_log izini atlatırdı; İndir bloğu (rayda) sunucu eylemiyle iz yazarak indirir.',
          gorunum: 'Prototipte bu listede Tablo/Kart anahtarı yok (liste-kalip.js GORUNUM: kullanıcılar için yalnız tablo); telefonda kart kalıpça gelir.',
          arama: 'Prototipte bu listede arama satırı yok (PanelKullanicilar.dc.html: yalnız Sütunlar düğmesi).',
        }}
        satirEylemleri={(s) => [
          // Prototip (mantik:21): satır menüsünün ilk eylemi `rolAc_`, yani çekmeceyi açar (hızlı bakışı değil).
          { ad: metin.rolDegistirAd, onClick: () => setRolHedefi(s.id), disabled: !s.degistirilebilir },
          kapaliEylem(metin.kapaliEylemler.sube),
          kapaliEylem(metin.kapaliEylemler.limit),
          kapaliEylem(metin.kapaliEylemler.pasif),
          kapaliEylem(metin.kapaliEylemler.kaldir, true),
        ]}
        // Toplu menü prototipteki gibidir (Dışa aktar, Excel). Seçili kayıtları izle dışa aktaran bir yol yok (sunucu eylemi bütün listeyi verir) ve tarayıcıda dosya
        // üretimi iz yazmaz: ikisi de "Henüz açık değil". Toplu rol bu dilimde menüde YOKTUR (`toplu`/`uygula` kodu yerinde, bağlı değil).
        topluEylemler={[
          { ad: `${tabloMetni['dt.disa-aktar'] ?? ''} (${metin.henuzAcik})`, disabled: true, onClick: () => undefined },
          { ad: `${tabloMetni['liste.excel-secili'] ?? ''} (${metin.henuzAcik})`, disabled: true, onClick: () => undefined },
        ]}
        bakis={(s) => ({
          baslik: kim(s),
          // Prototip alt satırı "rol · durum": durum verisi yok, yalnız rol yazılır.
          alt: s.rolAdi,
          ozet: [
            [metin.rolSutunu, s.rolAdi],
            [metin.bakis.eposta, s.eposta ?? '—'],
            [metin.bakis.onay, s.bakis.onay],
            [metin.bakis.maliyet, s.bakis.maliyet],
          ],
          eylemler: [
            { ad: metin.rolDegistirAd, ana: true, disabled: !s.degistirilebilir, onClick: () => setRolHedefi(s.id) },
            { ad: `${metin.kapaliEylemler.sube} (${metin.henuzAcik})`, disabled: true },
            // Prototip (HTML script): hızlı bakışta ilk üç tehlikesiz, onaysız satır eylemi (Rolü değiştir, Şubeye ata, Kişisel limit).
            { ad: `${metin.kapaliEylemler.limit} (${metin.henuzAcik})`, disabled: true },
          ],
          govde: (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
              {/* "Modül yetkileri" bölümü: DS RecordPeek `bolumler`ının işaretiyle AYNI (vh-onz-*, tablo.css). Kalıp `ListeBakisi`nde `bolumler` yuvası yok (rapor), bu yüzden gövdede. */}
              <section data-modul-yetkileri="" className="vh-onz-bolum" aria-label={metin.bakis.kapsam}>
                <h3 className="vh-onz-baslik">{metin.bakis.kapsam}</h3>
                {s.bakis.moduller === null ? (
                  <p style={{ margin: 0 }}>{metin.henuzAcik}</p>
                ) : (
                  s.bakis.moduller.map((m) => (
                    <div key={m.ad} className="vh-onz-satir">
                      <span title={m.ad}>{m.ad}</span>
                      <strong>{m.deger}</strong>
                    </div>
                  ))
                )}
              </section>
              {/* Prototip hızlı bakışı rol formu taşımaz (ana eylem "Rolü değiştir" çekmeceyi açar); rolü değiştirilemeyen satırda neden yazılır. */}
              {s.degistirilebilir ? null : <p style={{ margin: 0 }}>{metin.secKapali}</p>}
            </div>
          ),
        })}
      />

      {rolSatiri === undefined ? null : (
        <RolPaneli key={`${rolSatiri.id}:${rolSatiri.rol}`} uyeId={rolSatiri.id} mevcutRol={rolSatiri.rol} kisi={rolSatiri.ad !== null && rolSatiri.eposta !== null ? `${rolSatiri.ad} · ${rolSatiri.eposta}` : kim(rolSatiri)} secenekler={secenekler} metin={metin.rolPaneli} panelMetni={tabloMetni} eylem={rolEylemi} onKapat={() => setRolHedefi(null)} />
      )}

      {ozet === null ? null : (
        <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
          <p style={{ margin: 0, fontWeight: 600 }}>{doldur(metin.topluOzet, { n: ozet.basarili, m: ozet.basarisiz })}</p>
          {ozet.hatalar.length === 0 ? null : (
            <>
              <p style={{ margin: 0 }}>{metin.topluHatali}</p>
              <ul style={{ margin: 0, paddingLeft: 'var(--bosluk-16)' }}>
                {ozet.hatalar.map((h) => (
                  <li key={h.id} data-hata-kimlik={h.id}>
                    {adBul(h.id)}: {kullaniciHataMetni(h.kod, metin.hata)}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      <Panel
        acik={bekleyen !== null}
        genislik={440}
        sorma
        onKapat={vazgec}
        baslik={metin.topluUygula}
        hata={bekleyen !== null && hata !== null ? hata : undefined}
        eylemler={{
          ana: { ad: metin.onayla, onClick: () => { if (bekleyen !== null) void uygula(bekleyen) }, disabled: bekliyor || sinirAsildi || rol === '' },
          ikincil: { ad: metin.vazgec, onClick: vazgec },
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
          <SelectField baslik={metin.topluRol} secenekler={secenekler.map((s) => ({ deger: s.deger, ad: s.ad }))} secili={rol} onSec={(d) => setRol(String(d))} />
          {sinirAsildi ? (
            <p role="status" style={{ margin: 0 }}>
              {doldur(metin.topluSinir, { n: topluSinir })}
            </p>
          ) : null}
          <p style={{ margin: 0 }}>{doldur(metin.topluOnay, { n: secimSayisi, r: rolAdiBul(rol) })}</p>
        </div>
      </Panel>
    </>
  )
}
