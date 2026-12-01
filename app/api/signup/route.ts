import type { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { apiError, internalError } from "@/lib/api-error";
import { z } from "zod";

const signupSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8).max(100),
});

// POST /api/signup — create an email+password account (FR-18).
// Passwords are hashed with bcrypt (NFR-05); no email verification (NFR-10 trade-off).
export async function POST(request: NextRequest) {
  try {
    const parsed = signupSchema.safeParse(await request.json());
    if (!parsed.success) {
      return apiError(
        400,
        "BAD_REQUEST",
        "Nama, email sah dan kata laluan sekurang-kurangnya 8 aksara diperlukan.",
      );
    }
    const { name, email, password } = parsed.data;

    const existing = await db.user.findUnique({ where: { email } });
    if (existing) {
      return apiError(409, "BAD_REQUEST", "Email ini sudah berdaftar. Sila log masuk.");
    }

    const passwordHash = await bcrypt.hash(password, 10);
    await db.user.create({ data: { name, email, passwordHash } });
    return Response.json({ ok: true }, { status: 201 });
  } catch (e) {
    return internalError(e);
  }
}
