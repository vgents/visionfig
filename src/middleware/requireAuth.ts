import { Request, Response, NextFunction } from "express";

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const user = (req.session as any)?.user;
  if (!user?.email) {
    res.status(401).json({ error: "Não autenticado" });
    return;
  }
  next();
}
