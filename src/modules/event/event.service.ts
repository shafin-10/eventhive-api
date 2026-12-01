import type { Request, Response } from "express";
import type { IEventInput, IUpdateEventInput } from "./event.interface";
import { pool } from "../../db";
import { AppError } from "../../utils/AppError";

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

  // Validate event ID
  if (!Number.isInteger(eventId) || eventId <= 0) {
    throw new AppError("Invalid event ID", 400);
  }

  // Check empty request body
  const allowedFields = [
    "title",
    "description",
    "category",
    "date",
    "location",
    "total_seats",
    "price",
  ] as const;

  const payloadKeys = Object.keys(payload);

  if (payloadKeys.length === 0) {
    throw new AppError("At least one field is required", 400);
  }

  // Reject unsupported fields
  const invalidFields = payloadKeys.filter(
    (key) => !allowedFields.includes(key as typeof allowedFields[number])
  );

  if (invalidFields.length > 0) {
    throw new AppError(
      `Invalid fields: ${invalidFields.join(", ")}`,
      400,
    );
  }

  // Validate field values
  const {
    title,
    description,
    category,
    date,
    location,
    total_seats,
    price,
  } = payload;

  if (
    (title !== undefined && (typeof title !== "string" || !title.trim())) ||
    (description !== undefined && (typeof description !== "string" || !description.trim())) ||
    (category !== undefined && (typeof category !== "string" || !category.trim())) ||
    (location !== undefined && (typeof location !== "string" || !location.trim()))
  ) {
    throw new AppError("Text fields cannot be empty", 400);
  }

  if (date !== undefined && (
    typeof date !== "string" || isNaN(Date.parse(date))
  )) {
    throw new AppError("Invalid event date", 400);
  }

  if (
    total_seats !== undefined &&
    (!Number.isInteger(total_seats) || total_seats <= 0)
  ) {
    throw new AppError("Total seats must be a positive integer", 400);
  }

  if (
    price !== undefined &&
    (typeof price !== "number" || !Number.isFinite(price) || price < 0)
  ) {
    throw new AppError("Price must be a non-negative number", 400);
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // 1. Find and lock event
    const eventResult = await client.query(
      `SELECT id, organizer_id
       FROM events
       WHERE id = $1
       FOR UPDATE`,
      [eventId],
    );

    if (eventResult.rows.length === 0) {
      throw new AppError("Event not found", 404);
    }

    // 2. Check event ownership
    const event = eventResult.rows[0];

    if (Number(event.organizer_id) !== Number(organizerId)) {
      throw new AppError("Forbidden access", 403);
    }

    // 3. Calculate available seats if total_seats changes
    let availableSeats: number | undefined;

    if (total_seats !== undefined) {
      const soldResult = await client.query(
        `SELECT COALESCE(SUM(tickets_booked), 0) AS sold
         FROM bookings
         WHERE event_id = $1
         AND status = 'confirmed'`,
        [eventId],
      );

      const sold = Number(soldResult.rows[0].sold);

      availableSeats = total_seats - sold;

      if (availableSeats < 0) {
        throw new AppError(
          "Total seats cannot be lower than confirmed tickets sold",
          400,
        );
      }
    }

    // 4. Build dynamic UPDATE query
    const fieldMap: Record<string, string> = {
      title: "title",
      description: "description",
      category: "category",
      date: "date",
      location: "location",
      total_seats: "total_seats",
      price: "price",
    };

    const setClauses: string[] = [];
    const values: unknown[] = [];

    for (const key of allowedFields) {
      const value = payload[key];

      if (value !== undefined) {
        values.push(key === "date" ? new Date(value as string) : value);
        setClauses.push(`${fieldMap[key]} = $${values.length}`);
      }
    }

    // 5. Update available seats only when total_seats changes
    if (availableSeats !== undefined) {
      values.push(availableSeats);
      setClauses.push(`available_seats = $${values.length}`);
    }

    // 6. Update timestamp
    setClauses.push("updated_at = CURRENT_TIMESTAMP");

    values.push(eventId);

    const updateQuery = `
      UPDATE events
      SET ${setClauses.join(", ")}
      WHERE id = $${values.length}
      RETURNING *
    `;

    const result = await client.query(updateQuery, values);

    await client.query("COMMIT");

    return result.rows[0];

  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

//delete event
const deleteEventInDb = async () => {};

export const eventService = {
  createEventInDb,
  getAllEvenetsInDb,
  getEventsByIdInDb,
  updateEventInDB,
  deleteEventInDb,
};
