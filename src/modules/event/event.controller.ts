import type { Request, Response } from "express";
import { eventService } from "./event.service";
import { AppError } from "../../utils/AppError";
import sendResponse from "../../utils/sendReponse";

//create event
const createEvent = async (req: Request, res: Response) => {
  const organizerId = req.user?.id;
  const eventData = req.body;

  if (!organizerId) {
    throw new AppError("Unauthorized", 401);
  }
  const result = await eventService.createEventInDb(organizerId, eventData);

  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: "Event created successfully",
    data: result,
  });
};

// Get All Events (With Optional Search Query)
const getAllEvents = async (req: Request, res: Response) => {
  const search = req.query.search as string | undefined;

  const result = await eventService.getAllEvenetsInDb(search);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Events retrieved successfully",
    data: result,
  });
};

// get single event by id
const getEventsById = async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await eventService.getEventsByIdInDb(id as string);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Event retrieved successfully",
    data: result,
  });
};

// Update Event
const updateEvent = async (req: Request, res: Response) => {
  const { id } = req.params;
  const organizerId = req.user?.id;
  const userRole = req.user?.role;

  const result = await eventService.updateEventInDB(
    id as string,
    organizerId,
    userRole,
    req.body,
  );

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Event updated successfully",
    data: result,
  });
};

//delete Event
const deleteEvent = async (req: Request, res: Response) => {
  const { id } = req.params;
  const organizerId = req.user?.id;
  const userRole = req.user?.role;

  await eventService.deleteEventInDb(id as string, organizerId, userRole);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Event deleted successfully",
    data: null,
  });
};

export const eventController = {
  createEvent,
  getAllEvents,
  getEventsById,
  updateEvent,
  deleteEvent,
};
