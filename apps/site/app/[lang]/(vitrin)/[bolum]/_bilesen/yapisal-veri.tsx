import { jsonLdMetni } from '@/lib/yazi/jsonld'
import type { JsonLd } from '@/lib/katalog/sayfa/yapisal-veri'

/**
 * Katalog sayfalarının yapısal verisi (URN-349; cetvel urun-yapisal-veri-standard.md): her düğüm kendi `<script type="application/ld+json">` öğesidir
 * (`<` kaçışlanır, metin script öğesini kapatamaz). `null` düğüm basılmaz (ör. 2 halkaya ulaşılamayan konum yolu). Sunucu bileşenidir, görsel çıktısı yoktur.
 */
export function YapisalVeri({ dugumler }: { dugumler: ReadonlyArray<JsonLd | null> }) {
  return (
    <>
      {dugumler.map((d, i) =>
        d === null ? null : <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdMetni(d) }} />,
      )}
    </>
  )
}
