import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { SECCIONES } from "@/lib/config";
import { query } from "@/lib/db";
import {
  obtenerRangoSemana,
  formatoFechaCorta,
  formatoFechaHora,
  calcularNominaParaSeccion,
} from "@/lib/nomina";
import { obtenerTrabajadorSemana } from "@/lib/trabajadorSemana";

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const offset = parseInt(searchParams.get("offset") || "0", 10) || 0;

    const { inicioUtc, finUtc, inicioLocal, finLocal } = obtenerRangoSemana(offset);
    const inicioUtcIso = inicioUtc.toISOString();
    const finUtcIso = finUtc.toISOString();

    const tieneAccesoAreas =
      user.rol === "superadmin" ||
      (user.rol === "jefe" &&
        (user.permisos.includes("consolidado") ||
          Object.keys(SECCIONES).some((s) => user.permisos.includes(s))));

    // Lista de semanas disponibles (-7 a 0)
    const semanasDisponibles = [];
    for (let o = 0; o >= -7; o--) {
      const rango = obtenerRangoSemana(o);
      let label = "";
      if (o === 0) {
        label = `Semana Actual (${formatoFechaCorta(rango.inicioLocal)} - ${formatoFechaCorta(rango.finLocal)})`;
      } else if (o === -1) {
        label = `Semana Anterior (${formatoFechaCorta(rango.inicioLocal)} - ${formatoFechaCorta(rango.finLocal)})`;
      } else {
        label = `Hace ${-o} semanas (${formatoFechaCorta(rango.inicioLocal)} - ${formatoFechaCorta(rango.finLocal)})`;
      }

      semanasDisponibles.push({
        offset: o,
        label,
        rango: `${formatoFechaHora(rango.inicioLocal)} al ${formatoFechaHora(rango.finLocal)}`,
        es_actual: o === 0,
      });
    }

    const infoSemana = {
      offset,
      inicio_local: formatoFechaHora(inicioLocal),
      fin_local: formatoFechaHora(finLocal),
      rango_texto: `${formatoFechaCorta(inicioLocal)} al ${formatoFechaHora(finLocal)}`,
      es_actual: offset === 0,
      semanas: semanasDisponibles,
    };

    const data: Record<string, any> = {};

    // Si es trabajador sin permisos de directiva, no exponer nóminas ni turnos activos de otros miembros
    if (!tieneAccesoAreas) {
      for (const seccionKey of Object.keys(SECCIONES)) {
        data[seccionKey] = [];
      }
      data["_turnos_activos"] = [];
      data["_trabajador_semana"] = null;
      data["_info_semana"] = infoSemana;
      return NextResponse.json(data);
    }

    // Consultas base en paralelo para acelerar la carga
    const [checklistRows, canales, usuarios, resumenSemana, turnos] = await Promise.all([
      query<{
        seccion: string;
        nombre: string;
        pagado_por: string;
        pagado_en: string;
      }>("SELECT seccion, nombre, pagado_por, pagado_en FROM checklist_pagos WHERE semana_inicio = $1", [
        inicioUtcIso,
      ]),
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
      obtenerTrabajadorSemana(offset).catch((errRank) => {
        console.warn("Aviso al calcular ranking de trabajador de la semana:", errRank);
        return null;
      }),
      offset === 0
        ? query<{
            discord_id: string;
            nombre: string;
            seccion: string;
            canal_id: string;
            hora_inicio: string;
          }>("SELECT discord_id, nombre, seccion, canal_id, hora_inicio FROM turnos_activos ORDER BY hora_inicio ASC")
        : Promise.resolve([]),
    ]);

    const checklist: Record<string, { pagado_por?: string; pagado_en?: string }> = {};
    for (const r of checklistRows) {
      checklist[`${r.seccion}_${r.nombre}`] = {
        pagado_por: r.pagado_por,
        pagado_en: r.pagado_en,
      };
    }

    const trabajadoresActivos: Record<string, { nombre: string; avatar_url?: string | null }> = {};
    for (const c of canales) {
      trabajadoresActivos[c.discord_id] = { nombre: c.nombre, avatar_url: c.avatar_url || null };
    }

    const usuariosDb: Record<string, { rol: string; avatar_url?: string | null; rango_mecanica?: string | null }> = {};
    for (const u of usuarios) {
      const rol = u.rol;
      const avatar_url = u.avatar_url || null;
      const rango_mecanica = u.rango_mecanica || null;
      const asignar = (clave: string) => {
        const actual = usuariosDb[clave];
        if (!actual) {
          usuariosDb[clave] = { rol, avatar_url, rango_mecanica };
        } else {
          if (actual.rol === "trabajador" || (actual.rol === "jefe" && rol === "superadmin")) {
            actual.rol = rol;
          }
          if (!actual.avatar_url && avatar_url) {
            actual.avatar_url = avatar_url;
          }
          if (!actual.rango_mecanica && rango_mecanica) {
            actual.rango_mecanica = rango_mecanica;
          }
        }
      };

      if (u.username) asignar(u.username.toLowerCase().trim());
      if (u.nombre) asignar(u.nombre.toLowerCase().trim());
      if (u.discord_id) asignar(u.discord_id.trim());
    }

    const campeonNombre = resumenSemana?.ganador ? resumenSemana.ganador.nombre : null;

    // Calcular nómina por sección permitida en paralelo
    const seccionesEntries = await Promise.all(
      Object.keys(SECCIONES).map(async (seccionKey) => {
        const tieneAcceso =
          user.rol === "superadmin" ||
          user.permisos.includes("consolidado") ||
          user.permisos.includes(seccionKey);

        if (!tieneAcceso) {
          return [seccionKey, []] as const;
        }

        const nominaSeccion = await calcularNominaParaSeccion(
          seccionKey,
          inicioUtcIso,
          finUtcIso,
          checklist,
          trabajadoresActivos,
          usuariosDb,
          campeonNombre
        );
        return [seccionKey, nominaSeccion] as const;
      })
    );

    for (const [seccionKey, nominaSeccion] of seccionesEntries) {
      data[seccionKey] = nominaSeccion;
    }

    data["_trabajador_semana"] = resumenSemana;
    data["_turnos_activos"] = turnos;
    data["_info_semana"] = infoSemana;

    return NextResponse.json(data);
  } catch (error: any) {
    console.error("Error en /api/nomina:", error);
    return NextResponse.json({ error: error.message || "Error al calcular nómina" }, { status: 500 });
  }
}
