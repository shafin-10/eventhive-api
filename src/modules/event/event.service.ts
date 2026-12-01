import type { Request, Response } from "express";
import type { IEventInput, IUpdateEventInput } from "./event.interface";
import { pool } from "../../db";
import { AppError } from '../../utils/AppError';

//create event
const createEventInDb = async (organizerId: number, payload: IEventInput) => {
  const { title, description, category, date, location, total_seats, price } =
    payload;

  if (
    !title ||
    !description ||
    !category ||
    !date ||
    !location ||
    total_seats === undefined ||
    price === undefined
  ) {
    throw new AppError("All fields are required", 400);
  }

  const eventDate = new Date(date);

  if (isNaN(eventDate.getTime())) {
    throw new AppError("Invalid event date", 400);
  }

  if (!Number.isInteger(total_seats) || total_seats <= 0) {
    throw new AppError("Total seats must be a positive integer", 400);
  }

  if (price < 0) {
    throw new AppError("Price cannot be negative", 400);
  }

  const result = await pool.query(
    `INSERT INTO events (
        title,
        description,
        category,
        date,
        location,
        total_seats,
        available_seats,
        price,
        organizer_id
    )
    VALUES ($1, $2, $3, $4, $5, $6, $6, $7, $8)
    RETURNING *`,
    [
      title,
      description,
      category,
      eventDate,
      location,
      total_seats,
      price,
      organizerId,
    ],
  );

  return result.rows[0];
};

//Get All Events (With Optional Search Query)
const getAllEvenetsInDb = async (search?: string) => {
  let query = `
    SELECT *
    FROM events
  `;

  const values: string[] = [];

  if (search) {
    query += `
      WHERE title ILIKE $1
      OR description ILIKE $1
    `;

    values.push(`%${search}%`);
  }

  query += ` ORDER BY created_at DESC`;

  const result = await pool.query(query, values);

  return result.rows;
};

//Get Single Event by ID
const getEventsByIdInDb = async (id: string) => {
  // Validate ID
  const eventId = Number(id);

  if (!Number.isInteger(eventId) || eventId <= 0) {
    throw new AppError("Invalid event ID", 400);
  }

  const result = await pool.query(
    `
      SELECT
        e.*,
        json_build_object(
          'id', u.id,
          'name', u.name,
          'email', u.email
        ) AS organizer
      FROM events e
      JOIN users u ON e.organizer_id = u.id
      WHERE e.id = $1
    `,
    [eventId],
  );

  if (result.rows.length === 0) {
    throw new AppError("Event not found", 404);
  }

  return result.rows[0];
};
//Update Event

const updateEventInDB = async (
  id: string,
  organizerId: number,
  payload: IUpdateEventInput,
) => {
  const eventId = Number(id);

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // 1. Find event and lock its row
    const eventResult = await client.query(
      `
      SELECT *
      FROM events
      WHERE id = $1
      FOR UPDATE
      `,
      [eventId],
    );

    if (eventResult.rows.length === 0) {
      throw new AppError("Event not found", 404);
    }

    const event = eventResult.rows[0];

    // 2. Check event ownership
    if (Number(event.organizer_id) !== organizerId) {
      throw new AppError("You are not the owner of this event", 403);
    }

    // 3. Define allowed fields
    const allowedFields: Record<string, string> = {
      title: "title",
      description: "description",
      category: "category",
      date: "date",
      location: "location",
      total_seats: "total_seats",
      price: "price",
    };

    // 4. Get only provided fields
    const updates = Object.entries(payload).filter(
      ([, value]) => value !== undefined,
    );

    if (updates.length === 0) {
      throw new AppError(
        "At least one field is required to update",
        400,
      );
    }

    // 5. Reject unsupported fields
    for (const [key] of updates) {
      if (!allowedFields[key]) {
        throw new AppError(`Invalid update field: ${key}`, 400);
      }
    }

    // 6. Handle seat adjustment business logic
    let availableSeats: number | undefined;

    const newTotalSeats = updates.find(
      ([key]) => key === "total_seats",
    );

    if (newTotalSeats) {
      const totalSeats = Number(newTotalSeats[1]);

      if (!Number.isInteger(totalSeats) || totalSeats <= 0) {
        throw new AppError(
          "Total seats must be a positive integer",
          400,
        );
      }

      // Count confirmed tickets
      const soldResult = await client.query(
        `
        SELECT COALESCE(SUM(tickets_booked), 0) AS sold
        FROM bookings
        WHERE event_id = $1
        AND status = 'confirmed'
        `,
        [eventId],
      );

      const sold = Number(soldResult.rows[0].sold);

      // Check whether new seats are below sold tickets
      if (totalSeats < sold) {
        throw new AppError(
          "Total seats cannot be less than tickets already sold",
          400,
        );
      }

      availableSeats = totalSeats - sold;
    }

    // 7. Build dynamic UPDATE query
    const setClauses: string[] = [];
    const values: unknown[] = [];

    for (const [key, value] of updates) {
      values.push(value);

      setClauses.push(
        `${allowedFields[key]} = $${values.length}`,
      );
    }

    // Update available seats only when total_seats is provided
    if (availableSeats !== undefined) {
      values.push(availableSeats);

      setClauses.push(
        `available_seats = $${values.length}`,
      );
    }

    // Update timestamp
    setClauses.push("updated_at = NOW()");

    // Event ID parameter
    values.push(eventId);

    // 8. Execute UPDATE query
    const updateResult = await client.query(
      `
      UPDATE events
      SET ${setClauses.join(", ")}
      WHERE id = $${values.length}
      RETURNING *
      `,
      values,
    );

    // 9. Commit transaction
    await client.query("COMMIT");

    return updateResult.rows[0];

  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

//delete event
const deleteEventInDb = async (
  id: string,
  organizerId: number,
) => {
  
  const eventId = Number(id);

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // 1. Find event and lock the row
    const eventResult = await client.query(
      `
      SELECT *
      FROM events
      WHERE id = $1
      FOR UPDATE
      `,
      [eventId],
    );

    if (eventResult.rows.length === 0) {
      throw new AppError("Event not found", 404);
    }

    const event = eventResult.rows[0];

    // 2. Check event ownership
    if (Number(event.organizer_id) !== organizerId) {
      throw new AppError(
        "Not the owner",
        403,
      );
    }

    // 3. Check confirmed bookings
    const bookingResult = await client.query(
      `
      SELECT id
      FROM bookings
      WHERE event_id = $1
      AND status = 'confirmed'
      LIMIT 1
      `,
      [eventId],
    );

    if (bookingResult.rows.length > 0) {
      throw new AppError(
        "Cannot delete event because it has confirmed bookings",
        400,
      );
    }

    // 4. Delete event
    await client.query(
      `
      DELETE FROM events
      WHERE id = $1
      `,
      [eventId],
    );

    // 5. Commit transaction
    await client.query("COMMIT");

    return null;

  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const eventService = {
  createEventInDb,
  getAllEvenetsInDb,
  getEventsByIdInDb,
  updateEventInDB,
  deleteEventInDb,
};
