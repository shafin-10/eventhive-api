import { Pool } from "pg";
import config from "../config";

export const pool = new Pool({
  connectionString: config.connection_string,
});

export const initDB = async () => {
  try {
    // query to create USERS table
    await pool.query(`
                CREATE TABLE IF NOT EXISTS users(
                id SERIAL PRIMARY KEY,
                name VARCHAR(255) NOT NULL,
                email VARCHAR(255) UNIQUE NOT NULL,
                password VARCHAR(255) NOT NULL,
                role VARCHAR(20) NOT NULL DEFAULT 'attendee',
                created_at TIMESTAMP DEFAULT NOW(),
                updated_at TIMESTAMP DEFAULT NOW()
            );
            `);

    // query to create EVENTS table
    await pool.query(`
            CREATE TABLE IF NOT EXISTS events(
                id SERIAL PRIMARY KEY,
                title VARCHAR(255) NOT NULL,
                description TEXT NOT NULL, 
                category VARCHAR(100) NOT NULL,
                date TIMESTAMP NOT NULL,
                location TEXT NOT NULL,
                total_seats INT NOT NULL CHECK(total_seats > 0),
                available_seats INT NOT NULL CHECK(
                    available_seats >= 0 AND available_seats <= total_seats
                ),
                price NUMERIC(10,2) NOT NULL DEFAULT 0.00 CHECK (price >= 0),
                organizer_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                created_at TIMESTAMP DEFAULT NOW(),
                updated_at TIMESTAMP DEFAULT NOW()
            )
            `);

    // query to create BOOKINGS table
    await pool.query(`
        CREATE TABLE IF NOT EXISTS bookings(
            id SERIAL PRIMARY KEY,
            event_id INT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
            attendee_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            tickets_booked INT NOT NULL CHECK(tickets_booked > 0),
            total_price NUMERIC(10,2) NOT NULL DEFAULT 0.00 CHECK (total_price >= 0),
            status VARCHAR(100) NOT NULL DEFAULT 'confirmed',
            created_at TIMESTAMP DEFAULT NOW(),
            updated_at TIMESTAMP DEFAULT NOW()
        )
            `);
    console.log("Database connected");
  } catch (error) {
    console.log(error);
  }
};
