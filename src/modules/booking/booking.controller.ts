import type { Request, Response } from "express";
import { bookingSerivce } from "./booking.service";
import sendResponse from "../../utils/sendReponse";

const bookEventTickets = async (req: Request, res: Response) => {
  const user_id = req.user?.id;
  const result = await bookingSerivce.bookEventTicketsInDb(req.body, user_id
  );

  sendResponse(res, {
    statusCode: 201,
    success : true,
    message: "Tickets booked successfully",
    data: result,
  });

};

const getUserBookings = async (req: Request, res: Response) => {
    const user_id = req.user?.id;

    const result = await bookingSerivce.getUserBookingsInDb(user_id);

    sendResponse(res, {
        statusCode : 200,
        success : true,
        message : "Bookings retrieved successfully",
        data : result
    })
};

const cancelBooking = async (req: Request, res: Response) => {
    const { id } = req.params;
    const  user_id  = req.user?.id;
    const result = await bookingSerivce.cancelBookingsInDb(id as string, user_id);

    sendResponse(res, {
        statusCode : 200,
        success : true,
        message : "Booking cancelled successfully",
        data : result
    })
};

export const bookingController = {
  bookEventTickets,
  getUserBookings,
  cancelBooking,
};
