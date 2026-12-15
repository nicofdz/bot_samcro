import { NextResponse } from "next/server";
import { getCurrentUser, hashPassword } from "@/lib/auth";
import { query, queryOne, ensurePerfilColumns } from "@/lib/db";
import { esRangoMecanicaValido } from "@/lib/config";

export async function PUT(
  request: Request,
  context: { params: Promise<{ username: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user || user.rol !== "superadmin") {
      return NextResponse.json({ error: "No autorizado" }, { status: 403 });
    }

    await ensurePerfilColumns();

    const { username } = await context.params;
    const body = await request.json();
    const nuevoUsername = typeof body.nuevo_username === "string" ? body.nuevo_username.trim() : username;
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
    const password = typeof body.password === "string" ? body.password.trim() : "";
    const nombre = typeof body.nombre === "string" ? body.nombre.trim() : null;
    const discord_id = typeof body.discord_id === "string" ? body.discord_id.trim() : null;
    const debeCambiarPassword = body.debe_cambiar_password !== undefined ? (body.debe_cambiar_password ? 1 : 0) : 1;

    const target = await queryOne("SELECT username FROM usuarios WHERE username = $1", [username]);
    if (!target) {
      return NextResponse.json({ error: "El usuario no existe" }, { status: 404 });
    }

    let usernameFinal = username;

    // Si se desea renombrar el username
    if (nuevoUsername && nuevoUsername.toLowerCase() !== username.toLowerCase()) {
      if (nuevoUsername.length < 3) {
        return NextResponse.json(
          { error: "El nombre de usuario debe tener al menos 3 caracteres" },
          { status: 400 }
        );
      }
      if (!/^[a-zA-Z0-9_.-]+$/.test(nuevoUsername)) {
        return NextResponse.json(
          { error: "El nombre de usuario solo puede contener letras, números, puntos, guiones y guiones bajos" },
          { status: 400 }
        );
      }

      const existe = await queryOne(
        "SELECT username FROM usuarios WHERE LOWER(username) = LOWER($1) AND LOWER(username) != LOWER($2)",
        [nuevoUsername, username]
      );
      if (existe) {
        return NextResponse.json(
          { error: "Ese nombre de usuario ya está en uso por otra cuenta" },
          { status: 400 }
        );
      }

      await query("UPDATE sesiones SET username = $1 WHERE username = $2", [nuevoUsername, username]);
      await query("UPDATE usuarios SET username = $1 WHERE username = $2", [nuevoUsername, username]);
      usernameFinal = nuevoUsername;
    }

    // Actualizar datos del usuario
    if (password) {
      const passwordHash = hashPassword(password);
      await query(
        `UPDATE usuarios
         SET rol = $1, rango_mecanica = $2, permisos = $3, password_hash = $4, debe_cambiar_password = $5,
             nombre = $6, discord_id = $7
         WHERE username = $8`,
        [rol, rangoMecanica, JSON.stringify(permisos), passwordHash, debeCambiarPassword, nombre, discord_id, usernameFinal]
      );
    } else {
      await query(
        `UPDATE usuarios
         SET rol = $1, rango_mecanica = $2, permisos = $3, nombre = $4, discord_id = $5
         WHERE username = $6`,
        [rol, rangoMecanica, JSON.stringify(permisos), nombre, discord_id, usernameFinal]
      );
    }

    // Si tiene nombre y discord_id asignados, sincronizar en canales_trabajador (sin depender de ON CONFLICT)
    if (nombre && discord_id) {
      try {
        const existeCanal = await queryOne<{ discord_id: string; avatar_url: string | null }>(
          "SELECT discord_id, avatar_url FROM canales_trabajador WHERE discord_id = $1",
          [discord_id]
        );
        if (existeCanal) {
          await query("UPDATE canales_trabajador SET nombre = $1 WHERE discord_id = $2", [nombre, discord_id]);
          if (existeCanal.avatar_url) {
            await query(
              "UPDATE usuarios SET avatar_url = $1 WHERE username = $2 AND (avatar_url IS NULL OR avatar_url LIKE '%discord%')",
              [existeCanal.avatar_url, usernameFinal]
            );
          }
        } else {
          await query(
            "INSERT INTO canales_trabajador (discord_id, nombre, canal_id) VALUES ($1, $2, 'web')",
            [discord_id, nombre]
          );
        }
      } catch (err) {
        console.warn("Aviso al sincronizar canales_trabajador:", err);
      }
    }

    return NextResponse.json({
      success: true,
      mensaje: `Usuario @${usernameFinal} actualizado correctamente`,
      username: usernameFinal,
    });
  } catch (error: any) {
    console.error("Error al actualizar usuario:", error);
    return NextResponse.json({ error: error.message || "Error al actualizar usuario" }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ username: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user || user.rol !== "superadmin") {
      return NextResponse.json({ error: "No autorizado" }, { status: 403 });
    }

    const { username } = await context.params;

    if (username.toLowerCase() === user.username.toLowerCase()) {
      return NextResponse.json({ error: "No puedes eliminarte a ti mismo" }, { status: 400 });
    }

    await query("DELETE FROM usuarios WHERE username = $1", [username]);
    await query("DELETE FROM sesiones WHERE username = $1", [username]);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Error al eliminar usuario:", error);
    return NextResponse.json({ error: error.message || "Error al eliminar usuario" }, { status: 500 });
  }
}
