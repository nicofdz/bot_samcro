"use client";

import React from "react";
import { UserSession } from "@/lib/auth";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faChartPie,
  faClipboardList,
  faTowerBroadcast,
  faCrown,
  faGear,
  faKey,
  faRightFromBracket,
  faShieldHalved,
  faUser,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";

export type VistaPrincipal = "nomina" | "bitacora" | "turnos" | "honor" | "admin";

interface SidebarProps {
  user: UserSession;
  vistaActiva: VistaPrincipal;
  tienePermisosAreas: boolean;
  turnosActivosCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectVista: (vista: VistaPrincipal) => void;
  onOpenPerfilModal: () => void;
  onOpenPasswordModal: () => void;
  onLogout: () => void;
}

function obtenerIniciales(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  if (partes.length >= 2) return `${partes[0][0]}${partes[1][0]}`.toUpperCase();
  return nombre.trim().slice(0, 2).toUpperCase() || "?";
}

export function Sidebar({
  user,
  vistaActiva,
  tienePermisosAreas,
  turnosActivosCount,
  mobileOpen,
  onCloseMobile,
  onSelectVista,
  onOpenPerfilModal,
  onOpenPasswordModal,
  onLogout,
}: SidebarProps) {
  const navOperacion: Array<{
    key: VistaPrincipal;
    label: string;
    icon: any;
    visible: boolean;
    badgeCount?: number;
    highlightCrown?: boolean;
  }> = [
    {
      key: "nomina",
      label: "Nómina y Pagos",
      icon: faChartPie,
      visible: tienePermisosAreas,
    },
    {
      key: "bitacora",
      label: "Mi Bitácora",
      icon: faClipboardList,
      visible: true,
    },
    {
      key: "turnos",
      label: "Turnos en Vivo",
      icon: faTowerBroadcast,
      visible: tienePermisosAreas,
      badgeCount: turnosActivosCount,
    },
    {
      key: "honor",
      label: "Cuadro de Honor",
      icon: faCrown,
      visible: true,
      highlightCrown: true,
    },
  ];

  const handleNavClick = (vista: VistaPrincipal) => {
    onSelectVista(vista);
    onCloseMobile();
  };

  const contenidoSidebar = (
    <div className="flex h-full flex-col bg-[#0a0c11] border-r border-white/[0.07]">
      {/* Brand */}
      <div className="flex items-center justify-between px-5 py-5 border-b border-white/[0.06]">
        <div className="flex items-center gap-3">
          <img
            src="/Sons-of-Anarchy-Logo.png"
            alt="SAMCRO Logo"
            className="h-9 w-auto object-contain drop-shadow-[0_2px_8px_rgba(245,158,11,0.28)]"
            onError={(e) => {
              (e.target as HTMLElement).style.display = "none";
            }}
          />
          <div>
            <div className="text-sm font-black tracking-wider gold-gradient-text leading-none">
              SAMCRO MC
            </div>
            <div className="mt-1 text-[10px] font-bold uppercase tracking-widest text-slate-500">
              Redwood Original
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/5 hover:text-white cursor-pointer"
          aria-label="Cerrar menú"
        >
          <FontAwesomeIcon icon={faXmark} className="h-4 w-4" />
        </button>
      </div>

      {/* Navegación principal */}
      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        <div>
          <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
            Operación
          </div>
          <div className="space-y-1">
            {navOperacion
              .filter((item) => item.visible)
              .map((item) => {
                const activa = vistaActiva === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleNavClick(item.key)}
                    className={`w-full flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-bold transition-all cursor-pointer ${
                      activa
                        ? "bg-amber-500/15 text-amber-300 border border-amber-500/30 shadow-sm"
                        : "text-slate-400 border border-transparent hover:bg-white/[0.04] hover:text-slate-100"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <FontAwesomeIcon
                        icon={item.icon}
                        className={`h-3.5 w-3.5 ${
                          activa
                            ? "text-amber-400"
                            : item.highlightCrown
                            ? "text-amber-500/70"
                            : "text-slate-500"
                        }`}
                      />
                      <span>{item.label}</span>
                    </span>

                    {typeof item.badgeCount === "number" && (
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-black ${
                          item.badgeCount > 0
                            ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                            : "bg-white/5 text-slate-500"
                        }`}
                      >
                        {item.badgeCount > 0 && (
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 radar-live" />
                        )}
                        {item.badgeCount}
                      </span>
                    )}
                  </button>
                );
              })}
          </div>
        </div>

        {/* Sección Sistema (solo superadmin) */}
        {user.rol === "superadmin" && (
          <div>
            <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
              Sistema
            </div>
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => handleNavClick("admin")}
                className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-bold transition-all cursor-pointer ${
                  vistaActiva === "admin"
                    ? "bg-amber-500/15 text-amber-300 border border-amber-500/30 shadow-sm"
                    : "text-slate-400 border border-transparent hover:bg-white/[0.04] hover:text-slate-100"
                }`}
              >
                <FontAwesomeIcon
                  icon={faGear}
                  className={`h-3.5 w-3.5 ${vistaActiva === "admin" ? "text-amber-400" : "text-slate-500"}`}
                />
                <span>Administración</span>
              </button>
            </div>
          </div>
        )}
      </nav>

      {/* Footer de Usuario */}
      <div className="border-t border-white/[0.06] p-3 space-y-2 bg-black/30">
        <button
          type="button"
          onClick={() => {
            onOpenPerfilModal();
            onCloseMobile();
          }}
          title="Editar Mi Perfil"
          className="group w-full flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5 text-left transition hover:border-amber-500/40 hover:bg-white/[0.04] cursor-pointer"
        >
          <div className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-amber-500/40 bg-gradient-to-br from-amber-600/25 to-black">
            {user.avatar_url ? (
              <img src={user.avatar_url} alt={user.username} className="h-full w-full object-cover" />
            ) : (
              <span className="text-xs font-black text-amber-300">
                {obtenerIniciales(user.nombre || user.username)}
              </span>
            )}
            {user.es_trabajador_semana && (
              <div className="absolute -top-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow">
                <FontAwesomeIcon icon={faCrown} className="h-2 w-2" />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-xs font-bold text-slate-100 group-hover:text-amber-300 transition">
                {user.nombre || user.username}
              </span>
              {user.rol === "superadmin" ? (
                <FontAwesomeIcon icon={faShieldHalved} className="h-2.5 w-2.5 shrink-0 text-amber-400" />
              ) : (
                <FontAwesomeIcon icon={faUser} className="h-2.5 w-2.5 shrink-0 text-emerald-400" />
              )}
            </div>
            <div className="truncate text-[10px] font-semibold text-slate-500 uppercase">
              @{user.username} ·{" "}
              <span className="text-amber-400/80">
                {user.rol === "superadmin" ? "Directiva" : user.rol === "jefe" ? "Oficial" : "Miembro"}
              </span>
            </div>
          </div>
        </button>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => {
              onOpenPasswordModal();
              onCloseMobile();
            }}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.02] py-1.5 text-[11px] font-semibold text-slate-400 hover:border-amber-500/30 hover:text-amber-300 transition cursor-pointer"
          >
            <FontAwesomeIcon icon={faKey} className="h-3 w-3" />
            <span>Clave</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-red-500/20 bg-red-950/20 py-1.5 text-[11px] font-semibold text-red-400 hover:bg-red-950/40 hover:text-red-300 transition cursor-pointer"
          >
            <FontAwesomeIcon icon={faRightFromBracket} className="h-3 w-3" />
            <span>Salir</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Sidebar fijo en Desktop */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:block lg:w-60">
        {contenidoSidebar}
      </aside>

      {/* Drawer en Móvil */}
      {mobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm lg:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="h-full w-64 max-w-[82vw] shadow-2xl"
          >
            {contenidoSidebar}
          </div>
        </div>
      )}
    </>
  );
}
