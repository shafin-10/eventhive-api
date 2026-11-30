import type { Application, Request, Response } from "express";
import express from 'express';
import cors from "cors";

const app: Application = express();

const corsOptions = {
  origin: ["http://localhost:5173"],
  optionsSuccessStatus : 200
};

app.use(express.json());
app.use(cors(corsOptions));

app.get("/", (req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: "this is root route"
  });
});

export default app;