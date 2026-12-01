import type { Application, Request, Response } from "express";
import express from 'express';
import cors from "cors";
import { authRoute } from "./modules/auth/auth.route";
import { eventRoute } from "./modules/event/event.route";
import { bookingRoute } from "./modules/booking/booking.route";
import errorHandler from "./middleware/error.middleware";

const app: Application = express();

const corsOptions = {
  origin: ["http://localhost:5173"],
  optionsSuccessStatus : 200
};

app.use(express.json());
app.use(cors(corsOptions));

app.use("/api/v1/auth", authRoute);
app.use("/api/v1/events", eventRoute);
app.use("/api/v1/bookings", bookingRoute);

app.get("/", (req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: "this is root route"
  });
});

app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});

app.use(errorHandler);

export default app;