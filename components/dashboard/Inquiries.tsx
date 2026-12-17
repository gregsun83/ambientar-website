"use client";
import { useState } from "react";
import { actions, useWorkspace } from "@/lib/dash/store";
import { studioPost, useStudio } from "@/lib/studio/client";
import { btn, card } from "./ui";

/** Consultation requests from the website form, waiting to become clients. */
export function Inquiries() {
  const ws = useWorkspace();
  const { state, reload } = useStudio();
  const [note, setNote] = useState("");
  if (ws !== "real" || !state?.inquiries.length) return note ? <p role="status" className="mb-3 text-sm text-olive">{note}</p> : null;
  return (
    <section className={`${card} mb-4 space-y-3 !border-olive`} data-testid="inquiries">
      <h2 className="font-serif text-xl">Nuevas consultas desde la web ({state.inquiries.length})</h2>
      {state.inquiries.map((q) => <div key={q.id} className="space-y-1 rounded-xl bg-parchment p-3 text-sm">
        <p><strong>{q.name}</strong> · {q.contact}</p>
        {q.service && <p>{q.service}</p>}
        {q.message && <p className="whitespace-pre-wrap">{q.message}</p>}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button type="button" className={btn} data-testid="inquiry-add" onClick={async () => {
            const id = await actions.addLead(q.name, q.contact, "web");
            if (!id) { setNote("No se pudo agregar."); return; }
            await actions.patchLead(id, { notes: [q.service, q.message, q.source && `Llegó desde: ${q.source}`].filter(Boolean).join("\n") });
            await studioPost({ op: "inquiry_done", id: q.id }); setNote(`${q.name} ya está en tus clientes.`); await reload();
          }}>Agregar a clientes</button>
          <button type="button" className="min-h-10 underline" onClick={async () => { if (window.confirm("¿Descartar esta consulta?")) { await studioPost({ op: "inquiry_done", id: q.id }); await reload(); } }}>Descartar</button>
        </div>
      </div>)}
    </section>
  );
}
