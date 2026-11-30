import type { Request, Response, NextFunction } from "express";
import { AppError } from "../utils/AppError";

interface DatabaseError extends Error {
    code?: string;
}

const errorHandler = (
    err: Error,
    req: Request,
    res: Response,
    next: NextFunction
) => {
    let statusCode = 500;
    let message = "Internal Server Error";

    // Custom application errors
    if (err instanceof AppError) {
        statusCode = err.statusCode;
        message = err.message;
    }

    // PostgreSQL duplicate key error
    else if ((err as DatabaseError).code === "23505") {
        statusCode = 409;
        message = "Email already registered";
    }

    // Unexpected errors
    else {
        console.error(err);
    }

    res.status(statusCode).json({
        success: false,
        message,
    });
};

export default errorHandler;