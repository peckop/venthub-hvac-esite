/**
 * Varsayılan marka işareti, veri adresi olarak. İstemci paketine giren belge bileşenleri `.svg` içe almaz
 * (INV-YENI-SITE-SOZLUK-3 çözülemeyen yol sayar, yeni sitede `public/` yoktur). Kaynak yandaki `.svg` dosyalarıdır
 * (yalnız `<metadata>` atılmıştır); eşitliği `belge-onarim.test.tsx` ölçer.
 */
const veriAdresi = (svg: string): string => 'data:image/svg+xml,' + encodeURIComponent(svg)

export const ISARET_TAMRENK: string = veriAdresi(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200" fill="none" xmlns:c2pa="http://c2pa.org/manifest">
  <defs><clipPath id="mtamrenk"><circle cx="100" cy="100" r="100"></circle></clipPath></defs>
  <g clip-path="url(#mtamrenk)">
  <polygon points="0,0 200,12.5 200,37.5 0,25" fill="#d95d0e"></polygon>
  <polygon points="0,50 200,62.5 200,87.5 0,75" fill="#1a2b4a"></polygon>
  <polygon points="0,100 200,112.5 200,137.5 0,125" fill="#0088b0"></polygon>
  <polygon points="0,150 200,162.5 200,187.5 0,175" fill="#0088b0"></polygon>
  </g>
</svg>`)

export const ISARET_LACIVERT: string = veriAdresi(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200" fill="none" xmlns:c2pa="http://c2pa.org/manifest">
  <defs><clipPath id="mlacivert"><circle cx="100" cy="100" r="100"></circle></clipPath></defs>
  <g clip-path="url(#mlacivert)">
  <polygon points="0,0 200,12.5 200,37.5 0,25" fill="#1a2b4a"></polygon>
  <polygon points="0,50 200,62.5 200,87.5 0,75" fill="#1a2b4a"></polygon>
  <polygon points="0,100 200,112.5 200,137.5 0,125" fill="#1a2b4a"></polygon>
  <polygon points="0,150 200,162.5 200,187.5 0,175" fill="#1a2b4a"></polygon>
  </g>
</svg>`)
