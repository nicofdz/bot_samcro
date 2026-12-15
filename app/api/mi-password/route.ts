import { NextResponse } from "next/server";
import { getCurrentUser, hashPassword, verifyPassword } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";

export async function PUT(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const body = await request.json();
    const nuevaPassword = typeof body.nueva_password === "string" ? body.nueva_password.trim() : "";
    const passwordActual = typeof body.password_actual === "string" ? body.password_actual : "";

    if (!nuevaPassword || nuevaPassword.length < 6) {
      return NextResponse.json(
        { error: "La contraseña debe tener al menos 6 caracteres" },
        { status: 400 }
      );
    }

    // Si no es cambio obligatorio de primer ingreso, verificar la contraseña actual
    if (!user.debe_cambiar_password) {
      if (!passwordActual) {
        return NextResponse.json(
          { error: "Debes ingresar tu contraseña actual" },
          { status: 400 }
        );
      }

      const dbUser = await queryOne<{ password_hash: string }>(
        "SELECT password_hash FROM usuarios WHERE username = $1",
        [user.username]
      );

      if (!dbUser || !verifyPassword(dbUser.password_hash, passwordActual)) {
        return NextResponse.json(
          { error: "La contraseña actual es incorrecta" },
          { status: 400 }
        );
      }
    }

    const passwordHash = hashPassword(nuevaPassword);
    await query(
      "UPDATE usuarios SET password_hash = $1, debe_cambiar_password = 0 WHERE username = $2",
      [passwordHash, user.username]
    );

    return NextResponse.json({ success: true, mensaje: "Contraseña actualizada exitosamente" });
  } catch (error: any) {
    console.error("Error al cambiar contraseña:", error);
    return NextResponse.json({ error: error.message || "Error al cambiar contraseña" }, { status: 500 });
  }
}
