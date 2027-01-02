import type { ReactNode } from 'react'
import { MobileTree, type MobileTreeDugum } from './MobileTree'

/**
 * AgacliSayfa — ağaçlı ürün sayfalarının ortak yerleşimi (ürün grubu, ürün türü, ürünler kökü; prototip `urunler`, `urun-grubu`,
 * `urun-turu`). Masaüstünde (md ve üstü) solda yan "Kategoriler" ağacı (`MobileTree yan ilkDar`), sağda içerik; telefonda ağaç yoktur
 * (içeriği çağıran telefon yerleşimiyle verir). SUNUCU bileşenidir; ağaç istemci ucudur, yalnız düz veri alır.
 *
 * `ilkDar` yalnız kayıt yokken geçerlidir: ziyaretçi ağacı daralttıysa seçim cihazda saklanır (vh-agac-dar) ve bütün ağaçlı sayfalarda
 * ortaktır. Ağaç verisi yoksa (`dugumler` boş) yan sütun hiç çizilmez, içerik tam genişlik kalır.
 */
export interface AgacliSayfaProps {
  /** Yan ağaç düğümleri (kök dahil; ağaç "Ürünler" kökünü çizmez). */
  dugumler: MobileTreeDugum[]
  /** Ağaçta "buradasınız" işaretlenen düğümün kimliği. */
  bulunulan: string
  /** Ağacın sözlük parçası (`ds.kategoriler`, `ds.agacta-ara`, `ds.daralt`, `ds.genislet`, `t.gizle`, `ds.buradasiniz`, `ds.tum-ad`). */
  metin: Record<string, string>
  /** Ağaç kayıtsız ziyaretçide daralmış başlasın mı (varsayılan evet, prototip). */
  ilkDar?: boolean
  /**
   * İçerik sütununun bölümler arası aralığı. `blok` (varsayılan) `--space-block` (30 px; telefonda 18 px); `dar` masaüstünde `--bosluk-20` (20 px), telefonda `--bosluk-24` (24 px):
   * prototip `urun-turu` ana sütunu 1366'da 20, 375'te 24 px ister (kabul turu D · R1 ve TSR-205 ikinci tur 375 ölçümü: 18 ↔ 24); grup ve kök sayfaları blok aralığında kalır.
   */
  bolumAraligi?: 'blok' | 'dar'
  children: ReactNode
}

const ARALIK: Record<NonNullable<AgacliSayfaProps['bolumAraligi']>, string> = {
  blok: 'gap-block',
  dar: 'gap-bosluk-24 md:gap-bosluk-20',
}

export function AgacliSayfa({ dugumler, bulunulan, metin, ilkDar = true, bolumAraligi = 'blok', children }: AgacliSayfaProps) {
  return (
    <div data-vh-agacli="" className="flex flex-col md:flex-row md:gap-bosluk-32">
      {dugumler.length === 0 ? null : (
        <div data-vh-agac="" className="hidden md:block md:flex-none">
          <MobileTree yan ilkDar={ilkDar} dugumler={dugumler} bulunulan={bulunulan} metin={metin} />
        </div>
      )}
      <div data-vh-agacli-icerik="" className={`flex min-w-0 flex-col ${ARALIK[bolumAraligi]} md:flex-1`}>
        {children}
      </div>
    </div>
  )
}
