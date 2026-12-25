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
 * Satıcı künyesi (adres, VKN, vergi dairesi, MERSİS/sicil) modelde yoktur ve UYDURULMAZ: veri sağlayıcı `kunye` verip künye
 * TAM olana kadar belge çizilmez (`null`; ekran "Henüz açık değil" der), müşteri yüzünde "Künye eksik · gönderilmez" uyarısı
 * hiçbir hâlde görünmez. Künye dolunca belge kendiliğinden açılır (koşul künyenin doluluğudur, elle şalter yok).
 */
const YASAL_KDV = [0, 1, 10, 20] as const

export function teklifBelgeVerisi(g: TeklifOnayGorunumu, kosulEtiketi: (anahtar: KosulAnahtari) => string, suresiDoldu = false, kunye?: BelgeSaticisi): TeklifVeri | null {
  const satici: BelgeSaticisi = { ...kunye, unvan: g.firma ?? kunye?.unvan ?? '' }
  if (eksikKunye(satici).length > 0) return null
  const { araToplam, kdv, genel } = g.toplamlar
  if (g.kalemler.length === 0 || ![araToplam, kdv, genel].every(Number.isFinite)) return null
  const oran = araToplam > 0 ? Math.round((kdv / araToplam) * 10000) / 100 : 0
  if (!Number.isFinite(oran) || oran < 0 || oran > 100) return null
  /* Modelde kalem başına KDV oranı yok: türetilen tek oran bilinen bir yasal orana oturmuyorsa (karışık oranlı teklif) belge çizilmez. */
  if (!YASAL_KDV.some((y) => Math.abs(oran - y) <= 0.05)) return null
  /* Fiyatı bilinmeyen kalem belgede 0 fiyatla yazılmaz: belge hiç çizilmez (ekran "Henüz açık değil" der). */
  if (g.kalemler.some((k) => k.fiyat === null)) return null

  const kosullar: Kosul[] = KOSUL_ANAHTARLARI.flatMap((k) => {
    const metin = (g.kosullar[k] ?? '').trim()
    return metin === '' ? [] : [{ ad: kosulEtiketi(k), metin }]
  })

  const veri: TeklifVeri = {
    no: g.no,
    /* Ekran süreyi tarihten hesaplar; belge de aynısını söylemeli ("geçerlilik süresi içinde" yazıp imza istemez). */
    durum: suresiDoldu && g.durum === 'gonderildi' ? 'suresi_doldu' : g.durum,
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
