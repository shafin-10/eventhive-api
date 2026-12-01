import type { IEventInput, IUpdateEventInput } from "./event.interface";
import { pool } from "../../db";
import { AppError, type IValidationError } from "../../utils/AppError";

//create event
const createEventInDb = async (organizerId: number, payload: IEventInput) => {
  if (!payload || typeof payload !== "object") {
    throw new AppError("Validation Error", 400, [
      { field: "body", message: "Request body is required" },
    ]);
  }

  const { title, description, category, date, location, total_seats, price } =
    payload as unknown as Record<string, unknown>;

  const errors: IValidationError[] = [];

  if (typeof title !== "string" || title.trim().length === 0) {
    errors.push({ field: "title", message: "Title is required" });
  }

  if (typeof description !== "string" || description.trim().length === 0) {
    errors.push({ field: "description", message: "Description is required" });
  }

  if (typeof category !== "string" || category.trim().length === 0) {
    errors.push({ field: "category", message: "Category is required" });
  }

  let eventDate: Date | null = null;
  if (typeof date !== "string" || date.trim().length === 0) {
    errors.push({ field: "date", message: "Valid event date is required" });
  } else {
    const parsedDate = new Date(date);
    if (isNaN(parsedDate.getTime())) {
      errors.push({ field: "date", message: "Invalid event date" });
    } else {
      eventDate = parsedDate;
    }
  }

  if (typeof location !== "string" || location.trim().length === 0) {
    errors.push({ field: "location", message: "Location is required" });
  }

  if (
    typeof total_seats !== "number" ||
    !Number.isInteger(total_seats) ||
    total_seats <= 0
  ) {
    errors.push({
      field: "total_seats",
      message: "Total seats must be a positive integer",
    });
  }

  if (typeof price !== "number" || !Number.isFinite(price) || price < 0) {
    errors.push({
      field: "price",
      message: "Price must be a non-negative number",
    });
  }

  if (errors.length > 0) {
    throw new AppError("Validation Error", 400, errors);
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
      (title as string).trim(),
      (description as string).trim(),
      (category as string).trim(),
      eventDate,
      (location as string).trim(),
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
  userRole: string,
  payload: IUpdateEventInput,
) => {
  const eventId = Number(id);

  if (
    !/^\d+$/.test(id) ||
    !Number.isInteger(eventId) ||
    eventId <= 0 ||
    eventId > 2147483647
  ) {
    throw new AppError("Invalid event ID", 400);
  }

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

    // 2. Check role and event ownership
    if (userRole !== "organizer" || Number(event.organizer_id) !== organizerId) {
      throw new AppError("You are not the owner of this event", 403);
    }

    if (!payload || typeof payload !== "object") {
      throw new AppError("Validation Error", 400, [
        { field: "body", message: "At least one field is required to update" },
      ]);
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
      throw new AppError("Validation Error", 400, [
        { field: "body", message: "At least one field is required to update" },
      ]);
    }

    // 5. Reject unsupported fields and validate field values
    const errors: IValidationError[] = [];
    const validatedUpdates: [string, unknown][] = [];

    for (const [key, value] of updates) {
      if (!allowedFields[key]) {
        errors.push({ field: key, message: `Invalid update field: ${key}` });
        continue;
      }

      if (
        key === "title" ||
        key === "description" ||
        key === "category" ||
        key === "location"
      ) {
        if (typeof value !== "string" || value.trim().length === 0) {
          errors.push({
            field: key,
            message: `${key} must be a non-empty string`,
          });
        } else {
          validatedUpdates.push([key, value.trim()]);
        }
      } else if (key === "date") {
        if (typeof value !== "string" || value.trim().length === 0) {
          errors.push({ field: "date", message: "Valid event date is required" });
        } else {
          const parsedDate = new Date(value);
          if (isNaN(parsedDate.getTime())) {
            errors.push({ field: "date", message: "Invalid event date" });
          } else {
            validatedUpdates.push([key, parsedDate]);
          }
        }
      } else if (key === "total_seats") {
        if (
          typeof value !== "number" ||
          !Number.isInteger(value) ||
          value <= 0
        ) {
          errors.push({
            field: "total_seats",
            message: "Total seats must be a positive integer",
          });
        } else {
          validatedUpdates.push([key, value]);
        }
      } else if (key === "price") {
        if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
          errors.push({
            field: "price",
            message: "Price must be a non-negative number",
          });
        } else {
          validatedUpdates.push([key, value]);
        }
      }
    }

    if (errors.length > 0) {
      throw new AppError("Validation Error", 400, errors);
    }

    // 6. Handle seat adjustment business logic
    let availableSeats: number | undefined;

    const newTotalSeats = validatedUpdates.find(
      ([key]) => key === "total_seats",
    );

    if (newTotalSeats) {
      const totalSeats = newTotalSeats[1] as number;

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

    for (const [key, value] of validatedUpdates) {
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
  userRole: string,
) => {
  const eventId = Number(id);

  if (
    !/^\d+$/.test(id) ||
    !Number.isInteger(eventId) ||
    eventId <= 0 ||
    eventId > 2147483647
  ) {
    throw new AppError("Invalid event ID", 400);
  }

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

    // 2. Check role and event ownership
    if (userRole !== "organizer" || Number(event.organizer_id) !== organizerId) {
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
