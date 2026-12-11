import type { DashState } from "./types";

const now = () => new Date().toISOString();
const emptyBrief = { type: "", location: "", land: "" as const, areaM2: "", budget: "", startDate: "" };

/** Demo data for the walkthrough. Every item is flagged `demo` and shown with a visible "DEMO" label. */
export function seedState(): DashState {
  const t = now();
  return {
    v: 1, seenInbound: [],
    leads: [
      { id: "lead-demo-1", name: "Mariana Ortega (demo)", contact: "+507 6000-0001", channel: "whatsapp", stage: "nuevo", brief: { ...emptyBrief }, appointments: [], followUp: "", notes: "", createdAt: t, updatedAt: t, demo: true,
        activity: [{ at: t, text: "Consulta recibida por WhatsApp (ejemplo de demostración)." }] },
      { id: "lead-demo-2", name: "Grupo Costa Verde (demo)", contact: "costaverde@example.com", channel: "email", stage: "contactado",
        brief: { type: "Eco-lodge o turismo", location: "Bocas del Toro", land: "terreno", areaM2: "~600", budget: "USD 400,000", startDate: "" }, appointments: [], followUp: "", notes: "Ya se respondió el primer correo (ejemplo).", createdAt: t, updatedAt: t, demo: true,
        activity: [{ at: t, text: "Consulta recibida por correo (ejemplo de demostración)." }] },
    ],
    conversations: [
      { id: "conv-demo-1", leadId: "lead-demo-1", channel: "whatsapp", unread: true, demo: true, messages: [
        { id: "m1", from: "cliente", at: t, delivery: "recibido", text: "Hola Cecilia, buenas tardes. Tenemos un lote en Boquete y queremos construir una casa sostenible para vivir allí. ¿Podríamos conversar sobre el proyecto?" },
        { id: "m2", from: "cliente", at: t, delivery: "recibido", text: "Nos interesa algo eficiente en energía y agua, con un presupuesto aproximado de USD 250,000. Quisiéramos empezar a inicios del próximo año." },
      ] },
      { id: "conv-demo-2", leadId: "lead-demo-2", channel: "email", unread: false, demo: true, messages: [
        { id: "m3", from: "cliente", at: t, delivery: "recibido", text: "Estimada Arq. Tejada: planeamos un eco-lodge de 8 cabañas. ¿Ofrecen análisis integral del proyecto?" },
        { id: "m4", from: "cecilia", at: t, delivery: "borrador_demo", text: "Gracias por escribirnos. Sí, el análisis integral es parte de nuestro servicio. ¿Le parece una llamada esta semana?" },
      ] },
    ],
    portfolio: [
      { id: "pf-1", name: "Residencia en el trópico (proyecto de ejemplo)", summary: "Vivienda con ventilación cruzada y captación de agua de lluvia.", image: "/assets/scroll-sequence/f12.jpg", demo: true },
      { id: "pf-2", name: "Cabañas de madera modular (proyecto de ejemplo)", summary: "Construcción modular para turismo de bajo impacto.", image: "/assets/scroll-sequence/f20.jpg", demo: true },
    ],
    posts: [],
  };
}
