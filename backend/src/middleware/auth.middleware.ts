import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { pool } from "../config/db";

export interface AuthRequest extends Request {
  user?: {
    user_id: number;
    role_name: string;
  };
}

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET is missing or too short");
  }

  return secret;
}

export async function authenticate(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  const header = req.headers.authorization;

  if (!header?.startsWith("Bearer ")) {
    res.status(401).json({
      success: false,
      message: "Authentication required"
    });
    return;
  }

  try {
    const token = header.substring(7);

    const decoded = jwt.verify(token, getJwtSecret(), {
      algorithms: ["HS256"]
    });

    if (typeof decoded === "string") {
      throw new Error("Invalid token");
    }

    const userId = Number(decoded.sub);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new Error("Invalid user");
    }

    const result = await pool.query(
      `SELECT u.user_id, r.role_name
       FROM sehatlink.app_user u
       JOIN sehatlink.role r
         ON u.role_id = r.role_id
       WHERE u.user_id = $1
         AND u.is_active = true
         AND u.is_mock = true`,
      [userId]
    );

    if (result.rows.length !== 1) {
      res.status(401).json({
        success: false,
        message: "Account unavailable"
      });
      return;
    }

    req.user = result.rows[0];
    next();

  } catch {
    res.status(401).json({
      success: false,
      message: "Invalid or expired session"
    });
  }
}

export function requirePatient(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  if (req.user?.role_name.toLowerCase() !== "patient") {
    res.status(403).json({
      success: false,
      message: "Patient access required"
    });
    return;
  }

  next();
}