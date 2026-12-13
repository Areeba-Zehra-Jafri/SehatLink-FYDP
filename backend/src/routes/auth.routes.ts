import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { pool } from "../config/db";

import {
  authenticate,
  AuthRequest,
  getJwtSecret
} from "../middleware/auth.middleware";

const router = Router();

const registerSchema = z.object({
  full_name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  password: z.string().min(12).refine(
    value => Buffer.byteLength(value, "utf8") <= 72,
    "Password is too long"
  )
});

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(200)
});

// Patient registration
router.post("/register", async (req, res) => {

  const parsed = registerSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Invalid registration data",
      errors: parsed.error.issues
    });
    return;
  }

  const { full_name, password } = parsed.data;
  const email = parsed.data.email.toLowerCase();

  const client = await pool.connect();

  try {
    const passwordHash = await bcrypt.hash(password, 12);

    await client.query("BEGIN");

    // Prevent concurrent duplicate registrations
    await client.query(
      `SELECT pg_advisory_xact_lock(hashtext($1))`,
      [email]
    );

    const existing = await client.query(
      `SELECT user_id
       FROM sehatlink.app_user
       WHERE LOWER(email) = $1`,
      [email]
    );

    if (existing.rows.length > 0) {
      await client.query("ROLLBACK");

      res.status(409).json({
        success: false,
        message: "Unable to register this email"
      });
      return;
    }

    const roleResult = await client.query(
      `SELECT role_id
       FROM sehatlink.role
       WHERE LOWER(role_name) = 'patient'`
    );

    if (roleResult.rows.length !== 1) {
      throw new Error("Patient role configuration invalid");
    }

    const userResult = await client.query(
      `INSERT INTO sehatlink.app_user
       (role_id, full_name, email, password_hash,
        is_active, is_mock)
       VALUES ($1, $2, $3, $4, true, true)
       RETURNING user_id, full_name, email`,
      [
        roleResult.rows[0].role_id,
        full_name,
        email,
        passwordHash
      ]
    );

    const user = userResult.rows[0];

    const patientResult = await client.query(
      `INSERT INTO sehatlink.patient
       (user_id, city)
       VALUES ($1, 'Karachi')
       RETURNING patient_id`,
      [user.user_id]
    );

    await client.query(
      `INSERT INTO sehatlink.audit_log
       (actor_user_id, action, entity_type,
        entity_id, outcome, is_mock)
       VALUES ($1, 'REGISTER', 'USER',
               $2, 'Success', true)`,
      [user.user_id, String(user.user_id)]
    );

    await client.query("COMMIT");

    res.status(201).json({
      success: true,
      message: "Test patient registered successfully",
      data: {
        ...user,
        patient_id: patientResult.rows[0].patient_id,
        role: "Patient"
      }
    });

  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Registration failed");

    res.status(500).json({
      success: false,
      message: "Registration failed"
    });

  } finally {
    client.release();
  }
});

// User login
router.post("/login", async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid login data"
      });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const password = parsed.data.password;

    const result = await pool.query(
      `SELECT
          u.user_id,
          u.full_name,
          u.email,
          u.password_hash,
          u.is_active,
          r.role_name
       FROM sehatlink.app_user u
       JOIN sehatlink.role r
         ON u.role_id = r.role_id
       WHERE LOWER(u.email) = $1
         AND u.is_mock = true`,
      [email]
    );

    const user = result.rows[0];

    if (result.rows.length !== 1 || !(await bcrypt.compare(password, user.password_hash))) {
      res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });
      return;
    }

    if (!user.is_active) {
      res.status(403).json({ success: false, message: "Account is inactive. Contact your hospital administrator." });
      return;
    }

    const token = jwt.sign(
      {},
      getJwtSecret(),
      {
        subject: String(user.user_id),
        algorithm: "HS256",
        expiresIn: "1h"
      }
    );

    res.json({
      success: true,
      message: "Login successful",
      token,
      user: {
        user_id: user.user_id,
        full_name: user.full_name,
        email: user.email,
        role: user.role_name
      }
    });

  } catch (error) {
    console.error("Login failed");

    res.status(500).json({
      success: false,
      message: "Login failed"
    });
  }
});

// Current logged-in user
router.get("/me", authenticate, async (
  req: AuthRequest,
  res
) => {
  try {
    const result = await pool.query(
      `SELECT
          u.user_id,
          u.full_name,
          u.email,
          u.phone,
          r.role_name
       FROM sehatlink.app_user u
       JOIN sehatlink.role r
         ON u.role_id = r.role_id
       WHERE u.user_id = $1`,
      [req.user!.user_id]
    );

    res.json({
      success: true,
      data: result.rows[0]
    });

  } catch {
    res.status(500).json({
      success: false,
      message: "Unable to fetch user"
    });
  }
});

export default router;
