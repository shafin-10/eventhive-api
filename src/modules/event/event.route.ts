import { Router } from "express";
import { eventController } from "./event.controller";
import auth from "../../middleware/auth.middleware";
import { USER_ROLE } from "../../types";

const router = Router();

router.post("/",auth(USER_ROLE.organizer), eventController.createEvent);
router.get("/", eventController.getAllEvents);
router.get("/:id", eventController.getEventsById);
router.patch("/:id", auth(), eventController.updateEvent);
router.delete("/:id", auth(), eventController.deleteEvent);


export const eventRoute = router;