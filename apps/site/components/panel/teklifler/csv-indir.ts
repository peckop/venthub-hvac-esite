import { dosyaIndir } from '@/components/panel/liste/indir'
import type { DisaAktarHatasi, DisaAktarSonucu } from '@/lib/panel/teklifler/disa-aktar'
import { doldur, doldurSayili } from '@/lib/panel/teklifler/doldur'

import type { EkranSuzgeci, EkranSuzgeciYuvasi } from './ekran-suzgeci'

/**
 * Teklif listesi CSV indirme akışı (STS-141, STS-162): başlıktaki test düğmesi ve toplu "Dışa aktar" aynı akışı kullanır.
 * Süzgeç TIKLAMA ANINDA yuvadan okunur (dosya = ekranda süzülen küme); sunucu doğrular ve önce denetim izini yazar, iz yazılamazsa dosya verilmez.
 * Ekranda olup dosyaya geçemeyen süzgeç varken indirme başlamaz ve hiçbir çağrı yapılmaz (`tasinamayan`). Dönüş, kullanıcıya gösterilecek TEK ileti metnidir.
 */
export type CsvEylemi = (dil: string, suzgec?: EkranSuzgeci, secili?: readonly string[]) => Promise<DisaAktarSonucu>

export function csvHataMetni(kod: DisaAktarHatasi['kod'], M: (a: string) => string): string {
  if (kod === 'iz-yazilamadi') return M('tkl.csv-hata-iz')
  if (kod === 'yetkisiz') return M('tkl.csv-yetkisiz')
  if (kod === 'gecersiz-suzgec') return M('tkl.csv-hata-suzgec')
  if (kod === 'gecersiz-secim') return M('tkl.csv-hata-secim')
  if (kod === 'cok-secim') return M('tkl.csv-cok-secim')
  return M('tkl.csv-hata')
}

export async function csvIndir(girdi: { eylem: CsvEylemi | undefined; dil: 'tr' | 'en'; yuva: EkranSuzgeciYuvasi | null; M: (a: string) => string; secili?: readonly string[] }): Promise<string> {
  const { eylem, dil, yuva, M, secili } = girdi
  // Eylem verilmedi (ölçüm yolu): düğme sessiz kalmaz, "Henüz açık değil" der ve hiçbir çağrı yapılmaz.
  if (eylem === undefined) return M('pu.henuz-acik-degil')
  try {
    const an = yuva?.oku()
    if (an?.tasinamayan === true) return M('tkl.csv-suzgec-tasinamaz')
    const suzgec = an?.suzgec
    // Toplu "Dışa aktar": yalnız SEÇİLİ kayıtlar (prototip); başlıktaki düğme seçili vermez ve süzülen kümeyi indirir.
    const sonuc = secili !== undefined ? await eylem(dil, suzgec, secili) : suzgec === undefined ? await eylem(dil) : await eylem(dil, suzgec)
    if (!sonuc.ok) return csvHataMetni(sonuc.hata.kod, M)
    dosyaIndir(sonuc.dosyaAdi, sonuc.icerik, 'text/csv;charset=utf-8')
    const indi = doldurSayili(M, 'tkl.csv-indi', 'tkl.csv-indi-tek', sonuc.satir)
    // Liste sayfa sınırında kesildiyse dosya EKSİK olabilir: kullanıcıya söylenir (sessiz kesik dosya yok).
    const kesik = sonuc.kesildi ? `${indi} ${doldur(M('tkl.csv-kesildi'), { n: sonuc.satir })}` : indi
    // Seçilenlerin bir kısmı dosyaya giremediyse (ekran süzgeci değişti, liste sınırı) sessiz kalınmaz: "N seçiliden M indi".
    return secili !== undefined && sonuc.satir < new Set(secili).size ? `${kesik} ${doldur(M('tkl.csv-secim-eksik'), { n: new Set(secili).size, m: sonuc.satir })}` : kesik
  } catch {
    return M('tkl.csv-ag')
  }
}
