import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { SECCIONES } from "@/lib/config";
import { query } from "@/lib/db";
import {
  obtenerRangoSemana,
  formatoFechaCorta,
  formatoFechaHora,
  calcularNominaParaSeccion,
  TrabajadorNomina,
} from "@/lib/nomina";

const MESES_ES = [
  "ENERO",
  "FEBRERO",
  "MARZO",
  "ABRIL",
  "MAYO",
  "JUNIO",
  "JULIO",
  "AGOSTO",
  "SEPTIEMBRE",
  "OCTUBRE",
  "NOVIEMBRE",
  "DICIEMBRE",
];

function formatoFechaLargaEs(d: Date): string {
  const dia = d.getUTCDate() < 10 ? `0${d.getUTCDate()}` : `${d.getUTCDate()}`;
  const mes = MESES_ES[d.getUTCMonth()] || "";
  return `${dia} DE ${mes}`;
}

function consolidarListas(listas: TrabajadorNomina[][]): TrabajadorNomina[] {
  const mapa: Record<string, TrabajadorNomina> = {};

  for (const secList of listas) {
    for (const t of secList) {
      const clave = (t.discord_id || t.nombre).trim().toLowerCase();
      if (!mapa[clave]) {
        mapa[clave] = {
          ...t,
          horas: 0,
          pagoHoras: 0,
          nServicios: 0,
          ventas: 0,
          comisiones: 0,
          total: 0,
        };
      }
      mapa[clave].horas = Math.round((mapa[clave].horas + t.horas) * 100) / 100;
      mapa[clave].pagoHoras += t.pagoHoras;
      mapa[clave].nServicios += t.nServicios;
      mapa[clave].ventas = Math.round((mapa[clave].ventas + (t.ventas || 0)) * 100) / 100;
      mapa[clave].comisiones = Math.round((mapa[clave].comisiones + t.comisiones) * 100) / 100;
      mapa[clave].total = Math.round((mapa[clave].total + t.total) * 100) / 100;
      if (t.esJefe) mapa[clave].esJefe = true;
    }
  }

  return Object.values(mapa).sort((a, b) => {
    if (b.total !== a.total) return b.total - a.total;
    return a.nombre.localeCompare(b.nombre);
  });
}

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    if (user.rol !== "superadmin") {
      return NextResponse.json(
        { error: "Acceso restringido a Mesa Directiva (superadmin)" },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const offset = parseInt(searchParams.get("offset") || "0", 10) || 0;
    const seccionParam = (searchParams.get("seccion") || "consolidado").trim();

    const tieneConsolidado = user.rol === "superadmin" || user.permisos.includes("consolidado");
    const seccionesObjetivo =
      seccionParam === "consolidado"
        ? Object.keys(SECCIONES).filter((s) => tieneConsolidado || user.permisos.includes(s))
        : SECCIONES[seccionParam] && (tieneConsolidado || user.permisos.includes(seccionParam))
        ? [seccionParam]
        : [];

    if (seccionesObjetivo.length === 0) {
      return NextResponse.json({ error: "No autorizado para esta sección" }, { status: 403 });
    }

    const rangoActual = obtenerRangoSemana(offset);
    const rangoAnterior = obtenerRangoSemana(offset - 1);

    const inicioActualIso = rangoActual.inicioUtc.toISOString();
    const finActualIso = rangoActual.finUtc.toISOString();
    const inicioPrevIso = rangoAnterior.inicioUtc.toISOString();
    const finPrevIso = rangoAnterior.finUtc.toISOString();

    const [canales, usuarios] = await Promise.all([
      query<{ discord_id: string; nombre: string; avatar_url: string | null }>(
        "SELECT discord_id, nombre, avatar_url FROM canales_trabajador"
      ),
      query<{
        username: string;
        nombre: string | null;
        discord_id: string | null;
        rol: string;
        rango_mecanica: string | null;
        avatar_url: string | null;
      }>("SELECT username, nombre, discord_id, rol, rango_mecanica, avatar_url FROM usuarios"),
    ]);

    const trabajadoresActivos: Record<string, { nombre: string; avatar_url?: string | null }> = {};
    for (const c of canales) {
      trabajadoresActivos[c.discord_id] = { nombre: c.nombre, avatar_url: c.avatar_url || null };
    }

    const usuariosDb: Record<string, { rol: string; avatar_url?: string | null; rango_mecanica?: string | null }> = {};
    for (const u of usuarios) {
      const asignar = (clave: string) => {
        const actual = usuariosDb[clave];
        if (!actual) {
          usuariosDb[clave] = {
            rol: u.rol,
            avatar_url: u.avatar_url || null,
            rango_mecanica: u.rango_mecanica || null,
          };
        } else {
          if (actual.rol === "trabajador" || (actual.rol === "jefe" && u.rol === "superadmin")) {
            actual.rol = u.rol;
          }
          if (!actual.avatar_url && u.avatar_url) actual.avatar_url = u.avatar_url;
          if (!actual.rango_mecanica && u.rango_mecanica) actual.rango_mecanica = u.rango_mecanica;
        }
      };
      if (u.username) asignar(u.username.toLowerCase().trim());
      if (u.nombre) asignar(u.nombre.toLowerCase().trim());
      if (u.discord_id) asignar(u.discord_id.trim());
    }

    // Calcular semana seleccionada y semana anterior en paralelo
    const [listasActual, listasAnterior] = await Promise.all([
      Promise.all(
        seccionesObjetivo.map((sec) =>
          calcularNominaParaSeccion(sec, inicioActualIso, finActualIso, {}, trabajadoresActivos, usuariosDb)
        )
      ),
      Promise.all(
        seccionesObjetivo.map((sec) =>
          calcularNominaParaSeccion(sec, inicioPrevIso, finPrevIso, {}, trabajadoresActivos, usuariosDb)
        )
      ),
    ]);

    const actual = consolidarListas(listasActual);
    const anterior = consolidarListas(listasAnterior);

    const mapaAnterior = new Map<string, TrabajadorNomina>();
    for (const t of anterior) {
      const clave = (t.discord_id || t.nombre).trim().toLowerCase();
      mapaAnterior.set(clave, t);
      mapaAnterior.set(t.nombre.trim().toLowerCase(), t);
    }

    const conPago = actual.filter((t) => t.total > 0);
    const sinActividad = actual
      .filter((t) => t.total === 0 && t.nServicios === 0)
      .sort((a, b) => a.nombre.localeCompare(b.nombre));

    const reincidentes: TrabajadorNomina[] = [];
    const nuevosEnCero: TrabajadorNomina[] = [];
    const horasSinProduccion: TrabajadorNomina[] = [];
    const salenListaRoja: TrabajadorNomina[] = [];

    for (const t of sinActividad) {
      const prev =
        mapaAnterior.get((t.discord_id || "").trim().toLowerCase()) ||
        mapaAnterior.get(t.nombre.trim().toLowerCase());
      const prevSinProduccion = !prev || (prev.total === 0 && prev.nServicios === 0);

      if (t.horas > 0) {
        horasSinProduccion.push(t);
      } else if (prevSinProduccion) {
        reincidentes.push(t);
      } else {
        nuevosEnCero.push(t);
      }
    }

    for (const t of actual) {
      if (t.total > 0 || t.nServicios > 0) {
        const prev =
          mapaAnterior.get((t.discord_id || "").trim().toLowerCase()) ||
          mapaAnterior.get(t.nombre.trim().toLowerCase());
        if (prev && prev.total === 0 && prev.nServicios === 0) {
          salenListaRoja.push(t);
        }
      }
    }

    salenListaRoja.sort((a, b) => a.nombre.localeCompare(b.nombre));

    return NextResponse.json({
      periodo: {
        offset,
        seccion: seccionParam,
        seccionNombre:
          seccionParam === "consolidado"
            ? "Todas las Áreas"
            : SECCIONES[seccionParam]?.nombre_visible || seccionParam,
        fechaInicioLarga: formatoFechaLargaEs(rangoActual.inicioLocal),
        fechaFinLarga: formatoFechaLargaEs(rangoActual.finLocal),
        rangoTexto: `${formatoFechaCorta(rangoActual.inicioLocal)} al ${formatoFechaHora(rangoActual.finLocal)}`,
      },
      conPago,
      sinActividad,
      reincidentes,
      nuevosEnCero,
      horasSinProduccion,
      salenListaRoja,
      todos: actual,
    });
  } catch (error: any) {
    console.error("Error en /api/nomina/reporte-discord:", error);
    return NextResponse.json(
      { error: error.message || "Error al generar reporte para Discord" },
      { status: 500 }
    );
  }
}
