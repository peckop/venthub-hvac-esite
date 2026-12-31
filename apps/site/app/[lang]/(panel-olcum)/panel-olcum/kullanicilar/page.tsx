import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { PANEL_OLCUM_KOKU } from '@/lib/panel/adres'
import { suzgecCoz } from '@/lib/panel/kullanicilar/gorunum'
import { olcumSorgusu } from '@/lib/panel-olcum/sorgu'
import { KullanicilarGovdesi } from '../../../(panel)/panel/kullanicilar/govde'

/**
 * Panel ölçüm yolu › Kullanıcılar (STS-126, STS-128): üretim sayfasının AYNI gövdesi (`govde.tsx`), sabit örnek veriyle. Kapı ilk iş (üretimde 404);
 * kilitler açıksa sahte SALT OKUNUR istemci (`lib/panel-olcum/istemci`). Üretim kapısını (`panelKapisi`), gerçek istemci fabrikasını, belirteç kimliğini
 * (`cagiranBilgisi`) ve sunucu eylemlerini (`eylemler.ts`) İÇE ALMAZ: kimlik sabit örnek oturumdur (firma sahibi), `eylemler` verilmez; "Kullanıcı davet et", rol formları
 * ve kapalı satır eylemleri çizilir ama devre dışıdır ve hiçbir yazma çağrısı yapılmaz; Davetler bölümü yalnız burada (prototipin tek davet örneği) çizilir. `?bos=1` boş okuma verir (sistem rolleri kalır); `?s=` rol süzgecini seçer
 * (yoksa Hepsi); rayın "Süzgeci temizle" adresi ölçüm yolunda kalır (`taban`). Rol, yetki ve günlük örnekleri `(panel)/.../kullanicilar/olcum-ornek.ts` saf verisinden
 * burada birleştirilir; her şey yalnız kapıdan sonra dinamik içe alınır (üretim paketine girmez).
 */
export const dynamic = 'force-dynamic'

export default async function PanelOlcumKullanicilarSayfasi({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { GunlukSorgusu, KULLANICILAR_MATRIS_ORNEGI, kullanicilarOrnekDavet, kullanicilarOrnekEposta, kullanicilarOrnekGunluk, kullanicilarOrnekTablolari } = await import('../../../(panel)/panel/kullanicilar/olcum-ornek')
  const { OLCUM_FIRMA_SAHIBI_OTURUMU, OLCUM_KIRACI_ID, PANEL_OLCUM_BOS_VERISI, PANEL_OLCUM_VERISI } = await import('@/lib/panel-olcum/ornek-veri')
  const { sahtePanelIstemcisi } = await import('@/lib/panel-olcum/sahte-istemci')
  const arama = await searchParams
  const { bos, suzgec } = olcumSorgusu(arama)
  // `?kismi=1` (yalnız bu ekran, STS-135): yetki tablosuna kısmi yetkili bir örnek firma rolü ekler; kısmi hücre ("Okur" + "ekler, değiştirir") ölçülebilsin. Varsayılan örnek değişmez.
  const kismiParametre = arama?.kismi
  const kismi = (Array.isArray(kismiParametre) ? kismiParametre[0] : kismiParametre) === '1'
  // `?zor=1` (yalnız bu ekran, STS-135): yedinci personel sistem rolünü ("Muhasebeci (müşavir)", uzun ad) ekler; Roller ve yetki tablosunda kırılma ölçülebilsin. Varsayılan örnek değişmez.
  const zorParametre = arama?.zor
  const zor = (Array.isArray(zorParametre) ? zorParametre[0] : zorParametre) === '1'
  // Genel örnek veri + bu ekranın rol, yetki ve günlük örnekleri (`olcum-ornek.ts`); kapı yukarıda geçildi.
  const temel = bos ? PANEL_OLCUM_BOS_VERISI : PANEL_OLCUM_VERISI
  // Personel satırları ve e-posta işlevi bu ekranda prototipin örnek kayıtlarıdır (Üyeler ekranının genel örneği değişmez).
  const asil = sahtePanelIstemcisi({ ...temel, tablolar: { ...temel.tablolar, ...kullanicilarOrnekTablolari(OLCUM_KIRACI_ID, bos, kismi, zor) }, rpcler: { ...temel.rpcler, admin_list_all_users: kullanicilarOrnekEposta(bos) } })
  const gunluk = kullanicilarOrnekGunluk(OLCUM_KIRACI_ID, bos)
  // Sahte istemci `gte` bilmez: yalnız işlem günlüğü tablosu kendi küçük sorgusuna yönlenir, geri kalan her şey sahte istemciye gider.
  const supabase = new Proxy(asil, {
    get(hedef, ad, alici) {
      if (ad !== 'from') return Reflect.get(hedef, ad, alici)
      return (tablo: string): unknown => {
        if (tablo === 'admin_audit_log') return new GunlukSorgusu(gunluk)
        const asilFrom: unknown = Reflect.get(hedef, 'from', hedef)
        return typeof asilFrom === 'function' ? Reflect.apply(asilFrom, hedef, [tablo]) : undefined
      }
    },
  })
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  // URN-438: `?cokistek=1` İndir (Excel) düğmesini açar ve oran sınırı reddini döndürür (sahte eylem; dosya ve iz yok), böylece uyarı iletisi ölçülür.
  const { olcumCokIstek } = await import('@/lib/panel-olcum/cok-istek')
  const { olcumCokIstekDisaAktar } = await import('@/lib/panel-olcum/cok-istek-eylem')
  const eylemler = olcumCokIstek(arama) ? { excelEylemi: olcumCokIstekDisaAktar } : undefined
  return KullanicilarGovdesi({ supabase, lang, suzgec: suzgecCoz(suzgec), eylemler, taban: PANEL_OLCUM_KOKU, kim: OLCUM_FIRMA_SAHIBI_OTURUMU, matrisOrnegi: bos ? undefined : KULLANICILAR_MATRIS_ORNEGI, davetOrnegi: kullanicilarOrnekDavet(bos) })
}
