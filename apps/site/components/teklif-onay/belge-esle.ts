import { eksikKunye } from '@/components/ds/belge/BelgeKabugu'
import { belgeToplami } from '@/components/ds/belge/hesap'
import type { TeklifVeri } from '@/components/ds/belge/TeklifV3'
import type { BelgeSaticisi, Kosul } from '@/components/ds/belge/tipler'
import { KOSUL_ANAHTARLARI, type KosulAnahtari, type TeklifOnayGorunumu } from '@/lib/teklif/onay/gorunum'

/**
 * Müşteri görünüm modeli → A4 belge verisi (sürüm 3, `TeklifV3`; STS-92 FARK 1). Saf ve durumsuzdur: sözlük, saat ya da ağ okumaz.
 * Model müşteri yüzüdür (maliyet, kâr, iç not yok, TO-5); belge de modelin dışından alan okumaz.
 *
 * Model kalem başına KDV oranı taşımaz: oran toplamlardan türetilir (`kdv / araToplam`; tek oranlı tekliflerde tam oran). Belge sayıları
 * yeniden hesaplar; ekrandaki genel toplamla TUTMUYORSA (kuruş farkı kalem sayısını aşıyorsa ya da sayı bozuksa) `null` döner:
 * müşteri aynı sayfada iki ayrı toplam görmez, belge yerine "henüz açık değil" yazılır. Sürüm 4 (`TeklifV4`) aynı veri tipini
 * genişletir (`TeklifV4Veri = TeklifVeri + dogrulamaKodu`); model doğrulama kodu taşımadığı için v3 kullanılır (OPS kararı: sürüm 3).
 * Fiyatı bilinmeyen kalem GERÇEK yolda belgeyi kapatır; yalnız önizleme örneğinde prototipteki gibi 0,00 yazılır (OPS kararı 26 Aralık).
 * Satıcı künyesi (adres, VKN, vergi dairesi, MERSİS/sicil) modelde yoktur ve UYDURULMAZ: veri sağlayıcı `kunye` verip künye
 * TAM olana kadar belge çizilmez (`null`; ekran "Henüz açık değil" der), müşteri yüzünde "Künye eksik · gönderilmez" uyarısı
 * hiçbir hâlde görünmez. Künye dolunca belge kendiliğinden açılır (koşul künyenin doluluğudur, elle şalter yok).
 */
const YASAL_KDV = [0, 1, 10, 20] as const

/**
 * Belge şablonunun durum kümesi `kismi_siparis` ve `is_emrine_dondu` bilmez (TO3-18). İkisi de KABUL EDİLMİŞ tekliftir (siparişe giden yolda);
 * belgede kabul sınıfı ("Kabul edildi") çizilir. Sayfa kutusu ise bu iki durumu kabul değil KAPALI kutu sayar (`kararDurumu`), ikisi ayrı katmandır.
 */
function belgeDurumu(durum: TeklifOnayGorunumu['durum']): TeklifVeri['durum'] {
  return durum === 'kismi_siparis' || durum === 'is_emrine_dondu' ? 'siparise_dondu' : durum
}

export function teklifBelgeVerisi(
  g: TeklifOnayGorunumu,
  kosulEtiketi: (anahtar: KosulAnahtari) => string,
  suresiDoldu = false,
  kunye?: BelgeSaticisi,
  /**
   * ÖNİZLEME ÖRNEĞİ (`?ornek=1`, yalnız canlı olmayan yayında; OPS kararı 26 Aralık): prototip örnek belgesini aynen çizer, yani satıcı künyesi
   * TAM olmasa da belge çizilir (prototipteki gibi belgenin kendi "künye eksik" şeridiyle) ve unvan örnek künyedendir. GERÇEK yolda bu seçenek
   * verilmez: künye tamamlanmadan müşteriye belge gitmez.
   */
  secenekler: { readonly ornek?: boolean } = {},
): TeklifVeri | null {
  const ornek = secenekler.ornek === true
  const satici: BelgeSaticisi = ornek ? { ...kunye, unvan: kunye?.unvan ?? g.firma ?? '' } : { ...kunye, unvan: g.firma ?? kunye?.unvan ?? '' }
  if (!ornek && eksikKunye(satici).length > 0) return null
  const { araToplam, kdv, genel } = g.toplamlar
  if (g.kalemler.length === 0 || ![araToplam, kdv, genel].every(Number.isFinite)) return null
  const oran = araToplam > 0 ? Math.round((kdv / araToplam) * 10000) / 100 : 0
  if (!Number.isFinite(oran) || oran < 0 || oran > 100) return null
  /* Modelde kalem başına KDV oranı yok: türetilen tek oran bilinen bir yasal orana oturmuyorsa (karışık oranlı teklif) belge çizilmez. */
  if (!YASAL_KDV.some((y) => Math.abs(oran - y) <= 0.05)) return null
  /* GERÇEK yolda fiyatı bilinmeyen kalem belgede 0 fiyatla yazılmaz: imzalı belgede "0,00" bedelsiz satış gibi okunur, belge hiç çizilmez (ekran "Henüz açık değil" der).
     Yalnız ÖNİZLEME ÖRNEĞİNDE prototip örnek belgesi gibi 0,00 fiyat ve 0,00 tutarla yazılır (prototipteki QE-B kalemleri örnek veri eksikliğidir). */
  if (!ornek && g.kalemler.some((k) => k.fiyat === null)) return null

  const kosullar: Kosul[] = KOSUL_ANAHTARLARI.flatMap((k) => {
    const metin = (g.kosullar[k] ?? '').trim()
    return metin === '' ? [] : [{ ad: kosulEtiketi(k), metin }]
  })

  const veri: TeklifVeri = {
    no: g.no,
    /* Ekran süreyi tarihten hesaplar; belge de aynısını söylemeli ("geçerlilik süresi içinde" yazıp imza istemez). */
    durum: suresiDoldu && g.durum === 'gonderildi' ? 'suresi_doldu' : belgeDurumu(g.durum),
    tarih: g.tarih ?? '',
    gecerlilik: g.gecerlilik ?? '',
    para: g.para,
    satici,
    alici: { unvan: g.musteri ?? '' },
    kalemler: g.kalemler.map((k) => ({
      ad: k.ad,
      miktar: k.miktar,
      fiyat: k.fiyat ?? 0,
      kdv: oran,
      isk: [...k.iskontolar],
      ...(k.aciklama !== null && k.aciklama.trim() !== '' ? { not: k.aciklama } : {}),
    })),
    ...(kosullar.length > 0 ? { kosullar } : {}),
    ...(g.sorumlu !== null && g.sorumlu.trim() !== '' ? { imza: { ad: g.sorumlu } } : {}),
    ...(g.kabul?.tarih ? { kabul: { tarih: g.kabul.tarih } } : {}),
  }

  const hesap = belgeToplami(veri.kalemler).genel
  if (!Number.isFinite(hesap) || Math.abs(hesap - Math.round(genel * 100)) > Math.max(1, g.kalemler.length)) return null
  return veri
}
