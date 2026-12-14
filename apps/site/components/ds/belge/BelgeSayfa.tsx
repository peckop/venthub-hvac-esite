/**
 * Akan A4 belge kabı: prototipin `doc-page.js` yazdırma davranışı React'e ve saf CSS'e çevrildi (stil: `styles/belge-cikti.css`).
 * Tarayıcı içeriği sayfalara böler; çerçeve tablosunun boş thead/tfoot'u her sayfada tekrarlanıp üst boşluğu ve künye payını
 * ayırır, künye `position: fixed` ile her sayfanın altına basılır. Ekranda tek uzun kâğıt görünür, künye sonda bir kez.
 */
import React from 'react'

export interface BelgeSayfaProps {
  dil?: 'tr' | 'en'
  /** Her sayfada tekrarlanan alt bölüm (künye). */
  altbilgi?: React.ReactNode
  children: React.ReactNode
}

export function BelgeSayfa({ dil = 'tr', altbilgi, children }: BelgeSayfaProps) {
  return (
    <div className="vh-bc" lang={dil}>
      <div className="vh-bc-kagit">
        <table className="vh-bc-cerceve" role="presentation">
          <thead aria-hidden="true">
            <tr>
              <td>
                <div className="vh-bc-ust-bosluk" />
              </td>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{children}</td>
            </tr>
          </tbody>
          <tfoot aria-hidden="true">
            <tr>
              <td>
                <div className="vh-bc-alt-bosluk" />
              </td>
            </tr>
          </tfoot>
        </table>
        {altbilgi ? <div className="vh-bc-altbilgi">{altbilgi}</div> : null}
      </div>
    </div>
  )
}
