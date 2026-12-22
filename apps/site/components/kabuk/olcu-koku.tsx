'use client'

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { OlcuBaglam } from '../ds/shell/KiyasBaglam'
import { capaKimligi, KAYDIRMA_ESIGI } from './capa-kimligi'
import { BaslikGizliBaglam, useBaslikBoyu, useBaslikGizli } from './baslik-gizleme'
import { ListePaneliBaglam } from './liste-saglayici'
import { useMobil } from './mobil-mi'

/**
 * Vitrin kabuğunun kök öğesi (TSR-144): telefonda `data-olcu="mobil"` (ölçü jetonları, `tokens/olcu.css`) ve `OlcuBaglam`
 * (DS kartlarının yoğun telefon görünümü) sağlar; DS `SiteShell` ile aynı işaretler. Ölçüt `useMobil`: sunucu ve hydrate
 * çıktısı masaüstüdür, telefonda bağlandıktan sonra geçilir (içerik gizlenmez). Çocuklar sunucuda çizilmeye devam eder.
 *
 * TSR-134: kaydırınca gizlenme durumu da buradadır; yapışkan alt öğeler için kökte `--kabuk-ust` (başlık görünürken boyu,
 * gizliyken 0) ve `--kabuk-tam` (başlığın boyu) yazılır, DS `SiteShell` ile aynı adlar.
 */
/** TSR-181: ölçümden önceki `--kabuk-tam-ilk` (ilk boyama, #çapa ile açılış); gerçek ölçüm gelince satır içi değişkenler bunun yerine geçer. */
export const BASLANGIC_BOYU = '[data-kabuk="vitrin"]{--kabuk-tam-ilk:150px}@media (max-width:767.98px){[data-kabuk="vitrin"]{--kabuk-tam-ilk:88px}}'

export function OlcuKoku({ children }: { children: ReactNode }) {
  const mobil = useMobil()
  const kok = useRef<HTMLDivElement>(null)
  const gizleme = useBaslikGizli()
  const boy = useBaslikBoyu(kok)
  // TSR-181: boy ölçülene kadar (ilk boyama, #çapa ile açılış) CSS'teki başlangıç değeri (`--kabuk-tam-ilk`, taban.css) kullanılır; 0 yazılırsa `--capa-pay` başlığı saymaz ve çapa bandın altında kalır.
  const tam = boy > 0 ? `${boy}px` : 'var(--kabuk-tam-ilk, 0px)'
  const degiskenler = { '--kabuk-ust': gizleme.gizli ? '0px' : tam, '--kabuk-tam': tam } as CSSProperties
  // Adres #çapa ile açıldıysa tarayıcı çapaya HİDRASYONDAN ÖNCE, başlangıç değeriyle kaydırır; gerçek boy ölçülünce çapaya bir kez daha gidilir.
  const duzeltildi = useRef(false)
  // Tarayıcının çapa konumu: bağlanma anındaki kaydırma (çapaya hidrasyondan önce gidilmiştir). Ziyaretçi bundan belirgin uzaklaştıysa düzeltme atlanır.
  const ilkKaydirma = useRef(0)
  useEffect(() => {
    ilkKaydirma.current = window.scrollY
  }, [])
  useEffect(() => {
    if (boy <= 0 || duzeltildi.current) return
    duzeltildi.current = true
    if (Math.abs(window.scrollY - ilkKaydirma.current) > KAYDIRMA_ESIGI) return
    const kimlik = capaKimligi(window.location.hash)
    if (kimlik !== '') document.getElementById(kimlik)?.scrollIntoView()
  }, [boy])
  const [listeAcik, setListeAcik] = useState(false)
  const listePaneli = useMemo(() => ({ acik: listeAcik, ayarla: setListeAcik }), [listeAcik])
  return (
    <OlcuBaglam.Provider value={mobil}>
      <BaslikGizliBaglam.Provider value={gizleme}>
        <ListePaneliBaglam.Provider value={listePaneli}>
          <div ref={kok} data-kabuk="vitrin" data-yuz="site" data-olcu={mobil ? 'mobil' : undefined} style={degiskenler} className="flex min-h-screen flex-col bg-surface-page font-sans text-text-body">
            {/* Başlık boyu ölçülene kadarki başlangıç değeri (token dosyası değil: tokens/*.css kaynak bütünlüğüne bağlıdır). Masaüstü: duyuru + iki satır; telefon: duyuru + tek satır. */}
            <style>{BASLANGIC_BOYU}</style>
            {children}
          </div>
        </ListePaneliBaglam.Provider>
      </BaslikGizliBaglam.Provider>
    </OlcuBaglam.Provider>
  )
}
