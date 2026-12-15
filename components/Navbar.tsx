"use client";

import React from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCalendarDays,
  faPlus,
  faBars,
} from "@fortawesome/free-solid-svg-icons";

interface NavbarProps {
  titulo: string;
  rangoTexto?: string;
  semanas: Array<{ offset: number; label: string; rango: string; es_actual: boolean }>;
  currentOffset: number;
  mostrarBotonBitacora?: boolean;
  onSelectOffset: (offset: number) => void;
  onOpenMobileMenu: () => void;
  onOpenSubirBitacora?: () => void;
}

export function Navbar({
  titulo,
  rangoTexto,
  semanas,
  currentOffset,
  mostrarBotonBitacora = true,
  onSelectOffset,
  onOpenMobileMenu,
  onOpenSubirBitacora,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#07080b]/85 backdrop-blur-xl px-4 py-3 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
        {/* Izquierda: Menú móvil + Título y Periodo limpio */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="lg:hidden flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-300 hover:border-amber-500/40 hover:text-amber-300 cursor-pointer"
            aria-label="Abrir menú"
          >
            <FontAwesomeIcon icon={faBars} className="h-4 w-4" />
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm sm:text-base font-black tracking-tight text-slate-100">
                {titulo}
              </h1>
              {currentOffset === 0 && (
                <span className="hidden sm:inline-flex items-center rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400 border border-emerald-500/20">
                  En curso
                </span>
              )}
            </div>
            <p className="truncate text-[11px] text-slate-400 font-medium">
              {rangoTexto ? `${rangoTexto} · Corte Dom 16:00` : "Corte semanal: Domingos 16:00 hrs"}
            </p>
          </div>
        </div>

        {/* Derecha: Selector de semana + Acción rápida */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative flex items-center">
            <FontAwesomeIcon
              icon={faCalendarDays}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-amber-400/90"
            />
            <select
              value={currentOffset}
              onChange={(e) => onSelectOffset(Number(e.target.value))}
              className="appearance-none rounded-xl border border-white/10 bg-[#0d1017] py-2 pl-9 pr-7 text-xs font-semibold text-slate-200 outline-none transition hover:border-amber-500/40 focus:border-amber-500 cursor-pointer max-w-[175px] sm:max-w-none"
            >
              {semanas.map((s) => (
                <option key={s.offset} value={s.offset} className="bg-[#0f1218] text-slate-100">
                  {s.label}
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[9px] text-slate-400">
              ▼
            </span>
          </div>

          {mostrarBotonBitacora && onOpenSubirBitacora && (
            <button
              type="button"
              onClick={onOpenSubirBitacora}
              title="Registrar turno o servicio en Mi Bitácora"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-amber-500 px-3 sm:px-3.5 text-xs font-black uppercase tracking-wider text-slate-950 transition hover:bg-amber-400 cursor-pointer shadow-md shadow-amber-500/15"
            >
              <FontAwesomeIcon icon={faPlus} className="h-3 w-3" />
              <span className="hidden sm:inline">Registrar</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
