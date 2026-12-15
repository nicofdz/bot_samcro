"use client";

import React, { useState, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { TrabajadorNomina } from "@/lib/nomina";
import { formatPeso } from "./KpiStats";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faXmark,
  faCopy,
  faCheck,
  faFileCsv,
  faCircleNotch,
  faPaperPlane,
  faTriangleExclamation,
  faScissors,
} from "@fortawesome/free-solid-svg-icons";

interface ReporteDiscordData {
  periodo: {
    offset: number;
    seccion: string;
    seccionNombre: string;
    fechaInicioLarga: string;
    fechaFinLarga: string;
    rangoTexto: string;
  };
  conPago: TrabajadorNomina[];
  sinActividad: TrabajadorNomina[];
  reincidentes: TrabajadorNomina[];
  nuevosEnCero: TrabajadorNomina[];
  horasSinProduccion: TrabajadorNomina[];
  salenListaRoja: TrabajadorNomina[];
  todos: TrabajadorNomina[];
}

interface ExportarReporteModalProps {
  seccionKey: string;
  offset: number;
  onClose: () => void;
}

function esDiscordIdReal(id?: string): boolean {
  return Boolean(id && /^\d{15,22}$/.test(id.trim()));
}

function formatMencion(t: TrabajadorNomina, usarPingReal: boolean): string {
  if (usarPingReal && esDiscordIdReal(t.discord_id)) {
    return `<@${t.discord_id!.trim()}>`;
  }
  return `@${t.nombre}`;
}

function construirTextoPagos(data: ReporteDiscordData, usarPingReal: boolean): string {
  const { periodo, conPago } = data;
  const tituloArea =
    periodo.seccion === "consolidado"
      ? `💰 PAGOS SEMANA DEL ${periodo.fechaInicioLarga} AL ${periodo.fechaFinLarga} @Trabajador`
      : `💰 PAGOS ${periodo.seccionNombre.toUpperCase()} — SEMANA DEL ${periodo.fechaInicioLarga} AL ${periodo.fechaFinLarga} @Trabajador`;

  const lines: string[] = [tituloArea, ""];

  if (conPago.length === 0) {
    lines.push("Sin pagos registrados en este período.");
    return lines.join("\n");
  }

  for (const t of conPago) {
    const mencion = formatMencion(t, usarPingReal);
    lines.push(`${mencion} TOTAL ${formatPeso(t.total)}`);
    lines.push(`👤 ${t.nombre}`);
    lines.push(`⏱️ Horas: ${t.horas > 0 ? `${t.horas} h` : "❌ Sin registro"}`);
    lines.push(`🛠️ Servicios: ${t.nServicios}`);
    if (t.pagoHoras > 0) {
      lines.push(`💵 Pago horas: ${formatPeso(t.pagoHoras)}`);
    }
    if (t.comisiones > 0) {
      lines.push(`💰 Comisiones: ${formatPeso(t.comisiones)}`);
    }
    lines.push(`✅ TOTAL: ${formatPeso(t.total)}`);
    if (t.horas === 0 && t.nServicios > 0) {
      lines.push("⚠️ Debes INICIAR y CERRAR SERVICIO desde la web para registrar tus horas.");
    }
  }

  return lines.join("\n");
}

function construirTextoActividad(data: ReporteDiscordData, usarPingReal: boolean): string {
  const { sinActividad, reincidentes, nuevosEnCero, horasSinProduccion, salenListaRoja } = data;
  const lines: string[] = [];

  lines.push("⚠️ CONTROL DE ACTIVIDAD — SAMCRO MC");

  if (sinActividad.length === 0) {
    lines.push("Finalizado el período de esta semana, todos los miembros registraron actividad y producción. ¡Excelente trabajo equipo!");
  } else {
    lines.push(
      "Finalizado el período de esta semana, las siguientes personas terminaron con 0 servicios y $0 de producción registrada:"
    );
    for (const p of sinActividad) {
      lines.push(`• ${formatMencion(p, usarPingReal)} — ${p.nombre}`);
    }
  }

  if (reincidentes.length > 0) {
    lines.push("");
    lines.push("🔴 SE REPITEN SIN ACTIVIDAD");
    lines.push("Estas personas también figuraron sin producción la semana anterior:");
    for (const p of reincidentes) {
      lines.push(`• ${formatMencion(p, usarPingReal)} — ${p.nombre}`);
    }
    lines.push("");
    lines.push("⚠️ ADVERTENCIA");
    lines.push(
      "Ya no estamos hablando de una semana aislada. Estas personas vuelven a cerrar un período completo sin servicios ni producción."
    );
    lines.push(
      "Durante esta nueva semana jefatura deberá conversar con cada uno para conocer qué está pasando, si existe una justificación y si realmente existe intención de continuar trabajando en el local."
    );
    lines.push(
      "❌ Quien vuelva a finalizar otra semana sin actividad y sin una justificación válida quedará en revisión directa de permanencia en el local."
    );
  }

  if (nuevosEnCero.length > 0) {
    lines.push("");
    lines.push("🟡 PRIMERA SEMANA / CASOS NUEVOS EN $0");
    for (const p of nuevosEnCero) {
      lines.push(`• ${formatMencion(p, usarPingReal)} — ${p.nombre}`);
    }
    lines.push(
      "Estos casos no se repiten respecto al corte anterior, por lo que quedan inicialmente en observación."
    );
    lines.push(
      "No corresponde tratarlos de la misma forma que quienes ya acumulan semanas consecutivas sin trabajar."
    );
  }

  if (horasSinProduccion.length > 0) {
    lines.push("");
    lines.push("🟠 CASO ESPECIAL — HORAS SIN PRODUCCIÓN");
    for (const p of horasSinProduccion) {
      lines.push(`• ${formatMencion(p, usarPingReal)} — ${p.nombre}`);
      lines.push(`⏱️ Registró ${p.horas} h`);
      lines.push("🛠️ Servicios: 0");
      lines.push("💰 Producción: $0");
      lines.push("");
    }
    lines.push(
      "Existe registro de presencia, pero no hubo ningún servicio realizado. Queda en observación para revisar si fue simplemente un ingreso corto o si existe un problema con el registro de jornada."
    );
  }

  if (salenListaRoja.length > 0) {
    lines.push("");
    lines.push("🟢 PERSONAS QUE SALEN DE LA LISTA ROJA");
    for (const p of salenListaRoja) {
      lines.push(`• ${formatMencion(p, usarPingReal)} — ${p.nombre}`);
    }
    if (salenListaRoja.length === 1) {
      lines.push(
        "Aparecía sin actividad en el corte anterior, pero esta semana sí registró servicios y producción, por lo que sale del listado de inactividad."
      );
    } else {
      lines.push(
        "Aparecían sin actividad en el corte anterior, pero esta semana sí registraron servicios y producción, por lo que salen del listado de inactividad."
      );
    }
  }

  lines.push("━━━━━━━━━━━━━━━━━━━━━━");
  lines.push("");
  lines.push("📌 CRITERIO DE JEFATURA");
  lines.push("🟡 1 semana en $0: Observación.");
  lines.push("🟠 2 semanas consecutivas en $0: Advertencia y conversación con jefatura.");
  lines.push("🔴 3 o más semanas / reincidencia constante: Revisión de permanencia.");
  lines.push("❌ Nueva semana sin actividad después de advertencia y sin justificación: Posible desvinculación del local.");
  lines.push("Una ausencia correctamente justificada no debe evaluarse de la misma forma que alguien que simplemente desaparece.");
  lines.push("🌐 Recuerden registrar correctamente toda jornada:");
  lines.push("INICIAR SERVICIO → REALIZAR TRABAJOS → CERRAR SERVICIO");
  lines.push("https://bot-samcro.vercel.app/");
  lines.push("⚠️ Estar dentro del local sin registrar correctamente la jornada puede hacer que el sistema no refleje su actividad.");
  lines.push("🏍️ SAMCRO MC — Control de Actividad @Trabajador");

  return lines.join("\n");
}

function dividirEnBloquesDiscord(texto: string, maxChars = 1950): string[] {
  if (texto.length <= maxChars) return [texto];
  const lineas = texto.split("\n");
  const bloques: string[] = [];
  let actual = "";

  for (const linea of lineas) {
    const candidato = actual ? `${actual}\n${linea}` : linea;
    if (candidato.length > maxChars && actual) {
      bloques.push(actual);
      actual = linea;
    } else {
      actual = candidato;
    }
  }
  if (actual) bloques.push(actual);
  return bloques;
}

export function ExportarReporteModal({ seccionKey, offset, onClose }: ExportarReporteModalProps) {
  const [data, setData] = useState<ReporteDiscordData | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modo, setModo] = useState<"completo" | "pagos" | "actividad">("completo");
  const [usarPingReal, setUsarPingReal] = useState(false);
  const [textoEditable, setTextoEditable] = useState("");
  const [copiadoKey, setCopiadoKey] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  useEffect(() => {
    const cargar = async () => {
      setCargando(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/nomina/reporte-discord?offset=${offset}&seccion=${encodeURIComponent(seccionKey)}`
        );
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "No se pudo generar el reporte");
        setData(json);
      } catch (err: any) {
        setError(err.message || "Error al generar reporte");
      } finally {
        setCargando(false);
      }
    };
    cargar();
  }, [seccionKey, offset]);

  const textoGenerado = useMemo(() => {
    if (!data) return "";
    const pagos = construirTextoPagos(data, usarPingReal);
    const actividad = construirTextoActividad(data, usarPingReal);
    if (modo === "pagos") return pagos;
    if (modo === "actividad") return actividad;
    return `${pagos}\n\n${actividad}`;
  }, [data, modo, usarPingReal]);

  useEffect(() => {
    setTextoEditable(textoGenerado);
  }, [textoGenerado]);

  const bloques = useMemo(() => dividirEnBloquesDiscord(textoEditable), [textoEditable]);

  const copiarTexto = async (texto: string, key: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiadoKey(key);
      setTimeout(() => setCopiadoKey(null), 2500);
    } catch {
      alert("No se pudo copiar automáticamente. Selecciona el texto y usa Ctrl + C.");
    }
  };

  const descargarCsv = () => {
    if (!data) return;
    const headers = [
      "Nombre",
      "Rango",
      "Horas",
      "Pago Horas",
      "Servicios",
      "Ventas Brutas",
      "Comisiones",
      "Total Liquidar",
    ];
    const escapeCsv = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
    const rows = data.todos.map((t) =>
      [
        t.nombre,
        t.esJefe ? "Oficial" : "Trabajador",
        t.horas,
        t.pagoHoras,
        t.nServicios,
        t.ventas || 0,
        t.comisiones,
        t.total,
      ]
        .map(escapeCsv)
        .join(",")
    );

    const csv = "\uFEFF" + [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `nomina_samcro_${data.periodo.seccion}_${data.periodo.fechaInicioLarga
      .toLowerCase()
      .replace(/\s+/g, "_")}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (!mounted) return null;

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-3 sm:p-4 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="samcro-panel relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-amber-500/30 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[#0d0f15] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
              <FontAwesomeIcon icon={faPaperPlane} className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black uppercase tracking-wider text-slate-100">
                Reporte Discord & Exportación CSV
              </h3>
              <p className="text-[11px] text-slate-400 font-medium">
                {data
                  ? `${data.periodo.seccionNombre} • Semana del ${data.periodo.fechaInicioLarga} al ${data.periodo.fechaFinLarga}`
                  : "Calculando comparativa con la semana anterior..."}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white cursor-pointer"
          >
            <FontAwesomeIcon icon={faXmark} className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {cargando ? (
            <div className="flex flex-col items-center justify-center py-20 text-slate-400">
              <FontAwesomeIcon icon={faCircleNotch} className="h-8 w-8 animate-spin text-amber-500" />
              <p className="mt-3 text-xs font-bold uppercase tracking-wider text-amber-400">
                Generando pagos y comparando actividad con la semana anterior...
              </p>
            </div>
          ) : error ? (
            <div className="rounded-xl border border-red-500/30 bg-red-950/30 p-4 text-center text-xs font-bold text-red-300">
              {error}
            </div>
          ) : (
            data && (
              <>
                {/* Resumen rápido de clasificación */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
                  <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/20 p-2.5">
                    <div className="text-[10px] font-bold uppercase text-emerald-400">Con Pago</div>
                    <div className="text-lg font-black text-emerald-300">{data.conPago.length}</div>
                  </div>
                  <div className="rounded-xl border border-red-500/25 bg-red-950/20 p-2.5">
                    <div className="text-[10px] font-bold uppercase text-red-400">Reincidentes</div>
                    <div className="text-lg font-black text-red-300">{data.reincidentes.length}</div>
                  </div>
                  <div className="rounded-xl border border-amber-500/25 bg-amber-950/20 p-2.5">
                    <div className="text-[10px] font-bold uppercase text-amber-400">Nuevos $0</div>
                    <div className="text-lg font-black text-amber-300">{data.nuevosEnCero.length}</div>
                  </div>
                  <div className="rounded-xl border border-orange-500/25 bg-orange-950/20 p-2.5">
                    <div className="text-[10px] font-bold uppercase text-orange-400">Horas sin $</div>
                    <div className="text-lg font-black text-orange-300">{data.horasSinProduccion.length}</div>
                  </div>
                  <div className="col-span-2 sm:col-span-1 rounded-xl border border-sky-500/25 bg-sky-950/20 p-2.5">
                    <div className="text-[10px] font-bold uppercase text-sky-400">Salen Roja</div>
                    <div className="text-lg font-black text-sky-300">{data.salenListaRoja.length}</div>
                  </div>
                </div>

                {/* Controles de modo y formato */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/50 p-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { id: "completo", label: "Completo (Pagos + Control)" },
                      { id: "pagos", label: "Solo Pagos" },
                      { id: "actividad", label: "Solo Control Actividad" },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setModo(tab.id as any)}
                        className={`rounded-lg px-3 py-1.5 text-[11px] font-black uppercase tracking-wider transition cursor-pointer ${
                          modo === tab.id
                            ? "bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20"
                            : "bg-white/5 text-slate-400 hover:text-white"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={usarPingReal}
                      onChange={(e) => setUsarPingReal(e.target.checked)}
                      className="rounded border-white/20 bg-slate-800 text-amber-500 focus:ring-amber-500"
                    />
                    <span className="text-[11px] font-bold">
                      Usar ping real <code className="text-amber-300">&lt;@ID&gt;</code> si existe
                    </span>
                  </label>
                </div>

                {/* Aviso de límite de 2.000 caracteres de Discord con copia por partes */}
                {textoEditable.length > 2000 && (
                  <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs text-amber-300 font-bold">
                      <span className="flex items-center gap-2">
                        <FontAwesomeIcon icon={faTriangleExclamation} className="h-3.5 w-3.5 text-amber-400" />
                        <span>
                          Supera el límite de 2.000 caracteres de Discord ({textoEditable.length.toLocaleString("es-CL")} chars).
                          Puedes copiarlo en {bloques.length} partes listas para enviar:
                        </span>
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {bloques.map((bloque, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => copiarTexto(bloque, `parte-${i}`)}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-black uppercase tracking-wider transition cursor-pointer ${
                            copiadoKey === `parte-${i}`
                              ? "bg-emerald-500 text-slate-950"
                              : "border border-amber-500/40 bg-black/60 text-amber-300 hover:bg-amber-500/20"
                          }`}
                        >
                          <FontAwesomeIcon
                            icon={copiadoKey === `parte-${i}` ? faCheck : faScissors}
                            className="h-3 w-3"
                          />
                          <span>
                            {copiadoKey === `parte-${i}`
                              ? `Parte ${i + 1} copiada`
                              : `Copiar Parte ${i + 1}/${bloques.length} (${bloque.length}c)`}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Vista previa editable */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Vista previa editable (puedes ajustar detalles antes de copiar)
                    </span>
                    <span
                      className={`text-[11px] font-mono font-bold ${
                        textoEditable.length > 2000 ? "text-amber-400" : "text-emerald-400"
                      }`}
                    >
                      {textoEditable.length.toLocaleString("es-CL")} caracteres
                    </span>
                  </div>
                  <textarea
                    value={textoEditable}
                    onChange={(e) => setTextoEditable(e.target.value)}
                    rows={15}
                    className="w-full rounded-xl border border-white/10 bg-[#07080b] p-3.5 font-mono text-xs leading-relaxed text-slate-200 outline-none focus:border-amber-500"
                  />
                </div>
              </>
            )
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#0d0f15] px-5 py-3.5">
          <button
            type="button"
            onClick={descargarCsv}
            disabled={!data}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-black uppercase tracking-wider text-emerald-300 hover:bg-emerald-500/20 transition cursor-pointer disabled:opacity-40"
          >
            <FontAwesomeIcon icon={faFileCsv} className="h-3.5 w-3.5" />
            <span>Descargar CSV</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/10 px-4 py-2 text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
            >
              Cerrar
            </button>
            <button
              type="button"
              onClick={() => copiarTexto(textoEditable, "todo")}
              disabled={!textoEditable}
              className={`inline-flex items-center gap-2 rounded-xl px-5 py-2 text-xs font-black uppercase tracking-wider transition cursor-pointer shadow-lg ${
                copiadoKey === "todo"
                  ? "bg-emerald-500 text-slate-950 shadow-emerald-500/20"
                  : "bg-amber-500 text-slate-950 hover:bg-amber-400 shadow-amber-500/20"
              }`}
            >
              <FontAwesomeIcon icon={copiadoKey === "todo" ? faCheck : faCopy} className="h-3.5 w-3.5" />
              <span>{copiadoKey === "todo" ? "¡Copiado al portapapeles!" : "Copiar Mensaje"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
