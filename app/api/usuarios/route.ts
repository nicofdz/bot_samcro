import { NextResponse } from "next/server";
import { getCurrentUser, hashPassword } from "@/lib/auth";
import { query, queryOne, ensurePerfilColumns, isPostgres } from "@/lib/db";
import { esRangoMecanicaValido } from "@/lib/config";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user || user.rol !== "superadmin") {
      return NextResponse.json({ error: "No autorizado" }, { status: 403 });
    }

    await ensurePerfilColumns();

    const rows = await query<{
      username: string;
      nombre: string | null;
      avatar_url: string | null;
      rol: string;
      rango_mecanica: string | null;
      permisos: string;
      debe_cambiar_password: number;
      discord_id: string | null;
      creado_en: string;
    }>("SELECT username, nombre, avatar_url, rol, rango_mecanica, permisos, debe_cambiar_password, discord_id, creado_en FROM usuarios ORDER BY username ASC");

    const usuarios = rows.map((u) => {
      let permisos: string[] = [];
      try {
        permisos = JSON.parse(u.permisos);
      } catch {
        permisos = [];
      }
      return {
        username: u.username,
        nombre: u.nombre || null,
        avatar_url: u.avatar_url || null,
        rol: u.rol,
        rango_mecanica: u.rango_mecanica || null,
        permisos,
        debe_cambiar_password: Boolean(u.debe_cambiar_password),
        discord_id: u.discord_id || null,
        creado_en: u.creado_en,
      };
    });

    return NextResponse.json(usuarios);
  } catch (error: any) {
    console.error("Error al listar usuarios:", error);
    return NextResponse.json({ error: error.message || "Error al obtener usuarios" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || user.rol !== "superadmin") {
      return NextResponse.json({ error: "No autorizado" }, { status: 403 });
    }

    const body = await request.json();
    const username = (body.username || "").trim();
    const password = body.password || "";
    const rolRaw = typeof body.rol === "string" ? body.rol : "trabajador";
    const rolesValidos = ["trabajador", "jefe", "superadmin"];
    if (!rolesValidos.includes(rolRaw)) {
      return NextResponse.json({ error: "Rol no válido" }, { status: 400 });
    }
    const rol = rolRaw as "trabajador" | "jefe" | "superadmin";
    const permisos: string[] =
      rol === "trabajador"
        ? []
        : Array.isArray(body.permisos)
        ? body.permisos.filter((p: unknown): p is string => typeof p === "string")
        : [];
    const rangoMecanica = esRangoMecanicaValido(body.rango_mecanica) ? body.rango_mecanica : null;
    const nombre = (body.nombre || "").trim() || null;
    const discord_id = (body.discord_id || "").trim() || null;

    if (!username || !password) {
      return NextResponse.json({ error: "Faltan campos obligatorios" }, { status: 400 });
    }

    await ensurePerfilColumns();

    const passwordHash = hashPassword(password);
    const nowIso = new Date().toISOString();
    const discordIdFinal = discord_id || `web_${username.toLowerCase()}`;
    const nombreCanal = nombre || username;

    // Si tiene discordIdFinal, buscar si ya tiene avatar_url en canales_trabajador
    let avatarUrlAuto: string | null = null;
    const c = await queryOne<{ avatar_url: string | null }>(
      "SELECT avatar_url FROM canales_trabajador WHERE discord_id = $1",
      [discordIdFinal]
    );
    if (c?.avatar_url) {
      avatarUrlAuto = c.avatar_url;
    }

    if (isPostgres()) {
      await query(
        `INSERT INTO usuarios (username, password_hash, rol, rango_mecanica, permisos, debe_cambiar_password, creado_en, nombre, discord_id, avatar_url)
         VALUES ($1, $2, $3, $4, $5, 1, $6, $7, $8, $9)
         ON CONFLICT (username) DO UPDATE SET
         password_hash = EXCLUDED.password_hash,
         rol = EXCLUDED.rol,
         rango_mecanica = EXCLUDED.rango_mecanica,
         permisos = EXCLUDED.permisos,
         debe_cambiar_password = EXCLUDED.debe_cambiar_password,
         nombre = COALESCE(EXCLUDED.nombre, usuarios.nombre),
         discord_id = COALESCE(EXCLUDED.discord_id, usuarios.discord_id),
         avatar_url = COALESCE(usuarios.avatar_url, EXCLUDED.avatar_url)`,
        [username, passwordHash, rol, rangoMecanica, JSON.stringify(permisos), nowIso, nombre, discordIdFinal, avatarUrlAuto]
      );
    } else {
      await query(
        `INSERT OR REPLACE INTO usuarios (username, password_hash, rol, rango_mecanica, permisos, debe_cambiar_password, creado_en, nombre, discord_id, avatar_url)
         VALUES ($1, $2, $3, $4, $5, 1, $6, $7, $8, $9)`,
        [username, passwordHash, rol, rangoMecanica, JSON.stringify(permisos), nowIso, nombre, discordIdFinal, avatarUrlAuto]
      );
    }

    // Registrar/sincronizar inmediatamente en canales_trabajador para operación 100% web
    try {
      const existeCanal = await queryOne(
        "SELECT discord_id FROM canales_trabajador WHERE discord_id = $1",
        [discordIdFinal]
      );
      if (existeCanal) {
        await query("UPDATE canales_trabajador SET nombre = $1 WHERE discord_id = $2", [nombreCanal, discordIdFinal]);
      } else {
        await query(
          "INSERT INTO canales_trabajador (discord_id, nombre, canal_id) VALUES ($1, $2, 'web')",
          [discordIdFinal, nombreCanal]
        );
      }
    } catch (errCanal) {
      console.warn("Aviso al sincronizar canal trabajador:", errCanal);
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Error al crear usuario:", error);
    return NextResponse.json({ error: error.message || "Error al crear usuario" }, { status: 500 });
  }
}
