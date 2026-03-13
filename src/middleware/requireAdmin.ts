import { Request, Response, NextFunction } from "express";
import { isUserAdmin } from "../services/adminService";

export async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  const user = (req.session as any)?.user;
  if (!user?.email) {
    res.status(401).json({ error: "Não autenticado" });
    return;
  }
  const admin = await isUserAdmin(user.email);
  if (!admin) {
    res.status(403).json({ error: "Acesso negado. Apenas administradores." });
    return;
  }
  next();
}
