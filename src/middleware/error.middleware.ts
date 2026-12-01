import type { Request, Response, NextFunction } from "express";
import { AppError, type IValidationError } from "../utils/AppError";

interface DatabaseError extends Error {
    code?: string;
    status?: number;
    body?: unknown;
}

const errorHandler = (
    err: Error,
    req: Request,
    res: Response,
    next: NextFunction
) => {
    let statusCode = 500;
    let message = "Internal Server Error";
    let errors: IValidationError[] | undefined;

    // Custom application errors
    if (err instanceof AppError) {
        statusCode = err.statusCode;
        message = err.message;
        errors = err.errors;
    }

    // Invalid JSON payload from express.json()
    else if (err instanceof SyntaxError && "body" in err) {
        statusCode = 400;
        message = "Invalid JSON payload";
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

    const responseBody: {
        success: boolean;
        message: string;
        errors?: IValidationError[];
    } = {
        success: false,
        message,
    };

    if (errors && errors.length > 0) {
        responseBody.errors = errors;
    }

    res.status(statusCode).json(responseBody);
};

export default errorHandler;