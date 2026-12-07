"use client";

import { useEffect } from "react";

/*
 * Keeps an invoice or challan an A4 page, on screen and on paper.
 *
 * On screen: the sheet is 210mm wide. Where its column is narrower (a phone,
 * a small laptop with the side panel open), it is scaled down to fit, like a
 * PDF viewer, by setting --sheet-zoom.
 *
 * On paper: a typical document fits one sheet as laid out. For longer ones
 * (many lines, long notes), as printing starts this measures an off-screen
 * copy laid out exactly as it will print (the paper-print: variant also
 * applies under [data-paper-measure]) at the printable width of A4, and if
 * the copy is taller than one page, sets --paper-zoom so it fits. Below
 * MIN_ZOOM text would be too small to read, so a very long document stops
 * shrinking there and continues on a second page instead, with the table
 * header repeated.
 */

const MM = 96 / 25.4; // CSS pixels per millimetre
const SHEET_WIDTH = 210 * MM;
// A4 less the 12mm @page margins in globals.css.
const PRINT_WIDTH = (210 - 24) * MM;
// The printed sheet's min-height (271mm) leaves 2mm of the 273mm page spare
// for rounding, so a full page never spills a sliver onto a second one.
const FIT_HEIGHT = 271 * MM;
const MIN_ZOOM = 0.75;

function documents() {
  return document.querySelectorAll<HTMLElement>(".paper-document");
}

/** Height of the document's content as printed at this zoom, ignoring its page-height minimum. */
function printedHeight(doc: HTMLElement, zoom: number) {
  const holder = document.createElement("div");
  holder.setAttribute("aria-hidden", "true");
  holder.style.cssText = `position:absolute;left:-10000px;top:0;width:${PRINT_WIDTH}px;visibility:hidden;pointer-events:none`;
  const copy = doc.cloneNode(true) as HTMLElement;
  copy.setAttribute("data-paper-measure", "");
  copy.style.removeProperty("--sheet-zoom");
  copy.style.zoom = String(zoom);
  copy.style.minHeight = "0";
  holder.appendChild(copy);
  document.body.appendChild(holder);
  const height = copy.getBoundingClientRect().height;
  holder.remove();
  return height;
}

function fitForPrint() {
  for (const doc of documents()) {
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

function resetAfterPrint() {
  for (const doc of documents()) doc.style.removeProperty("--paper-zoom");
}

/** Scales each sheet on screen so its 210mm fits the column it sits in. */
function fitToScreen() {
  for (const doc of documents()) {
    const frame = doc.closest<HTMLElement>(".paper-frame");
    if (!frame) continue;
    const zoom = Math.min(1, frame.clientWidth / SHEET_WIDTH);
    if (zoom < 1) doc.style.setProperty("--sheet-zoom", zoom.toFixed(4));
    else doc.style.removeProperty("--sheet-zoom");
  }
}

export function FitToPage() {
  useEffect(() => {
    fitToScreen();
    const observer = new ResizeObserver(fitToScreen);
    for (const doc of documents()) {
      const frame = doc.closest(".paper-frame");
      if (frame) observer.observe(frame);
    }
    window.addEventListener("beforeprint", fitForPrint);
    window.addEventListener("afterprint", resetAfterPrint);
    return () => {
      observer.disconnect();
      window.removeEventListener("beforeprint", fitForPrint);
      window.removeEventListener("afterprint", resetAfterPrint);
    };
  }, []);
  return null;
}
