"use client";

import { useEffect } from "react";

/*
 * Keeps an invoice or challan on one A4 sheet when it is printed or saved as
 * PDF. The layout is already compact enough for a typical document; this
 * handles the longer ones (many lines, long descriptions or notes).
 *
 * As printing starts it measures an off-screen copy of each document laid
 * out exactly as it will print (the paper-print: variant also applies under
 * [data-paper-measure]) at the printable width of A4, and if the copy is
 * taller than one page, sets --paper-zoom so it fits. Below MIN_ZOOM text
 * would be too small to read, so a very long document stops shrinking there
 * and continues on a second page instead, with the table header repeated.
 */

// A4 less the 12mm @page margins in globals.css, in CSS pixels (96 per inch).
const MM = 96 / 25.4;
const PAGE_WIDTH = (210 - 24) * MM;
const PAGE_HEIGHT = (297 - 24) * MM;
// Headroom for rounding between this measurement and the print engine.
const FIT_HEIGHT = PAGE_HEIGHT - 6;
const MIN_ZOOM = 0.75;

function printedHeight(doc: HTMLElement, zoom: number) {
  const holder = document.createElement("div");
  holder.setAttribute("aria-hidden", "true");
  holder.style.cssText = `position:absolute;left:-10000px;top:0;width:${PAGE_WIDTH}px;visibility:hidden;pointer-events:none`;
  const copy = doc.cloneNode(true) as HTMLElement;
  copy.setAttribute("data-paper-measure", "");
  copy.style.setProperty("--paper-zoom", String(zoom));
  copy.style.zoom = String(zoom);
  holder.appendChild(copy);
  document.body.appendChild(holder);
  const height = copy.getBoundingClientRect().height;
  holder.remove();
  return height;
}

function fitDocuments() {
  for (const doc of document.querySelectorAll<HTMLElement>(".paper-document")) {
    let zoom = 1;
    let height = printedHeight(doc, zoom);
    // Zoom also gives the text more room across, so it rewraps and the page
    // gets shorter than the ratio alone predicts. A few passes settle it.
    for (let pass = 0; pass < 4 && height > FIT_HEIGHT && zoom > MIN_ZOOM; pass++) {
      zoom = Math.max(MIN_ZOOM, Math.floor(zoom * (FIT_HEIGHT / height) * 1000) / 1000);
      height = printedHeight(doc, zoom);
    }
    if (zoom < 1) doc.style.setProperty("--paper-zoom", String(zoom));
    else doc.style.removeProperty("--paper-zoom");
  }
}

function resetDocuments() {
  for (const doc of document.querySelectorAll<HTMLElement>(".paper-document")) {
    doc.style.removeProperty("--paper-zoom");
  }
}

export function FitToPage() {
  useEffect(() => {
    window.addEventListener("beforeprint", fitDocuments);
    window.addEventListener("afterprint", resetDocuments);
    return () => {
      window.removeEventListener("beforeprint", fitDocuments);
      window.removeEventListener("afterprint", resetDocuments);
    };
  }, []);
  return null;
}
