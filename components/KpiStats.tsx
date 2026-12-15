"use client";

import React from "react";
import { TrabajadorNomina } from "@/lib/nomina";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faDollarSign,
  faClock,
  faWrench,
  faVault,
} from "@fortawesome/free-solid-svg-icons";

interface KpiStatsProps {
  trabajadores: TrabajadorNomina[];
  turnosActivosCount: number;
  onOpenTurnos?: () => void;
}

export function formatPeso(n: number): string {
  return `$${Math.round(n).toLocaleString("es-CL")}`;
}

export function KpiStats({ trabajadores, turnosActivosCount, onOpenTurnos }: KpiStatsProps) {
  const totalPagar = trabajadores.reduce((sum, t) => sum + (t.total || 0), 0);
  const totalVentas = trabajadores.reduce((sum, t) => sum + (t.ventas || 0), 0);
  const cajaNetaClub = totalVentas - totalPagar;
  const totalHoras = trabajadores.reduce((sum, t) => sum + (t.horas || 0), 0);
  const totalServicios = trabajadores.reduce((sum, t) => sum + (t.nServicios || 0), 0);
  const totalConPago = trabajadores.filter((t) => t.total > 0).length;
  const totalPagados = trabajadores.filter((t) => t.total > 0 && t.pagado).length;
  const porcentajePagado = totalConPago > 0 ? Math.round((totalPagados / totalConPago) * 100) : 0;

  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {/* 1. Caja Neta Club */}
      <div className="samcro-card rounded-2xl p-4 transition-colors">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Caja Neta Club
          </span>
          <FontAwesomeIcon icon={faVault} className="h-3.5 w-3.5 text-emerald-400/80" />
        </div>
        <p
          className={`mt-2 text-2xl font-black tracking-tight tabular-nums ${
            cajaNetaClub >= 0 ? "text-emerald-400" : "text-red-400"
          }`}
        >
          {formatPeso(cajaNetaClub)}
        </p>
        <p className="mt-1.5 text-[11px] font-medium text-slate-400">
          Ventas brutas: <span className="font-semibold text-slate-200">{formatPeso(totalVentas)}</span>
        </p>
      </div>

      {/* 2. Total a Liquidar + Progreso de Pagos integrado */}
      <div className="samcro-card rounded-2xl p-4 transition-colors">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Total a Liquidar
          </span>
          <FontAwesomeIcon icon={faDollarSign} className="h-3.5 w-3.5 text-amber-400/90" />
        </div>
        <p className="mt-2 text-2xl font-black tracking-tight tabular-nums text-amber-300">
          {formatPeso(totalPagar)}
        </p>
        <div className="mt-2 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>
              Pagados:{" "}
              <span className="font-bold text-emerald-400">
                {totalPagados}/{totalConPago}
              </span>
            </span>
            <span className="font-semibold text-slate-300">{porcentajePagado}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all duration-300"
              style={{ width: `${porcentajePagado}%` }}
            />
          </div>
        </div>
      </div>

      {/* 3. Horas Turnos + En Vivo */}
      <div
        onClick={onOpenTurnos}
        className={`samcro-card rounded-2xl p-4 transition-colors ${
          onOpenTurnos ? "cursor-pointer" : ""
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Horas en Turno
          </span>
          <FontAwesomeIcon icon={faClock} className="h-3.5 w-3.5 text-sky-400/80" />
        </div>
        <p className="mt-2 text-2xl font-black tracking-tight tabular-nums text-slate-100">
          {Math.round(totalHoras * 10) / 10}{" "}
          <span className="text-xs font-bold text-slate-400">hrs</span>
        </p>
        <div className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
          <span
            className={`h-2 w-2 rounded-full ${
              turnosActivosCount > 0 ? "bg-emerald-400 radar-live" : "bg-slate-600"
            }`}
          />
          <span className={turnosActivosCount > 0 ? "text-emerald-400 font-semibold" : ""}>
            {turnosActivosCount} {turnosActivosCount === 1 ? "turno en vivo" : "turnos en vivo"}
          </span>
        </div>
      </div>

      {/* 4. Trabajos & Plantilla */}
      <div className="samcro-card rounded-2xl p-4 transition-colors">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Trabajos & Plantilla
          </span>
          <FontAwesomeIcon icon={faWrench} className="h-3.5 w-3.5 text-purple-400/80" />
        </div>
        <p className="mt-2 text-2xl font-black tracking-tight tabular-nums text-slate-100">
          {totalServicios}{" "}
          <span className="text-xs font-bold text-slate-400">servicios</span>
        </p>
        <p className="mt-1.5 text-[11px] font-medium text-slate-400">
          <span className="font-semibold text-slate-200">{trabajadores.length}</span> miembros en nómina
        </p>
      </div>
    </div>
  );
}
