"use client";

import React, { useState, useEffect, useMemo } from "react";
import { UserSession } from "@/lib/auth";
import { SECCIONES } from "@/lib/config";
import { TrabajadorNomina } from "@/lib/nomina";
import { Sidebar, VistaPrincipal } from "@/components/Sidebar";
import { Navbar } from "@/components/Navbar";
import { KpiStats } from "@/components/KpiStats";
import { NominaTable } from "@/components/NominaTable";
import { DetallesModal } from "@/components/DetallesModal";
import { TurnosActivosView } from "@/components/TurnosActivosView";
import { AdminUsuariosView } from "@/components/AdminUsuariosView";
import { BitacoraTrabajadorView } from "@/components/BitacoraTrabajadorView";
import { LoginModal } from "@/components/LoginModal";
import { CambiarPasswordModal } from "@/components/CambiarPasswordModal";
import { MiPerfilModal } from "@/components/MiPerfilModal";
import { TrabajadorSemanaCard } from "@/components/TrabajadorSemanaCard";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faChartPie,
  faWrench,
  faBeerMugEmpty,
  faPenNib,
  faMusic,
  faGem,
  faCircleNotch,
} from "@fortawesome/free-solid-svg-icons";

const ICONOS_AREA: Record<string, any> = {
  consolidado: faChartPie,
  mecanica: faWrench,
  bar: faBeerMugEmpty,
  tatuajes: faPenNib,
  show: faMusic,
  coleccionables: faGem,
};

const TITULOS_VISTA: Record<VistaPrincipal, string> = {
  nomina: "Nómina y Pagos",
  bitacora: "Mi Bitácora",
  turnos: "Turnos en Vivo",
  honor: "Cuadro de Honor",
  admin: "Administración",
};

export default function DashboardPage() {
  const [user, setUser] = useState<UserSession | null>(null);
  const [verificandoAuth, setVerificandoAuth] = useState(true);

  // Offset de semana (0 = actual, -1 = anterior, etc.)
  const [offset, setOffset] = useState<number>(0);

  // Navegación principal (Sidebar) y área de nómina activa
  const [vistaActiva, setVistaActiva] = useState<VistaPrincipal>("nomina");
  const [areaActiva, setAreaActiva] = useState<string>("consolidado");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Datos de la API
  const [datosNomina, setDatosNomina] = useState<Record<string, any>>({});
  const [cargandoNomina, setCargandoNomina] = useState(false);
  const [errorNomina, setErrorNomina] = useState<string | null>(null);

  // Modales
  const [modalDetalle, setModalDetalle] = useState<{
    seccionKey: string;
    trabajadorNombre: string;
  } | null>(null);
  const [mostrarPasswordModal, setMostrarPasswordModal] = useState(false);
  const [mostrarPerfilModal, setMostrarPerfilModal] = useState(false);

  const inicializarNavegacion = (u: UserSession) => {
    const esDirectiva =
      u.rol === "superadmin" ||
      (u.rol === "jefe" &&
        (u.permisos.includes("consolidado") ||
          Object.keys(SECCIONES).some((s) => u.permisos.includes(s))));

    if (!esDirectiva) {
      setVistaActiva("bitacora");
      return;
    }

    setVistaActiva("nomina");
    if (u.rol === "superadmin" || u.permisos.includes("consolidado")) {
      setAreaActiva("consolidado");
    } else {
      const primerPermiso = Object.keys(SECCIONES).find((s) => u.permisos.includes(s));
      setAreaActiva(primerPermiso || "consolidado");
    }
  };

  // 1. Verificar sesión activa al inicio
  useEffect(() => {
    const verificar = async () => {
      try {
        const res = await fetch("/api/me");
        if (res.ok) {
          const u: UserSession = await res.json();
          setUser(u);
          inicializarNavegacion(u);
        }
      } catch (e) {
        console.error("Error al verificar auth:", e);
      } finally {
        setVerificandoAuth(false);
      }
    };
    verificar();
  }, []);

  // 2. Cargar datos de nómina cada vez que cambia el usuario o el offset
  const cargarNomina = async () => {
    if (!user) return;
    setCargandoNomina(true);
    setErrorNomina(null);
    try {
      const res = await fetch(`/api/nomina?offset=${offset}`);
      if (!res.ok) throw new Error("Error al obtener datos de nómina");
      const data = await res.json();
      setDatosNomina(data);
    } catch (e: any) {
      setErrorNomina(e.message || "Error al cargar nómina");
    } finally {
      setCargandoNomina(false);
    }
  };

  useEffect(() => {
    if (user) {
      cargarNomina();
    }
  }, [user, offset]);

  const semanas = datosNomina["_info_semana"]?.semanas || [
    { offset: 0, label: "Semana Actual", rango: "", es_actual: true },
  ];

  const turnosActivos = datosNomina["_turnos_activos"] || [];

  const tienePermisosAreas = Boolean(
    user &&
      (user.rol === "superadmin" ||
        (user.rol === "jefe" &&
          (user.permisos.includes("consolidado") ||
            Object.keys(SECCIONES).some((s) => user.permisos.includes(s)))))
  );

  // Áreas disponibles dentro de Nómina y Pagos
  const areasDisponibles = useMemo(() => {
    if (!user || !tienePermisosAreas) return [];
    return [
      ...(user.rol === "superadmin" || user.permisos.includes("consolidado")
        ? [{ key: "consolidado", label: "Consolidado", icon: ICONOS_AREA.consolidado }]
        : []),
      ...Object.entries(SECCIONES)
        .filter(([k]) => user.rol === "superadmin" || user.permisos.includes("consolidado") || user.permisos.includes(k))
        .map(([k, v]) => ({ key: k, label: v.nombre_visible, icon: ICONOS_AREA[k] || faWrench })),
    ];
  }, [user, tienePermisosAreas]);

  // Guardián de seguridad de vistas según rol
  useEffect(() => {
    if (!user) return;
    if (!tienePermisosAreas && (vistaActiva === "nomina" || vistaActiva === "turnos")) {
      setVistaActiva("bitacora");
      return;
    }
    if (vistaActiva === "admin" && user.rol !== "superadmin") {
      setVistaActiva(tienePermisosAreas ? "nomina" : "bitacora");
      return;
    }
    if (areasDisponibles.length > 0 && !areasDisponibles.some((a) => a.key === areaActiva)) {
      setAreaActiva(areasDisponibles[0].key);
    }
  }, [user, vistaActiva, areaActiva, tienePermisosAreas, areasDisponibles]);

  // Trabajadores consolidados (todas las secciones combinadas)
  const trabajadoresConsolidados = useMemo<TrabajadorNomina[]>(() => {
    const mapa: Record<string, TrabajadorNomina & { _tieneSeccionConPago: boolean }> = {};

    for (const [secKey, secList] of Object.entries(datosNomina)) {
      if (secKey.startsWith("_") || !Array.isArray(secList)) continue;

      for (const t of secList as TrabajadorNomina[]) {
        if (!mapa[t.nombre]) {
          mapa[t.nombre] = {
            nombre: t.nombre,
            horas: 0,
            pagoHoras: 0,
            nServicios: 0,
            ventas: 0,
            comisiones: 0,
            total: 0,
            esJefe: t.esJefe,
            rangoMecanica: t.rangoMecanica || null,
            pagado: true,
            discord_id: t.discord_id,
            avatar_url: t.avatar_url || null,
            esTrabajadorSemana: t.esTrabajadorSemana || false,
            _tieneSeccionConPago: false,
          };
        } else {
          if (!mapa[t.nombre].avatar_url && t.avatar_url) {
            mapa[t.nombre].avatar_url = t.avatar_url;
          }
          if (!mapa[t.nombre].rangoMecanica && t.rangoMecanica) {
            mapa[t.nombre].rangoMecanica = t.rangoMecanica;
          }
          if (t.esTrabajadorSemana) {
            mapa[t.nombre].esTrabajadorSemana = true;
          }
        }

        mapa[t.nombre].horas += t.horas;
        mapa[t.nombre].pagoHoras += t.pagoHoras;
        mapa[t.nombre].nServicios += t.nServicios;
        mapa[t.nombre].ventas += t.ventas || 0;
        mapa[t.nombre].comisiones += t.comisiones;
        mapa[t.nombre].total += t.total;
        if (t.total > 0) {
          mapa[t.nombre]._tieneSeccionConPago = true;
          if (!t.pagado) {
            mapa[t.nombre].pagado = false;
          }
        }
        if (t.esJefe) {
          mapa[t.nombre].esJefe = true;
        }
      }
    }

    return Object.values(mapa)
      .map(({ _tieneSeccionConPago, ...item }) => ({
        ...item,
        pagado: _tieneSeccionConPago ? item.pagado : false,
      }))
      .sort((a, b) => b.total - a.total);
  }, [datosNomina]);

  const trabajadoresActuales = useMemo<TrabajadorNomina[]>(() => {
    if (areaActiva === "consolidado") return trabajadoresConsolidados;
    return (datosNomina[areaActiva] as TrabajadorNomina[]) || [];
  }, [areaActiva, datosNomina, trabajadoresConsolidados]);

  // Manejador de checklist de pago optimista e instantáneo
  const handleTogglePagado = async (nombre: string, nuevoEstado: boolean) => {
    const seccionesAfectadas =
      areaActiva === "consolidado"
        ? Object.keys(SECCIONES).filter((k) => {
            const list = datosNomina[k] as TrabajadorNomina[] | undefined;
            return list?.some((t) => t.nombre === nombre && t.total > 0);
          })
        : [areaActiva];

    if (seccionesAfectadas.length === 0) return;

    setDatosNomina((prev) => {
      const next = { ...prev };
      for (const s of seccionesAfectadas) {
        if (Array.isArray(next[s])) {
          next[s] = next[s].map((t: TrabajadorNomina) =>
            t.nombre === nombre ? { ...t, pagado: nuevoEstado } : t
          );
        }
      }
      return next;
    });

    try {
      await Promise.all(
        seccionesAfectadas.map((s) =>
          fetch("/api/nomina/marcar-pagado", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ seccion: s, nombre, pagado: nuevoEstado, offset }),
          }).then(async (res) => {
            if (!res.ok) {
              const err = await res.json().catch(() => ({}));
              throw new Error(err.error || "Error al actualizar estado");
            }
          })
        )
      );
    } catch (error: any) {
      console.error("Error al actualizar pago:", error);
      setDatosNomina((prev) => {
        const next = { ...prev };
        for (const s of seccionesAfectadas) {
          if (Array.isArray(next[s])) {
            next[s] = next[s].map((t: TrabajadorNomina) =>
              t.nombre === nombre ? { ...t, pagado: !nuevoEstado } : t
            );
          }
        }
        return next;
      });
      alert(`No se pudo actualizar el pago de ${nombre}. Revisa tu conexión.`);
    }
  };

  const handleLoginSuccess = (u: UserSession) => {
    setUser(u);
    inicializarNavegacion(u);
  };

  const handleLogout = async () => {
    await fetch("/api/logout", { method: "POST" });
    setUser(null);
    setVistaActiva("nomina");
    setAreaActiva("consolidado");
  };

  const irARegistrarBitacora = () => {
    setVistaActiva("bitacora");
    setTimeout(() => {
      const el = document.getElementById("formulario-registro-bitacora");
      if (el) el.scrollIntoView({ behavior: "smooth" });
    }, 60);
  };

  if (verificandoAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#07080b]">
        <div className="flex flex-col items-center">
          <FontAwesomeIcon icon={faCircleNotch} className="h-9 w-9 text-amber-500 animate-spin" />
          <span className="mt-4 text-xs font-black tracking-widest text-amber-400 uppercase">
            CONECTANDO CON MESA SAMCRO...
          </span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginModal onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div className="min-h-screen bg-[#07080b] text-slate-100">
      {/* Sidebar fijo (desktop) / Drawer (móvil) */}
      <Sidebar
        user={user}
        vistaActiva={vistaActiva}
        tienePermisosAreas={tienePermisosAreas}
        turnosActivosCount={turnosActivos.length}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onSelectVista={(v) => setVistaActiva(v)}
        onOpenPerfilModal={() => setMostrarPerfilModal(true)}
        onOpenPasswordModal={() => setMostrarPasswordModal(true)}
        onLogout={handleLogout}
      />

      {/* Área Principal desplazada a la derecha del Sidebar en Desktop */}
      <div className="flex min-h-screen flex-col lg:pl-60">
        <Navbar
          titulo={TITULOS_VISTA[vistaActiva]}
          rangoTexto={datosNomina["_info_semana"]?.rango_texto}
          semanas={semanas}
          currentOffset={offset}
          mostrarBotonBitacora={vistaActiva !== "bitacora"}
          onSelectOffset={(o) => setOffset(o)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenSubirBitacora={irARegistrarBitacora}
        />

        <main className="mx-auto flex-1 w-full max-w-7xl p-4 sm:p-6 lg:p-8 space-y-5">
          {vistaActiva === "nomina" && tienePermisosAreas ? (
            <>
              {/* 4 KPIs ejecutivos */}
              <KpiStats
                trabajadores={trabajadoresActuales}
                turnosActivosCount={turnosActivos.length}
                onOpenTurnos={() => setVistaActiva("turnos")}
              />

              {/* Selector de áreas en 1 sola fila limpia */}
              {areasDisponibles.length > 0 && (
                <div className="flex items-center gap-1 overflow-x-auto rounded-2xl border border-white/[0.06] bg-[#0b0d13] p-1.5">
                  {areasDisponibles.map((area) => {
                    const activa = areaActiva === area.key;
                    return (
                      <button
                        key={area.key}
                        type="button"
                        onClick={() => setAreaActiva(area.key)}
                        className={`flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all cursor-pointer ${
                          activa
                            ? "bg-amber-500/15 text-amber-300 border border-amber-500/35 shadow-sm"
                            : "text-slate-400 border border-transparent hover:bg-white/[0.04] hover:text-slate-200"
                        }`}
                      >
                        <FontAwesomeIcon
                          icon={area.icon}
                          className={`h-3 w-3 ${activa ? "text-amber-400" : "text-slate-500"}`}
                        />
                        <span>{area.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Tabla de nómina visible al instante */}
              {cargandoNomina ? (
                <div className="samcro-panel flex flex-col items-center justify-center py-20 text-slate-400 rounded-2xl">
                  <FontAwesomeIcon icon={faCircleNotch} className="h-7 w-7 text-amber-500 animate-spin" />
                  <p className="mt-3 text-xs font-bold tracking-wider text-amber-400 uppercase">
                    Calculando nómina...
                  </p>
                </div>
              ) : errorNomina ? (
                <div className="rounded-2xl border border-red-500/40 bg-red-950/40 p-6 text-center text-xs font-bold text-red-300">
                  {errorNomina}
                </div>
              ) : (
                <NominaTable
                  seccionKey={areaActiva}
                  seccionNombre={
                    areaActiva === "consolidado"
                      ? "Resumen Consolidado de Todas las Áreas"
                      : SECCIONES[areaActiva]?.nombre_visible || areaActiva
                  }
                  trabajadores={trabajadoresActuales}
                  offset={offset}
                  puedeExportar={user.rol === "superadmin"}
                  onVerDetalles={(t) =>
                    setModalDetalle({
                      seccionKey: areaActiva === "consolidado" ? "_todos" : areaActiva,
                      trabajadorNombre: t.nombre,
                    })
                  }
                  onTogglePagado={handleTogglePagado}
                />
              )}
            </>
          ) : vistaActiva === "honor" ? (
            <TrabajadorSemanaCard
              offset={offset}
              siempreExpandido={true}
              onVerDetalles={
                tienePermisosAreas
                  ? (nombre) =>
                      setModalDetalle({
                        seccionKey: "_todos",
                        trabajadorNombre: nombre,
                      })
                  : undefined
              }
            />
          ) : vistaActiva === "turnos" && tienePermisosAreas ? (
            <TurnosActivosView
              turnos={turnosActivos}
              onTurnoFinalizado={() => cargarNomina()}
            />
          ) : vistaActiva === "admin" && user.rol === "superadmin" ? (
            <AdminUsuariosView />
          ) : (
            <BitacoraTrabajadorView
              user={user}
              offset={offset}
              onActualizacion={() => cargarNomina()}
            />
          )}
        </main>

        <footer className="border-t border-white/[0.05] px-6 py-4 text-center text-[11px] text-slate-500">
          <span className="font-bold text-amber-500/70">SAMCRO MC</span> · Nómina & Control v3
        </footer>
      </div>

      {/* Modal de Detalles / Desglose */}
      {modalDetalle && (
        <DetallesModal
          seccionKey={modalDetalle.seccionKey}
          trabajadorNombre={modalDetalle.trabajadorNombre}
          offset={offset}
          onClose={() => setModalDetalle(null)}
          onActualizacion={() => cargarNomina()}
        />
      )}

      {/* Modal Mi Perfil */}
      {mostrarPerfilModal && (
        <MiPerfilModal
          user={user}
          onClose={() => setMostrarPerfilModal(false)}
          onUserUpdated={(updatedUser) => {
            setUser(updatedUser);
          }}
          onOpenPasswordModal={() => {
            setMostrarPerfilModal(false);
            setMostrarPasswordModal(true);
          }}
        />
      )}

      {/* Modal Cambiar Contraseña */}
      {(mostrarPasswordModal || Boolean(user?.debe_cambiar_password)) && (
        <CambiarPasswordModal
          obligatorio={Boolean(user?.debe_cambiar_password)}
          username={user.username}
          onClose={() => setMostrarPasswordModal(false)}
          onSuccess={() => {
            setUser({ ...user, debe_cambiar_password: false });
            setMostrarPasswordModal(false);
          }}
          onLogout={handleLogout}
        />
      )}
    </div>
  );
}
