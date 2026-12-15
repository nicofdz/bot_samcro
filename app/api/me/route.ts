import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query, queryOne, ensurePerfilColumns, isPostgres } from "@/lib/db";

export async function GET() {
  const user = await getCurrentUser({ includeBadges: true });
  if (!user) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  return NextResponse.json(user);
}

export async function PUT(request: Request) {
  try {
    const user = await getCurrentUser({ includeBadges: true });
    if (!user) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    await ensurePerfilColumns();

    const body = await request.json();
    const nombre = typeof body.nombre === "string" ? body.nombre.trim() : null;
    const avatar_url = typeof body.avatar_url === "string" ? body.avatar_url.trim() : null;
    const nuevoUsername = typeof body.nuevo_username === "string" ? body.nuevo_username.trim() : user.username;

    // Validar formato y tamaño de avatar_url para evitar payloads abusivos o URLs inseguras
    if (avatar_url) {
      const esDataImagen = /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(avatar_url);
      const esHttps = /^https:\/\//i.test(avatar_url);
      if (!esDataImagen && !esHttps) {
        return NextResponse.json(
          { error: "Formato de imagen de perfil no válido" },
          { status: 400 }
        );
      }
      if (avatar_url.length > 750_000) {
        return NextResponse.json(
          { error: "La imagen de perfil supera el tamaño máximo permitido" },
          { status: 400 }
        );
      }
    }

    let usernameFinal = user.username;

    // Si cambia de username
    if (nuevoUsername && nuevoUsername.toLowerCase() !== user.username.toLowerCase()) {
      if (nuevoUsername.length < 3) {
        return NextResponse.json(
          { error: "El nombre de usuario debe tener al menos 3 caracteres" },
          { status: 400 }
        );
      }

      // Validar que no tenga caracteres conflictivos
      if (!/^[a-zA-Z0-9_.-]+$/.test(nuevoUsername)) {
        return NextResponse.json(
          { error: "El nombre de usuario solo puede contener letras, números, puntos, guiones y guiones bajos" },
          { status: 400 }
        );
      }

      // Verificar si ya existe otro usuario con ese username
      const existe = await queryOne(
        "SELECT username FROM usuarios WHERE LOWER(username) = LOWER($1) AND LOWER(username) != LOWER($2)",
        [nuevoUsername, user.username]
      );

      if (existe) {
        return NextResponse.json(
          { error: "Ese nombre de usuario ya está registrado por otro miembro" },
          { status: 400 }
        );
      }

      // Actualizar en sesiones
      await query("UPDATE sesiones SET username = $1 WHERE username = $2", [nuevoUsername, user.username]);

      // Actualizar en usuarios
      await query("UPDATE usuarios SET username = $1 WHERE username = $2", [nuevoUsername, user.username]);

      usernameFinal = nuevoUsername;
    }

    // Actualizar únicamente nombre y avatar_url (discord_id solo lo administra superadmin)
    await query(
      "UPDATE usuarios SET nombre = $1, avatar_url = $2 WHERE username = $3",
      [nombre, avatar_url || null, usernameFinal]
    );

    // Sincronizar nombre y foto en su propio registro de canales_trabajador (operación 100% web)
    if (user.discord_id) {
      try {
        const nombreCanal = nombre || usernameFinal;
        await query(
          "UPDATE canales_trabajador SET nombre = $1, avatar_url = $2 WHERE discord_id = $3",
          [nombreCanal, avatar_url || null, user.discord_id]
        );
      } catch (errSync) {
        console.warn("Aviso al sincronizar avatar/nombre en canales_trabajador:", errSync);
      }
    }

    const updated = await queryOne<{
      username: string;
      nombre: string | null;
      avatar_url: string | null;
      rol: "superadmin" | "jefe" | "trabajador";
      rango_mecanica: string | null;
      permisos: string;
      debe_cambiar_password: number;
      discord_id: string | null;
    }>("SELECT username, nombre, avatar_url, rol, rango_mecanica, permisos, debe_cambiar_password, discord_id FROM usuarios WHERE username = $1", [
      usernameFinal,
    ]);

    if (!updated) {
      return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 });
    }

    let permisos: string[] = [];
    try {
      permisos = JSON.parse(updated.permisos);
    } catch {
      permisos = [];
    }

    return NextResponse.json({
      username: updated.username,
      nombre: updated.nombre,
      avatar_url: updated.avatar_url,
      rol: updated.rol,
      rango_mecanica: updated.rango_mecanica || null,
      permisos,
      debe_cambiar_password: Boolean(updated.debe_cambiar_password),
      discord_id: updated.discord_id || null,
      es_trabajador_semana: Boolean(user.es_trabajador_semana),
    });
  } catch (error: any) {
    console.error("Error al actualizar perfil en /api/me:", error);
    return NextResponse.json({ error: error.message || "Error al actualizar perfil" }, { status: 500 });
  }
}
