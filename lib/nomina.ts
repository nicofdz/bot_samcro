import {
  SECCIONES,
  SUELDO_BASE_TRABAJADOR,
  SUELDO_BASE_JEFE,
  HORAS_MINIMAS_SUELDO_BASE,
  DIA_CIERRE_SEMANA,
  HORA_CIERRE_SEMANA,
  ZONA_HORARIA,
  RANGOS_MECANICA,
  esRangoMecanicaValido,
  obtenerConfigRangoMecanica,
} from "./config";
import { query } from "./db";

export interface RangoSemana {
  offset: number;
  inicio_utc: string;
  fin_utc: string;
  inicio_local_str: string;
  fin_local_str: string;
  rango_texto: string;
  es_actual: boolean;
  semanas: Array<{
    offset: number;
    label: string;
    rango: string;
    es_actual: boolean;
  }>;
}

function getZonedParts(date: Date, timeZone: string) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = formatter.formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value || 0);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour") === 24 ? 0 : get("hour"),
    minute: get("minute"),
    second: get("second"),
  };
}

function getTimeZoneOffsetMs(date: Date, timeZone: string): number {
  const p = getZonedParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - date.getTime();
}

function zonedWallTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string
): Date {
  const guessMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const offset1 = getTimeZoneOffsetMs(new Date(guessMs), timeZone);
  const adjustedMs = guessMs - offset1;
  const offset2 = getTimeZoneOffsetMs(new Date(adjustedMs), timeZone);
  return new Date(guessMs - offset2);
}

export function obtenerRangoSemana(offset: number = 0): {
  inicioUtc: Date;
  finUtc: Date;
  inicioLocal: Date;
  finLocal: Date;
} {
  // Configuración de cierre: Domingo 16:00 hora local de ZONA_HORARIA (con soporte DST real)
  const [cierreH, cierreM] = HORA_CIERRE_SEMANA.split(":").map(Number);
  const ahora = new Date();
  const localAhora = getZonedParts(ahora, ZONA_HORARIA);

  // En config DIA_CIERRE_SEMANA = 6 (formato Python: 0=Lun..6=Dom) -> JS: 0=Dom..6=Sab
  const targetJsDay = (DIA_CIERRE_SEMANA + 1) % 7;
  const diaSemanaLocal = new Date(Date.UTC(localAhora.year, localAhora.month - 1, localAhora.day)).getUTCDay();
  const diasHastaCierre = (targetJsDay - diaSemanaLocal + 7) % 7;

  const finLocal = new Date(
    Date.UTC(localAhora.year, localAhora.month - 1, localAhora.day + diasHastaCierre, cierreH, cierreM, 0, 0)
  );

  let finUtc = zonedWallTimeToUtc(
    finLocal.getUTCFullYear(),
    finLocal.getUTCMonth() + 1,
    finLocal.getUTCDate(),
    cierreH,
    cierreM,
    ZONA_HORARIA
  );

  if (finUtc.getTime() <= ahora.getTime()) {
    finLocal.setUTCDate(finLocal.getUTCDate() + 7);
    finUtc = zonedWallTimeToUtc(
      finLocal.getUTCFullYear(),
      finLocal.getUTCMonth() + 1,
      finLocal.getUTCDate(),
      cierreH,
      cierreM,
      ZONA_HORARIA
    );
  }

  if (offset !== 0) {
    finLocal.setUTCDate(finLocal.getUTCDate() + offset * 7);
    finUtc = zonedWallTimeToUtc(
      finLocal.getUTCFullYear(),
      finLocal.getUTCMonth() + 1,
      finLocal.getUTCDate(),
      cierreH,
      cierreM,
      ZONA_HORARIA
    );
  }

  const inicioLocal = new Date(finLocal);
  inicioLocal.setUTCDate(inicioLocal.getUTCDate() - 7);
  const inicioUtc = zonedWallTimeToUtc(
    inicioLocal.getUTCFullYear(),
    inicioLocal.getUTCMonth() + 1,
    inicioLocal.getUTCDate(),
    cierreH,
    cierreM,
    ZONA_HORARIA
  );

  return { inicioUtc, finUtc, inicioLocal, finLocal };
}

export function formatoFechaCorta(d: Date): string {
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}`;
}

export function formatoFechaHora(d: Date): string {
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

export interface TrabajadorNomina {
  nombre: string;
  horas: number;
  pagoHoras: number;
  nServicios: number;
  ventas: number;
  comisiones: number;
  total: number;
  esJefe: boolean;
  rangoMecanica?: string | null;
  pagado: boolean;
  pagado_por?: string | null;
  discord_id?: string;
  esTrabajadorSemana?: boolean;
  avatar_url?: string | null;
}

export async function calcularNominaParaSeccion(
  seccionKey: string,
  inicioUtcIso: string,
  finUtcIso: string,
  checklist: Record<string, { pagado_por?: string }>,
  trabajadoresActivos: Record<string, { nombre: string; avatar_url?: string | null }>,
  usuariosDb: Record<string, { rol: string; avatar_url?: string | null; rango_mecanica?: string | null }>,
  campeonSemanaNombre?: string | null
): Promise<TrabajadorNomina[]> {
  const seccionCfg = SECCIONES[seccionKey];
  if (!seccionCfg) return [];

  const registros = await query<{
    discord_id: string;
    nombre: string;
    tipo: string;
    horas: number;
    monto: number;
    comision: number;
  }>(
    `SELECT discord_id, nombre, tipo, COALESCE(horas, 0) as horas, COALESCE(monto, 0) as monto, COALESCE(comision, 0) as comision
     FROM registros
     WHERE seccion = $1 AND creado_en >= $2 AND creado_en < $3 AND validado = 1
     ORDER BY creado_en ASC`,
    [seccionKey, inicioUtcIso, finUtcIso]
  );

  const mapa: Record<
    string,
    {
      nombre: string;
      horas: number;
      nServicios: number;
      montoServicios: number;
      pagoComisiones: number;
      esJefe: boolean;
      discord_id: string;
    }
  > = {};

  // Incluir trabajadores con bitácora registrada aunque tengan $0
  for (const [did, info] of Object.entries(trabajadoresActivos)) {
    mapa[did] = {
      nombre: info.nombre,
      horas: 0,
      nServicios: 0,
      montoServicios: 0,
      pagoComisiones: 0,
      esJefe: false,
      discord_id: did,
    };
  }

  // Acumular registros
  for (const r of registros) {
    const did = r.discord_id || r.nombre;
    if (!mapa[did]) {
      mapa[did] = {
        nombre: r.nombre,
        horas: 0,
        nServicios: 0,
        montoServicios: 0,
        pagoComisiones: 0,
        esJefe: false,
        discord_id: did,
      };
    }

    if (r.tipo === "horas") {
      mapa[did].horas += Number(r.horas || 0);
    } else {
      mapa[did].nServicios += 1;
      mapa[did].montoServicios += Number(r.monto || 0);
      mapa[did].pagoComisiones += Number(r.comision || 0);
    }
  }

  const resultado: TrabajadorNomina[] = [];

  for (const [did, datos] of Object.entries(mapa)) {
    const userDb = usuariosDb[datos.nombre.toLowerCase().trim()] || usuariosDb[did];
    const esJefe = userDb?.rol === "superadmin" || userDb?.rol === "jefe";
    const avatarUrl = userDb?.avatar_url || trabajadoresActivos[did]?.avatar_url || null;
    const rangoMecCfg = obtenerConfigRangoMecanica(userDb?.rango_mecanica, userDb?.rol);
    const rangoMecanicaVisible = esRangoMecanicaValido(userDb?.rango_mecanica)
      ? RANGOS_MECANICA[userDb!.rango_mecanica!].nombre
      : null;

    let pagoHoras = 0;
    if (seccionKey === "mecanica") {
      pagoHoras = datos.horas >= HORAS_MINIMAS_SUELDO_BASE ? rangoMecCfg.sueldo_base : 0;
    } else if (esJefe) {
      pagoHoras = datos.horas >= HORAS_MINIMAS_SUELDO_BASE ? SUELDO_BASE_JEFE : 0;
    } else if (seccionCfg.usa_sueldo_base) {
      pagoHoras = datos.horas >= HORAS_MINIMAS_SUELDO_BASE ? SUELDO_BASE_TRABAJADOR : 0;
    } else {
      pagoHoras = Math.round(datos.horas * (seccionCfg.tarifa_hora || 0));
    }

    const ventas = Math.round(datos.montoServicios * 100) / 100;
    const comisiones = Math.round(datos.pagoComisiones * 100) / 100;
    const total = Math.round((pagoHoras + comisiones) * 100) / 100;

    const checklistKey = `${seccionKey}_${datos.nombre}`;
    const pagoInfo = checklist[checklistKey];

    const esCampeon = campeonSemanaNombre
      ? datos.nombre.toLowerCase().trim() === campeonSemanaNombre.toLowerCase().trim() ||
        did === campeonSemanaNombre
      : false;

    resultado.push({
      nombre: datos.nombre,
      horas: Math.round(datos.horas * 100) / 100,
      pagoHoras,
      nServicios: datos.nServicios,
      ventas,
      comisiones,
      total,
      esJefe,
      rangoMecanica: rangoMecanicaVisible,
      pagado: Boolean(pagoInfo),
      pagado_por: pagoInfo?.pagado_por || null,
      discord_id: did,
      esTrabajadorSemana: esCampeon,
      avatar_url: avatarUrl,
    });
  }

  // Ordenar: primero los que tienen total > 0 desc, luego alfabético
  return resultado.sort((a, b) => {
    if (b.total !== a.total) return b.total - a.total;
    return a.nombre.localeCompare(b.nombre);
  });
}
