export type RangoMecanicaKey =
  | "enc_mecanica"
  | "mecanico_experto"
  | "mecanico"
  | "mecanico_aprendiz";

export interface RangoMecanicaConfig {
  key: RangoMecanicaKey;
  nombre: string;
  sueldo_base: number;
  comision: number;
  orden: number;
}

export const RANGOS_MECANICA: Record<RangoMecanicaKey, RangoMecanicaConfig> = {
  enc_mecanica: {
    key: "enc_mecanica",
    nombre: "Enc. de Mecánica",
    sueldo_base: 30000,
    comision: 0.50,
    orden: 1,
  },
  mecanico_experto: {
    key: "mecanico_experto",
    nombre: "Mecánico Experto",
    sueldo_base: 20000,
    comision: 0.50,
    orden: 2,
  },
  mecanico: {
    key: "mecanico",
    nombre: "Mecánico",
    sueldo_base: 20000,
    comision: 0.45,
    orden: 3,
  },
  mecanico_aprendiz: {
    key: "mecanico_aprendiz",
    nombre: "Mecánico Aprendiz",
    sueldo_base: 20000,
    comision: 0.40,
    orden: 4,
  },
};

export const RANGOS_MECANICA_LISTA: RangoMecanicaConfig[] = Object.values(RANGOS_MECANICA).sort(
  (a, b) => a.orden - b.orden
);

export function esRangoMecanicaValido(val: unknown): val is RangoMecanicaKey {
  return typeof val === "string" && val in RANGOS_MECANICA;
}

export function obtenerConfigRangoMecanica(
  rango?: string | null,
  rol?: string | null
): RangoMecanicaConfig {
  if (esRangoMecanicaValido(rango)) {
    return RANGOS_MECANICA[rango];
  }
  if (rol === "superadmin" || rol === "jefe") {
    return RANGOS_MECANICA.enc_mecanica;
  }
  return RANGOS_MECANICA.mecanico;
}

export function obtenerPorcentajeComision(
  seccion: string,
  rol?: string | null,
  rangoMecanica?: string | null
): number {
  if (seccion === "mecanica") {
    return obtenerConfigRangoMecanica(rangoMecanica, rol).comision;
  }
  const esJefe = rol === "superadmin" || rol === "jefe";
  if (esJefe) {
    return PORCENTAJES_JEFE[seccion] ?? SECCIONES[seccion]?.comision_servicio ?? 0.3;
  }
  return SECCIONES[seccion]?.comision_servicio ?? 0.3;
}

export interface SeccionConfig {
  nombre_visible: string;
  rol_jefe: string[];
  tarifa_hora: number;
  comision_servicio: number;
  usa_sueldo_base: boolean;
}

export const SECCIONES: Record<string, SeccionConfig> = {
  mecanica: {
    nombre_visible: "Mecánica",
    rol_jefe: ["Encargado de mecanicos", "Jefe Mecanicos", "Jefe de Mecánico", "Jefe Mecánica", "Enc. de Mecánico"],
    tarifa_hora: 0,
    comision_servicio: 0.45,
    usa_sueldo_base: true,
  },
  bar: {
    nombre_visible: "Bar / Comida",
    rol_jefe: ["Jefe Bar", "Jefe de Barra", "Enc. de BAR"],
    tarifa_hora: 0,
    comision_servicio: 0.40,
    usa_sueldo_base: false,
  },
  tatuajes: {
    nombre_visible: "Tatuajes",
    rol_jefe: ["Jefe Tatuador", "Jefe Tatuajes", "Enc. de Tattoo"],
    tarifa_hora: 0,
    comision_servicio: 0.30,
    usa_sueldo_base: false,
  },
  show: {
    nombre_visible: "Bailarinas / Show",
    rol_jefe: ["Jefe Bailarina", "Jefa de Bailarinas", "Jefe Show"],
    tarifa_hora: 0,
    comision_servicio: 0.35,
    usa_sueldo_base: false,
  },
  coleccionables: {
    nombre_visible: "Coleccionables",
    rol_jefe: ["Encargado de Coleccionables", "Jefe Coleccionables", "Liderazgo SAMCRO", "Dueños", "Sub dueño"],
    tarifa_hora: 0,
    comision_servicio: 0.10,
    usa_sueldo_base: false,
  },
};

export const SUELDO_BASE_TRABAJADOR = 20000;
export const SUELDO_BASE_JEFE = 30000;
export const HORAS_MINIMAS_SUELDO_BASE = 10.0;

export const PORCENTAJES_JEFE: Record<string, number> = {
  mecanica: 0.50,
  tatuajes: 0.40,
  bar: 0.50,
  show: 0.40,
  coleccionables: 0.10,
};

export const DIA_CIERRE_SEMANA = 6;
export const HORA_CIERRE_SEMANA = "16:00";
export const ZONA_HORARIA = "America/Santiago";
