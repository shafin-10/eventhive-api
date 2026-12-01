import { pool } from "../../db";
import type { IBookingInput } from "./bookings.interface";
import { AppError, type IValidationError } from "../../utils/AppError";
import { BOOKINGS_STATUS } from "../../types";

const bookEventTicketsInDb = async (
  payload: IBookingInput,
  user_id: number,
) => {
  if (!payload || typeof payload !== "object") {
    throw new AppError("Validation Error", 400, [
      { field: "body", message: "Request body is required" },
    ]);
  }

  const { event_id, tickets_booked } = payload as unknown as Record<
    string,
    unknown
  >;

  const errors: IValidationError[] = [];

  if (
    typeof event_id !== "number" ||
    !Number.isInteger(event_id) ||
    event_id <= 0 ||
    event_id > 2147483647
  ) {
    errors.push({
      field: "event_id",
      message: "Valid positive integer event_id is required",
    });
  }

  if (
    typeof tickets_booked !== "number" ||
    !Number.isInteger(tickets_booked) ||
    tickets_booked <= 0
  ) {
    errors.push({
      field: "tickets_booked",
      message: "Must be at least 1",
    });
  }

  if (errors.length > 0) {
    throw new AppError("Validation Error", 400, errors);
  }

  const validEventId = event_id as number;
  const validTicketsBooked = tickets_booked as number;

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const eventResult = await client.query(
      `SELECT * FROM events WHERE id = $1 FOR UPDATE`,
      [validEventId],
    );

    if (eventResult.rowCount === 0) {
      throw new AppError("Event not found", 404);
    }

    const event = eventResult.rows[0];

    if (Number(event.organizer_id) === user_id) {
      throw new AppError("Organizers cannot book their own events", 403);
    }

    if (new Date(event.date).getTime() <= Date.now()) {
      throw new AppError("Event date has already passed", 400);
    }

    if (event.available_seats < validTicketsBooked) {
      throw new AppError("Insufficient available seats for this event", 400);
    }

    const total_price = Number(
      (Number(event.price) * validTicketsBooked).toFixed(2),
    );
    const available_seats = event.available_seats - validTicketsBooked;

    await client.query(
      `
        UPDATE events
        SET available_seats = $1,
            updated_at = NOW()
        WHERE id = $2
      `,
      [available_seats, validEventId],
    );

    const result = await client.query(
      `
        INSERT INTO bookings(event_id, attendee_id, tickets_booked, total_price, status)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING *
      `,
      [
        validEventId,
        user_id,
        validTicketsBooked,
        total_price,
        BOOKINGS_STATUS.confirmed,
      ],
    );

    await client.query("COMMIT");

    return result.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

const getUserBookingsInDb = async (user_id: number) => {
  const result = await pool.query(
    `
      SELECT
        b.id,
        e.id AS event_id,
        e.title AS event_title,
        e.date AS event_date,
        e.location AS event_location,
        b.tickets_booked,
        b.total_price,
        b.status,
        b.created_at
      FROM bookings b
      INNER JOIN events e
        ON b.event_id = e.id
      WHERE b.attendee_id = $1
      ORDER BY b.created_at DESC
    `,
    [user_id],
  );

  return result.rows.map((row) => ({
    id: row.id,
    event: {
      id: row.event_id,
      title: row.event_title,
      date: row.event_date,
      location: row.event_location,
    },
    tickets_booked: row.tickets_booked,
    total_price: row.total_price,
    status: row.status,
    created_at: row.created_at,
  }));
};


const cancelBookingsInDb = async (
  bookings_id: string,
  user_id: number,
) => {
  const bookingId = Number(bookings_id);

  if (
    !/^\d+$/.test(bookings_id) ||
    !Number.isInteger(bookingId) ||
    bookingId <= 0 ||
    bookingId > 2147483647
  ) {
    throw new AppError("Invalid booking ID", 400);
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const bookings = await client.query(
      `SELECT * FROM bookings WHERE id = $1 FOR UPDATE`,
      [bookingId],
    );

    if (bookings.rowCount === 0) {
      throw new AppError("Booking not found", 404);
    }

    const booking = bookings.rows[0];

    if (Number(booking.attendee_id) !== user_id) {
      throw new AppError("Forbidden", 403);
    }

    if (booking.status === BOOKINGS_STATUS.cancelled) {
      throw new AppError("The booking status is already cancelled", 409);
    }

    const eventResult = await client.query(
      `SELECT * FROM events WHERE id = $1 FOR UPDATE`,
      [booking.event_id],
    );

    if (eventResult.rowCount === 0) {
      throw new AppError("Event not found", 404);
    }

    const event = eventResult.rows[0];

    if (new Date(event.date).getTime() <= Date.now()) {
      throw new AppError("Event date has already passed", 400);
    }

    const available_seats: number =
      event.available_seats + booking.tickets_booked;

    await client.query(
      `
        UPDATE events
        SET available_seats = $1,
            updated_at = NOW()
        WHERE id = $2
      `,
      [available_seats, event.id],
    );

    const result = await client.query(
      `
        UPDATE bookings
        SET status = $1,
            updated_at = NOW()
        WHERE id = $2
        RETURNING *
      `,
      [BOOKINGS_STATUS.cancelled, bookingId],
    );

    await client.query("COMMIT");

    return result.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const bookingSerivce = {
  bookEventTicketsInDb,
  getUserBookingsInDb,
  cancelBookingsInDb,
};
