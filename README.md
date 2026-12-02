# 🎉 EventHive API

A modular, scalable backend platform for managing community events, ticket bookings with real-time seat inventory, and role-based access control (`attendee` and `organizer`).

## 🔗 Links

- **Live Deployment URL:** https://eventhive-api-chi.vercel.app/
- **Technical Interview Video:** https://drive.google.com/drive/folders/1R1UH4f2C-7H19UA0k87AKuMfeP3R91IE?usp=drive_link

---

## 🛠️ Tech Stack & Architecture

- **Runtime:** Node.js (LTS 22.x / 24.x)
- **Language:** TypeScript (`strict: true`)
- **Framework:** Express.js 5.x (Feature-based modular layered architecture: `route` → `controller` → `service`)
- **Database:** PostgreSQL using native `pg` (`Pool`) with parameterized raw SQL queries (`$1, $2, ...`) — no ORM
- **Authentication & Security:** `bcrypt` (10 salt rounds) & `jsonwebtoken` (JWT)
- **Error Handling:** Centralized error-handling middleware using custom `AppError`

### Project Structure

```text
├── README.md
├── package.json
├── tsconfig.json
├── .env.example
└── src/
    ├── app.ts
    ├── server.ts
    ├── config/
    │   └── index.ts
    ├── db/
    │   └── index.ts
    ├── middleware/
    │   ├── auth.middleware.ts
    │   ├── error.middleware.ts
    │   └── index.d.ts
    ├── types/
    │   └── index.ts
    ├── utils/
    │   ├── AppError.ts
    │   └── sendReponse.ts
    └── modules/
        ├── auth/
        │   ├── auth.interface.ts
        │   ├── auth.route.ts
        │   ├── auth.controller.ts
        │   └── auth.service.ts
        ├── event/
        │   ├── event.interface.ts
        │   ├── event.route.ts
        │   ├── event.controller.ts
        │   └── event.service.ts
        └── booking/
            ├── bookings.interface.ts
            ├── booking.route.ts
            ├── booking.controller.ts
            └── booking.service.ts
```

---

## 👥 User Roles & Permissions

| Role | Allowed Actions |
| :--- | :--- |
| **`attendee`** | Register, log in, browse/search all events, book tickets, view own booking history, cancel own bookings |
| **`organizer`** | All `attendee` permissions (except booking tickets for own events — rejected with `403`), plus create, update, and delete own events |

---

## 🗄️ Database Schema

Tables are initialized automatically on startup via `initDB()` in `src/db/index.ts` with `PRIMARY KEY`, `FOREIGN KEY`, `UNIQUE`, `NOT NULL`, and `CHECK` constraints:

- **`users`**: `id`, `name`, `email` (unique), `password` (hashed), `role` (`attendee` | `organizer`, default `attendee`), `created_at`, `updated_at`
- **`events`**: `id`, `title`, `description`, `category`, `date`, `location`, `total_seats` (`> 0`), `available_seats` (`0 <= available_seats <= total_seats`), `price` (`>= 0`, `NUMERIC(10,2)`), `organizer_id` (FK → `users.id`), `created_at`, `updated_at`
- **`bookings`**: `id`, `event_id` (FK → `events.id` `ON DELETE CASCADE`), `attendee_id` (FK → `users.id` `ON DELETE CASCADE`), `tickets_booked` (`> 0`), `total_price` (`NUMERIC(10,2)`), `status` (`confirmed` | `cancelled`, default `confirmed`), `created_at`, `updated_at`

---

## ⚙️ Local Setup Instructions

### 1. Clone the repository

```bash
git clone https://github.com/shafin-10/eventhive-api
cd eventhive
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

See [`.env.example`](.env.example):

```env
PORT=5000
DATABASE_URL=postgresql://username:password@host:5432/eventhive
JWT_SECRET=your_jwt_secret_key
JWT_EXPIRES_IN=7d
```

| Variable | Description |
| :--- | :--- |
| `PORT` | Port the Express server listens on (e.g., `5000`) |
| `DATABASE_URL` | PostgreSQL connection string (e.g., NeonDB, Supabase, Aiven, or local Postgres) |
| `JWT_SECRET` | Secret key used to sign and verify JWT tokens |
| `JWT_EXPIRES_IN` | Token expiration duration (e.g., `7d`) |

### 4. Start the development server

```bash
npm run dev
```

The server will initialize the PostgreSQL tables automatically and start at `http://localhost:5000`.

---

## 🔐 Authentication Header

All protected endpoints expect the JWT token in the `Authorization` header in either format:

```text
Authorization: Bearer <JWT_TOKEN>
```

or

```text
Authorization: <JWT_TOKEN>
```

---

## 🌐 API Endpoints Documentation

### Standard Response Formats

**Success Response:**
```json
{
  "success": true,
  "message": "Operation description",
  "data": {}
}
```

**Error Response:**
```json
{
  "success": false,
  "message": "Validation Error",
  "errors": [
    { "field": "tickets_booked", "message": "Must be at least 1" }
  ]
}
```

---

### 🔹 Authentication Module

#### 1. User Registration
- **Endpoint:** `POST /api/v1/auth/signup`
- **Access:** Public
- **Request Body:** (`role` is optional and defaults to `attendee`; accepts `attendee` or `organizer`)
  ```json
  {
    "name": "Sarah Connor",
    "email": "sarah@eventhive.com",
    "password": "securePassword123",
    "role": "organizer"
  }
  ```
- **Success Response (`201 Created`):**
  ```json
  {
    "success": true,
    "message": "User registered successfully",
    "data": {
      "id": 1,
      "name": "Sarah Connor",
      "email": "sarah@eventhive.com",
      "role": "organizer",
      "created_at": "2026-11-15T09:00:00.000Z",
      "updated_at": "2026-11-15T09:00:00.000Z"
    }
  }
  ```
- **Errors:** `400` Validation failure · `409` Email already registered

#### 2. User Login
- **Endpoint:** `POST /api/v1/auth/login`
- **Access:** Public
- **Request Body:**
  ```json
  {
    "email": "sarah@eventhive.com",
    "password": "securePassword123"
  }
  ```
- **Success Response (`200 OK`):**
  ```json
  {
    "success": true,
    "message": "Login successful",
    "data": {
      "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
      "user": {
        "id": 1,
        "name": "Sarah Connor",
        "email": "sarah@eventhive.com",
        "role": "organizer"
      }
    }
  }
  ```
- **Errors:** `400` Validation failure · `401` Invalid email or password

---

### 🔹 Events Module

#### 3. Create Event
- **Endpoint:** `POST /api/v1/events`
- **Access:** Protected (`organizer` role only)
- **Request Body:**
  ```json
  {
    "title": "TypeScript Advanced Architecture",
    "description": "Deep dive into enterprise TS patterns and modular design.",
    "category": "tech",
    "date": "2026-12-10T10:00:00.000Z",
    "location": "Dhaka Tech Hub",
    "total_seats": 50,
    "price": 1500.00
  }
  ```
- **Success Response (`201 Created`):**
  ```json
  {
    "success": true,
    "message": "Event created successfully",
    "data": {
      "id": 1,
      "title": "TypeScript Advanced Architecture",
      "description": "Deep dive into enterprise TS patterns and modular design.",
      "category": "tech",
      "date": "2026-12-10T10:00:00.000Z",
      "location": "Dhaka Tech Hub",
      "total_seats": 50,
      "available_seats": 50,
      "price": "1500.00",
      "organizer_id": 1,
      "created_at": "2026-11-15T10:30:00.000Z",
      "updated_at": "2026-11-15T10:30:00.000Z"
    }
  }
  ```
- **Errors:** `400` Validation failure · `401` Unauthorized · `403` Forbidden (not an organizer)

#### 4. Get All Events
- **Endpoint:** `GET /api/v1/events` (optional query: `?search=TypeScript`)
- **Access:** Public
- **Query Parameters:**
  - `search` *(optional)*: Case-insensitive partial match (`ILIKE`) on `title` or `description`. Results are ordered by `created_at` descending.
- **Success Response (`200 OK`):**
  ```json
  {
    "success": true,
    "message": "Events retrieved successfully",
    "data": [
      {
        "id": 1,
        "title": "TypeScript Advanced Architecture",
        "description": "Deep dive into enterprise TS patterns and modular design.",
        "category": "tech",
        "date": "2026-12-10T10:00:00.000Z",
        "location": "Dhaka Tech Hub",
        "total_seats": 50,
        "available_seats": 50,
        "price": "1500.00",
        "organizer_id": 1,
        "created_at": "2026-11-15T10:30:00.000Z",
        "updated_at": "2026-11-15T10:30:00.000Z"
      }
    ]
  }
  ```

#### 5. Get Single Event by ID
- **Endpoint:** `GET /api/v1/events/:id`
- **Access:** Public
- **Success Response (`200 OK`):**
  ```json
  {
    "success": true,
    "message": "Event retrieved successfully",
    "data": {
      "id": 1,
      "title": "TypeScript Advanced Architecture",
      "description": "Deep dive into enterprise TS patterns and modular design.",
      "category": "tech",
      "date": "2026-12-10T10:00:00.000Z",
      "location": "Dhaka Tech Hub",
      "total_seats": 50,
      "available_seats": 50,
      "price": "1500.00",
      "organizer_id": 1,
      "organizer": {
        "id": 1,
        "name": "Sarah Connor",
        "email": "sarah@eventhive.com"
      },
      "created_at": "2026-11-15T10:30:00.000Z",
      "updated_at": "2026-11-15T10:30:00.000Z"
    }
  }
  ```
- **Errors:** `400` Invalid event ID · `404` Event not found

#### 6. Update Event
- **Endpoint:** `PATCH /api/v1/events/:id`
- **Access:** Protected (`organizer` who owns the event)
- **Updatable Fields:** `title`, `description`, `category`, `date`, `location`, `total_seats`, `price` (at least one required)
- **Business Rules:** Updating `total_seats` recalculates `available_seats = new_total_seats - confirmed_tickets_sold`. Rejects with `400` if `new_total_seats` is lower than tickets already sold.
- **Request Body:**
  ```json
  {
    "title": "TypeScript Masterclass",
    "total_seats": 60
  }
  ```
- **Success Response (`200 OK`):**
  ```json
  {
    "success": true,
    "message": "Event updated successfully",
    "data": {
      "id": 1,
      "title": "TypeScript Masterclass",
      "description": "Deep dive into enterprise TS patterns and modular design.",
      "category": "tech",
      "date": "2026-12-10T10:00:00.000Z",
      "location": "Dhaka Tech Hub",
      "total_seats": 60,
      "available_seats": 60,
      "price": "1500.00",
      "organizer_id": 1,
      "created_at": "2026-11-15T10:30:00.000Z",
      "updated_at": "2026-11-15T11:00:00.000Z"
    }
  }
  ```
- **Errors:** `400` Validation failure / empty body / `total_seats` below sold · `401` Unauthorized · `403` Forbidden · `404` Event not found

#### 7. Delete Event
- **Endpoint:** `DELETE /api/v1/events/:id`
- **Access:** Protected (`organizer` who owns the event)
- **Business Rules:** Cannot delete an event that has `confirmed` bookings (`400`). Any `cancelled` bookings are removed automatically via cascade delete.
- **Success Response (`200 OK`):**
  ```json
  {
    "success": true,
    "message": "Event deleted successfully",
    "data": null
  }
  ```
- **Errors:** `400` Invalid ID / event has confirmed bookings · `401` Unauthorized · `403` Forbidden · `404` Event not found

---

### 🔹 Bookings Module

#### 8. Book Event Tickets
- **Endpoint:** `POST /api/v1/bookings`
- **Access:** Protected (`attendee` or `organizer`)
- **Request Body:**
  ```json
  {
    "event_id": 1,
    "tickets_booked": 2
  }
  ```
- **Business Rules:**
  - Organizers cannot book tickets for their own events (`403`).
  - Cannot book events whose date has already passed (`400`).
  - Validates sufficient `available_seats`, calculates `total_price = event.price * tickets_booked`, decrements `available_seats`, and inserts a `confirmed` booking atomically inside a transaction.
- **Success Response (`201 Created`):**
  ```json
  {
    "success": true,
    "message": "Tickets booked successfully",
    "data": {
      "id": 1,
      "event_id": 1,
      "attendee_id": 2,
      "tickets_booked": 2,
      "total_price": "3000.00",
      "status": "confirmed",
      "created_at": "2026-11-15T11:15:00.000Z",
      "updated_at": "2026-11-15T11:15:00.000Z"
    }
  }
  ```
- **Errors:** `400` Validation failure / insufficient seats / event already passed · `401` Unauthorized · `403` Organizer booking own event · `404` Event not found

#### 9. Get User Bookings
- **Endpoint:** `GET /api/v1/bookings`
- **Access:** Protected (returns bookings belonging to the authenticated user, newest first)
- **Success Response (`200 OK`):**
  ```json
  {
    "success": true,
    "message": "Bookings retrieved successfully",
    "data": [
      {
        "id": 1,
        "event": {
          "id": 1,
          "title": "TypeScript Masterclass",
          "date": "2026-12-10T10:00:00.000Z",
          "location": "Dhaka Tech Hub"
        },
        "tickets_booked": 2,
        "total_price": "3000.00",
        "status": "confirmed",
        "created_at": "2026-11-15T11:15:00.000Z"
      }
    ]
  }
  ```
- **Errors:** `401` Unauthorized

#### 10. Cancel Booking
- **Endpoint:** `PATCH /api/v1/bookings/:id/cancel`
- **Access:** Protected (authenticated user who owns the booking)
- **Business Rules:**
  - Checks booking existence (`404`) then ownership (`403`).
  - Returns `409` if already `cancelled`, and `400` if the event date has already passed.
  - Atomically updates booking status to `cancelled` and restores `tickets_booked` to `events.available_seats`.
- **Success Response (`200 OK`):**
  ```json
  {
    "success": true,
    "message": "Booking cancelled successfully",
    "data": {
      "id": 1,
      "event_id": 1,
      "attendee_id": 2,
      "tickets_booked": 2,
      "total_price": "3000.00",
      "status": "cancelled",
      "created_at": "2026-11-15T11:15:00.000Z",
      "updated_at": "2026-11-15T12:00:00.000Z"
    }
  }
  ```
- **Errors:** `400` Invalid ID / event already passed · `401` Unauthorized · `403` Forbidden · `404` Booking not found · `409` Already cancelled

---

## 🚨 HTTP Status Codes

| Status Code | Meaning |
| :--- | :--- |
| `200 OK` | Successful `GET`, `PATCH`, `DELETE` requests |
| `201 Created` | Successful `POST` resource creation |
| `400 Bad Request` | Validation failure, invalid ID/input, insufficient seats, past event, `total_seats` below sold, or deleting event with confirmed bookings |
| `401 Unauthorized` | Missing, expired, or invalid JWT token, or invalid login credentials |
| `403 Forbidden` | Insufficient role permission, organizer booking own event, or accessing/modifying another user's resource |
| `404 Not Found` | Resource (`event`, `booking`, or route) not found |
| `409 Conflict` | Duplicate email or cancelling an already cancelled booking |
| `500 Internal Server Error` | Unexpected server or database failure |
