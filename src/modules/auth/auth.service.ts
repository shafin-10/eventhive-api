import { pool } from "../../db";
import type { ILoginUser, IUser } from "./auth.interface";
import bcrypt from "bcrypt";
import { AppError, type IValidationError } from "../../utils/AppError";
import jwt from "jsonwebtoken";
import config from "../../config";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const createUserInDb = async (payload: IUser) => {
  if (!payload || typeof payload !== "object") {
    throw new AppError("Validation Error", 400, [
      { field: "body", message: "Request body is required" },
    ]);
  }

  const { name, email, password, role } = payload as unknown as Record<
    string,
    unknown
  >;

  const errors: IValidationError[] = [];

  if (typeof name !== "string" || name.trim().length === 0) {
    errors.push({ field: "name", message: "Name is required" });
  }

  if (typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
    errors.push({ field: "email", message: "Valid email is required" });
  }

  if (typeof password !== "string" || password.length === 0) {
    errors.push({ field: "password", message: "Password is required" });
  }

  if (role !== undefined && role !== "attendee" && role !== "organizer") {
    errors.push({
      field: "role",
      message: "Role must be either attendee or organizer",
    });
  }

  if (errors.length > 0) {
    throw new AppError("Validation Error", 400, errors);
  }

  const validName = (name as string).trim();
  const validEmail = (email as string).trim();
  const validPassword = password as string;
  const validRole = (role as "attendee" | "organizer" | undefined) ?? "attendee";

  const hash_password = await bcrypt.hash(validPassword, 10);

  const result = await pool.query(
    `INSERT INTO users(name, email, password, role) VALUES
        ($1, $2, $3, $4) RETURNING *`,
    [validName, validEmail, hash_password, validRole],
  );
  delete result.rows[0].password;
  return result.rows[0];
};

const loginUserInDb = async (payload: ILoginUser) => {
  if (!payload || typeof payload !== "object") {
    throw new AppError("Validation Error", 400, [
      { field: "body", message: "Request body is required" },
    ]);
  }

  const { email, password } = payload as unknown as Record<string, unknown>;

  const errors: IValidationError[] = [];

  if (typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
    errors.push({ field: "email", message: "Valid email is required" });
  }

  if (typeof password !== "string" || password.length === 0) {
    errors.push({ field: "password", message: "Password is required" });
  }

  if (errors.length > 0) {
    throw new AppError("Validation Error", 400, errors);
  }

  const validEmail = (email as string).trim();
  const validPassword = password as string;

  const user = await pool.query(
    `SELECT * FROM users WHERE email = $1`,
    [validEmail],
  );

  if (user.rows.length === 0) {
    throw new AppError("Invalid email or password", 401);
  }

  const matchPassword = await bcrypt.compare(
    validPassword,
    user.rows[0].password,
  );
  if (!matchPassword) {
    throw new AppError("Invalid email or password", 401);
  }

  const loggedInUser = {
    id: user.rows[0].id,
    name: user.rows[0].name,
    email: user.rows[0].email,
    role: user.rows[0].role,
  };

   const jwtPayload = {
    id: user.rows[0].id,
    role: user.rows[0].role,
  };

  const accessToken = jwt.sign(jwtPayload, config.secret_key, {
    expiresIn: config.jwt_expiry_time,
  });

  return { token : accessToken, user: loggedInUser };
};
export const authService = {
  createUserInDb,
  loginUserInDb,
};
