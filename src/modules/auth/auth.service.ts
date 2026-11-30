import { pool } from "../../db";
import type { ILoginUser, IUser } from "../../types/user.interface";
import bcrypt from "bcrypt";
import { AppError } from '../../utils/AppError';
import jwt, { type JwtPayload } from "jsonwebtoken";
import config from "../../config";

const createUserInDb = async (payload: IUser) => {
  const { name, email, password, role } = payload;

  if (!name || !email || !password) {
    throw new AppError("All fields are required", 400);
  }

  const hash_password = await bcrypt.hash(password, 10);

  const result = await pool.query(
    `INSERT INTO users(name, email, password, role) VALUES
        ($1, $2, $3, COALESCE($4, 'attendee')) RETURNING *`,
    [name, email, hash_password, role],
  );
  delete result.rows[0].password;
  return result;
};

const loginUserInDb = async (payload: ILoginUser) => {
  const { email, password } = payload;

  const user = await pool.query(
    `
        SELECT * FROM users WHERE email = $1`,
    [email],
  );

  if(user.rows.length === 0){
    throw new AppError("invalid email or password", 401);
  }

   const matchPassword = await bcrypt.compare(password, user.rows[0].password);
  if (!matchPassword) {
    throw new AppError("invalid email or password", 401);
  }

  const loggedInUser = user.rows[0];
  delete loggedInUser.password;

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
