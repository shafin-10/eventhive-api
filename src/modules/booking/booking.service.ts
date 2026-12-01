import events from "events";
import { pool } from "../../db";
import type { IBookingInput } from "./bookings.interface";
import { AppError } from "../../utils/AppError";
import { BOOKINGS_STATUS } from "../../types";

const bookEventTicketsInDb = async (
  payload: IBookingInput,
  user_id: number,
) => {
  const { event_id, tickets_booked } = payload;

  const event = await pool.query(`SELECT * FROM events WHERE id = $1`, [
    event_id,
  ]);

  if (event.rowCount === 0) {
    throw new AppError("Event not found", 404);
  }

  if (event.rows[0].organizer_id === user_id) {
    throw new AppError("organizers cannot book their own events", 403);
  }

  if (new Date(event.rows[0].date).getTime() <= Date.now()) {
    throw new AppError("Event date has already passed", 400);
  }
  if (event.rows[0].available_seats < tickets_booked) {
    throw new AppError("Sold Out / Insufficient seats", 400);
  }

  const total_price = event.rows[0].price * tickets_booked;

  const result = await pool.query(
    `
        INSERT INTO bookings(event_id, attendee_id, tickets_booked, total_price, status)
        VALUES ($1, $2, $3, $4, COALESCE($5, 'confirmed')) RETURNING *
        `,
    [event_id, user_id, tickets_booked, total_price, BOOKINGS_STATUS.confirmed],
  );

  const available_seats = event.rows[0].available_seats - tickets_booked;

  const updated_event = await pool.query(
    `
        UPDATE events
   SET available_seats = $1
   WHERE id = $2`,
    [available_seats, event_id],
  );

  return result.rows[0];
};

const getUserBookingsInDb = async (user_id: number) => {
  const result = await pool.query(
    `
      SELECT
        b.id,
        json_build_object(
          'id', e.id,
          'title', e.title,
          'date', e.date,
          'location', e.location
        ) AS event,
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

  return result.rows;
};


const cancelBookingsInDb = async (
  bookings_id: string,
  user_id: number,
) => {
  const bookings = await pool.query(
    `SELECT * FROM bookings WHERE id = $1`,
    [bookings_id],
  );

  if (bookings.rowCount === 0) {
    throw new AppError("Booking doesn't exist", 404);
  }

  if (bookings.rows[0].attendee_id !== user_id) {
    throw new AppError("Forbidden", 403);
  }

  if (bookings.rows[0].status === BOOKINGS_STATUS.cancelled) {
    throw new AppError("The booking status is already cancelled", 409);
  }

  const event = await pool.query(
    `SELECT * FROM events WHERE id = $1`,
    [bookings.rows[0].event_id],
  );

  if (new Date(event.rows[0].date).getTime() <= Date.now()) {
    throw new AppError("Event date has already passed", 400);
  }

  let available_seats: number = event.rows[0].available_seats;

  const tickets_booked: number = bookings.rows[0].tickets_booked;

  available_seats = available_seats + tickets_booked;

  await pool.query(
    `
      UPDATE events
      SET available_seats = $1,
          updated_at = NOW()
      WHERE id = $2
    `,
    [available_seats, event.rows[0].id],
  );

  const result = await pool.query(
    `
      UPDATE bookings
      SET status = $1,
          updated_at = NOW()
      WHERE id = $2
      RETURNING *
    `,
    [BOOKINGS_STATUS.cancelled, bookings_id],
  );

  return result.rows[0];
};

export const bookingSerivce = {
  bookEventTicketsInDb,
  getUserBookingsInDb,
  cancelBookingsInDb,
};
