import React from 'react';

/* PqCurveNote — S5 parca/PqCurveNote · depo components/products/PqCurveNote.tsx (ad korunur).
 * ≤3 nokta ya da türetilmiş eğri → "yaklaşık eğri" notu; katalog grafiğinden okunmuş → grafik notu; eğri yoksa hiçbir şey. */
/**
 * **S5 ile doğrulanmadı** (ds-cevap-2026-10-22 madde 2): parça 10-21 gecesi çizilmiş, Recep kararıyla (0d) geçersiz sayılan dosyadan kuruldu; DS Kontrol'de S5 ile yan yana ölçülür, fark varsa S5'e göre düzelir.
 * PqCurveNote — P-Q eğrisinin kaynağını bildiren tek satır not. S5 `parca/PqCurveNote` · depo `components/products/PqCurveNote.tsx`.
 * ≤3 nokta ya da `kaynakTur="turetilmis"` → yaklaşık eğri notu; aksi hâlde katalog grafiği notu; `egri` yoksa çizilmez.
 */
export interface PqEgriKaynagi {
  /** Kademelerdeki en az nokta sayısı. */
  noktaSay?: number;
  kaynakTur?: 'kitapcik_grafik' | 'turetilmis' | (string & {});
}
export interface PqCurveNoteProps {
  egri?: PqEgriKaynagi | null;
  /** Arayüz sözcükleri: sözlük anahtarı → yazı (DESIGN-MENU veri/sozluk-s5.<dil>.json). Parça yazı tutmaz; eksik anahtar ⟦anahtar⟧ çizilir, TR'ye düşülmez. */
  metin?: Record<string, string | null>;
  style?: React.CSSProperties;
}
export function PqCurveNote({ egri, metin, style }: PqCurveNoteProps) {
  if (!egri) return null;
  const M = (k: string, v?: Record<string, string | number>): string => { let s: string | null | undefined = metin && metin[k]; if (s == null) return (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* 11-19: sözlük yüklenirken boş */; if (v) for (const x in v) s = s.split('{' + x + '}').join(String(v[x])); return s; }; /* metin: sözlük anahtarı → yazı (çağıran verir). Eksik anahtar ⟦anahtar⟧ çizilir; TR'ye düşülmez (ds-kural-metin 10-24). */
  const yak = (egri.noktaSay != null && egri.noktaSay <= 3) || egri.kaynakTur === 'turetilmis';
  return (
    <span data-testid={yak ? 'yaklasik-egri-notu' : 'grafik-egri-notu'} style={{ display: 'block', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-caption)', lineHeight: 1.5, color: 'hsl(var(--text-body))', textWrap: 'pretty', ...style }}>
      {yak
        ? M('ds.egri-yaklasik')
        : M('ds.egri-grafikten')}
    </span>
  );
}
