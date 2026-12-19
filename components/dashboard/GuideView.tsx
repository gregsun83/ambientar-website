"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { btn, btnGhost, card } from "./ui";

const LESSONS = [
  { title: "Conecta tus redes", href: "/dashboard/cuentas", steps: [
    "Abre Cuentas conectadas. En tu propia cuenta de Buffer agrega Instagram, Facebook, TikTok o YouTube según las redes que uses.",
    "Conecta Buffer al panel y revisa el nombre de cada canal. Si falta alguno, actualiza los canales. YouTube requiere video.",
    "Si una red no aparece, revisa la conexión en Buffer antes de publicar."
  ] },
  { title: "Tu identidad de marca y carrusel", href: "/dashboard/estudio?tipo=carousel", steps: [
    "En Crear contenido abre Identidad visual de Ambientar para ver los colores y las fuentes de referencia de tu kit.",
    "Elige Carrusel y selecciona una plantilla: Editorial, Análisis de proyecto o Materiales y naturaleza. Sube tus fotos en el orden deseado.",
    "En Idea para el carrusel escribe, por ejemplo, ¿Qué es un análisis integral de proyectos? Si dejas vacío el texto de cada imagen, el estudio propone las frases.",
    "Envía el pedido. En Tus pedidos revisa las imágenes y el texto. Materiales y naturaleza usa texto claro para facilitar la lectura.",
    "Cuando te guste, toca Revisar y publicar. Elige tu cuenta, revisa el texto y selecciona cuándo programarlo. No se publica hasta que lo confirmes."
  ] },
  { title: "Crea una pieza", href: "/dashboard/estudio", steps: [
    "En Crear contenido elige Video vertical o Carrusel. Escribe el nombre del proyecto y sube fotos o clips que puedas compartir.",
    "Elige el formato. Si muestras una propuesta sin construir, marca que son renders o ideas. Para antes y después, selecciona las imágenes en ese orden.",
    "En video puedes añadir narración y música original. Envía el pedido y espera el resultado en Tus pedidos. Revisa el archivo antes de usarlo."
  ] },
  { title: "Prepara textos y una campaña", href: "/dashboard/estudio?tipo=captions", steps: [
    "En Textos describe el proyecto con datos reales. Elige las redes y español, inglés o ambos.",
    "Envía el pedido. Revisa los textos sugeridos, los datos y las etiquetas. Guarda el borrador que quieras usar.",
    "En Campaña elige cuántas ideas quieres y una fecha de inicio. Las fechas son propuestas para revisar en el calendario."
  ] },
  { title: "Publica o programa", href: "/dashboard/social?nuevo=1&programar=1", steps: [
    "Abre Publicaciones y crea una publicación. Sube una imagen. Para una pieza del estudio, vuelve a Tus pedidos, escribe el texto, elige la red y toca Revisar y publicar.",
    "En la vista previa comprueba el contenido. Elige el canal de Ambientar. Revisa el día y la hora de Panamá.",
    "Para una prueba puedes elegir En 5 minutos. Toca Sí, programar solo cuando estés conforme. Después abre Programadas y toca Comprobar estado."
  ] },
  { title: "Revisa el calendario", href: "/dashboard/calendario", steps: [
    "Abre Calendario y selecciona un día para ver las publicaciones previstas.",
    "En Publicaciones puedes comprobar el estado y cancelar una publicación programada. Para cambiar la fecha, cancela y vuelve a programar.",
    "Las métricas aparecen cuando Buffer las devuelve. Úsalas para comparar tus propias publicaciones."
  ] },
  { title: "Atiende consultas y seguimientos", href: "/dashboard/bandeja", steps: [
    "Abre Mensajes para revisar las conversaciones recibidas por los canales configurados. Comprueba quién escribe y abre su ficha.",
    "En Clientes registra el tipo de proyecto, ubicación, terreno o planos, área, presupuesto y fecha prevista si los conoces.",
    "Agenda una consulta o visita, indica el próximo seguimiento y actualiza la etapa. En Mi agenda revisa las próximas citas."
  ] },
  { title: "Registra una consulta manualmente", href: "/dashboard/clientes", steps: [
    "Si alguien te escribe por un canal que todavía no está conectado, crea su ficha en Clientes.",
    "Anota cómo contactarlo y qué necesita. Define una fecha de seguimiento y revisa Mi agenda."
  ] }
];

export function GuideView() {
  const [done, setDone] = useState<number[]>([]);
  useEffect(() => { try { const saved = JSON.parse(localStorage.getItem("ambientar-guide-progress") || "[]"); if (Array.isArray(saved)) setDone(saved.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < LESSONS.length)); } catch { /* storage unavailable */ } }, []);
  function toggle(i: number) {
    const next = done.includes(i) ? done.filter(n => n !== i) : [...done, i];
    setDone(next);
    try { localStorage.setItem("ambientar-guide-progress", JSON.stringify(next)); } catch { /* storage unavailable */ }
  }
  return <div className="mx-auto max-w-3xl space-y-5">
    <header><p className="text-xs uppercase tracking-widest text-olive">Ayuda de Ambientar</p>
      <h1 className="font-serif text-3xl">Guía del panel</h1>
      <p className="mt-2 text-charcoal/70">Sigue cada sección a tu ritmo. Marca los pasos que ya conoces.</p>
      <p className="mt-2 text-sm" role="status">{done.length} de {LESSONS.length} secciones completadas</p>
    </header>
    <div className="space-y-3">{LESSONS.map((lesson, i) => <section key={lesson.title} className={card}>
      <h2 className="font-serif text-xl">{i + 1}. {lesson.title}</h2>
      <ol className="my-3 list-decimal space-y-2 pl-5 text-sm">{lesson.steps.map(s => <li key={s}>{s}</li>)}</ol>
      <div className="flex flex-wrap items-center gap-3">
        <Link href={lesson.href} className={btnGhost}>Abrir sección</Link>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-olive" checked={done.includes(i)} onChange={() => toggle(i)} />Completado</label>
      </div>
    </section>)}</div>
    <Link href="/dashboard/social?nuevo=1&programar=1" className={btn}>Preparar mi primera publicación</Link>
  </div>;
}
