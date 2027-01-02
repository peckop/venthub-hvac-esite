'use client'

import { useRouter } from 'next/navigation'

import { Button } from '@/components/ds/button/Button'
import { ListeBosKart } from '@/components/panel/liste'
import type { DisaAktarSonucu } from '@/lib/panel/kullanicilar/disa-aktar'
import type { KullaniciSonucu, TopluSonucu } from '@/lib/panel/kullanicilar/yazma'

import { KullaniciTablosu } from './kullanici-tablosu'
import type { HataMetinleri } from './rol-degistir'
import type { RolPaneliMetni } from './rol-paneli'

/**
 * Kullanıcı listesi (istemci kabuğu; STS-126, STS-135). Veriyi çekmez ve kimliği çözmez: satırlar düz veridir (id, ad, e-posta, rol kodu, hazır rol adı, hazır tarih,
 * `degistirilebilir`); eylemler sunucu eylemidir ve YETKİYİ ORADA denetler (bu bileşen yalnız gösterimdir). Liste tek yoldan çizilir (`kullanici-tablosu.tsx`):
 * ortak liste kalıbı masaüstünde tablo, telefonda kart verir (prototip: kartta onay kutusu ve satır içi rol formu yok; rol değiştirme satırın ⋯ menüsündedir).
 * Excel, prototipteki gibi sol süzgeç rayının "İndir" bloğundadır (`kullanici-tablosu.tsx`); dosyayı sunucu eylemi (`eylemler.ts`, önce iz kaydı) üretir.
 * Bu dosya `i18n` içe almaz: metin prop olarak gelir.
 */
export interface KullaniciSatiri {
  readonly id: string
  readonly ad: string | null
  readonly eposta: string | null
  readonly rol: string
  readonly rolAdi: string
  /** Durum: hesap kapatma işlevi olmadığından okunan her personel `etkin`; `sure-doldu` yalnız ölçüm örneğinde (süresi dolmuş davetin e-postasıyla eşleşen satır, prototip u4). */
  readonly durum: 'etkin' | 'sure-doldu'
  /** Hazır "Kayıt 23.12.2026" metni. */
  readonly kayit: string
  readonly ben: boolean
  readonly degistirilebilir: boolean
  /** Kayıt tarihi sıralama anahtarı (ms). */
  readonly kayitZamani: number
  /** Hızlı bakış metinleri (rolden türer; veri yoksa "Henüz açık değil"). `moduller`: modül yetkileri bölümü satırları, rol çözülemediyse `null`. */
  readonly bakis: { readonly onay: string; readonly maliyet: string; readonly moduller: readonly { ad: string; deger: string }[] | null }
}

export interface KullaniciListesiMetni {
  readonly ben: string
  readonly bosBaslik: string
  readonly bosAciklama: string
  /** Süzgece uyan kayıt yok (hazır metin; kayıt var ama süzgeç hepsini eledi). */
  readonly bosSuzgec: string
  /** "Süzgeci temizle" düğmesinin metni. */
  readonly suzgecTemizle: string
  readonly listeEtiketi: string
  readonly secKapali: string
  readonly topluRol: string
  readonly topluUygula: string
  /** `{n}`, `{r}`. */
  readonly topluOnay: string
  /** `{n}`, `{m}`. */
  readonly topluOzet: string
  readonly topluHatali: string
  /** `{n}`: tek seferde değiştirilebilecek en çok kişi. */
  readonly topluSinir: string
  readonly onayla: string
  readonly vazgec: string
  /** "Rolü değiştir" çekmecesi (prototip: ad bağlantısı, satır menüsü ve hızlı bakışın ana eylemi açar). */
  readonly rolPaneli: RolPaneliMetni
  readonly hata: HataMetinleri
  /** Tablo: sütun başlıkları, satır eylemi ve hızlı bakış etiketleri. */
  readonly kimSutunu: string
  readonly rolSutunu: string
  readonly durumSutunu: string
  /** Durum sütunundaki "Etkin" rozeti: hesap kapatma işlevi olmadığından okunan her personel etkindir. */
  readonly etkin: string
  /** Durum sütunundaki "Süresi doldu" rozeti (yalnız süresi dolmuş davet örneği olan ölçüm yolunda satır alır). */
  readonly sureDoldu: string
  readonly sonSutunu: string
  readonly rolDegistirAd: string
  /** "Henüz açık değil" (sözlük `pu.henuz-acik-degil`): arka ucu olmayan eylemler adlarının yanında bunu taşır. */
  readonly henuzAcik: string
  /** İndir bloğu iletileri: `{n}` satır; kesildiyse `csvKesildi` eklenir. */
  readonly csvIndi: string
  readonly csvKesildi: string
  readonly csvHataIz: string
  readonly csvHata: string
  readonly kapaliEylemler: { readonly sube: string; readonly limit: string; readonly pasif: string; readonly kaldir: string }
  readonly bakis: { readonly eposta: string; readonly onay: string; readonly maliyet: string; readonly kapsam: string }
}

export interface KullaniciListesiProps {
  satirlar: readonly KullaniciSatiri[]
  /** Atanabilir roller (kod + hazır ad). */
  secenekler: readonly { deger: string; ad: string }[]
  metin: KullaniciListesiMetni
  /** Ortak liste kalıbının sözcükleri; sunucuda `tabloMetniDilden`. */
  tabloMetni: Readonly<Record<string, string>>
  /** Dil kodu. */
  dil: string
  /** Satır yok AMA süzgeç yüzünden (kayıt var): ayrı "süzgece uyan yok" metni çizilir. Kayıt hiç yoksa `false` (genel boş hâl). */
  suzgecBos?: boolean
  /** Süzgeci temizleyen adres (Hepsi); yalnız `suzgecBos` iken düğme çizilir. */
  suzgecTemizleAdresi?: string
  /** Toplu rolün tek seferdeki üst sınırı (sunucu eylemi bunu aşan isteği reddeder). */
  topluSinir: number
  /** Eylemler sunucu eylemidir; VERİLMEZSE (ölçüm yolu) rol formu çizilir ama devre dışıdır ve hiçbir yazma çağrısı yapılmaz. */
  rolEylemi?: (hedefId: string, yeniRol: string) => Promise<KullaniciSonucu>
  topluEylemi?: (hedefIdler: string[], yeniRol: string) => Promise<TopluSonucu>
  /** Denetim izli dışa aktarma (sunucu eylemleri); VERİLMEZSE (ölçüm yolu) İndir öğesi devre dışıdır. Rayda yalnız Excel vardır (prototip); CSV eylemi sayfaya bağlı kalır. */
  csvEylemi?: (dil: string) => Promise<DisaAktarSonucu>
  excelEylemi?: (dil: string) => Promise<DisaAktarSonucu>
  /** Alt durum şeridinin (ve telefonda alt yazı altındaki satırın) yazısı: "{n} etkin". */
  durumMetni: string
}

export function KullaniciListesi({ satirlar, secenekler, metin, tabloMetni, dil, suzgecBos = false, suzgecTemizleAdresi, topluSinir, rolEylemi, topluEylemi, csvEylemi, excelEylemi, durumMetni }: KullaniciListesiProps) {
  const router = useRouter()
  if (satirlar.length === 0) {
    return suzgecBos ? (
      <div data-suzgec-bos style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', alignItems: 'flex-start' }}>
        <ListeBosKart baslik={metin.bosSuzgec} />
        {suzgecTemizleAdresi === undefined ? null : (
          <Button tur="sade" onClick={() => router.push(suzgecTemizleAdresi)}>
            {metin.suzgecTemizle}
          </Button>
        )}
      </div>
    ) : (
      <ListeBosKart baslik={metin.bosBaslik} aciklama={metin.bosAciklama} />
    )
  }
  return <KullaniciTablosu satirlar={satirlar} secenekler={secenekler} metin={metin} tabloMetni={tabloMetni} dil={dil === 'en' ? 'en' : 'tr'} topluSinir={topluSinir} rolEylemi={rolEylemi} topluEylemi={topluEylemi} csvEylemi={csvEylemi} excelEylemi={excelEylemi} durumMetni={durumMetni} />
}
