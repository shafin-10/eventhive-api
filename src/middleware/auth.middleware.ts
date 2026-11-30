
import type { NextFunction, Request, Response } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";
import config from "../config";
import { pool } from "../db";
import type { Role } from "../types";
import { AppError } from "../utils/AppError";

interface AuthTokenPayload extends JwtPayload {
  id: number;
}

const auth = (...roles: Role[]) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authHeader = req.headers.authorization;

      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        throw new AppError("Unauthorized access", 401);
      }

      const token = authHeader.split(" ")[1];

      if (!token) {
        throw new AppError("Unauthorized access", 401);
      }

      const decoded = jwt.verify(
        token,
        config.secret_key,
      ) as AuthTokenPayload;

      if (!decoded.id) {
        throw new AppError("Invalid token", 401);
      }

      const result = await pool.query(
        `SELECT id, name, email, role FROM users WHERE id = $1`,
        [decoded.id],
      );

      if (result.rows.length === 0) {
        throw new AppError("Unauthorized access", 401);
      }

      const user = result.rows[0];

      if (roles.length && !roles.includes(user.role)) {
        throw new AppError("Forbidden access", 403);
      }

      req.user = user;

      next();
    } catch (error) {
      next(error);
    }
  };
};

export default auth;
