'use client';
export default function PrintSummary(){return <button type="button" className="rounded-lg border px-4 py-2 print:hidden" onClick={()=>window.print()}>Imprimer le relevé des expéditions</button>;}
