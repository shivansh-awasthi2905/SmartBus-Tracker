# SmartBus Tracker

SmartBus Tracker is a campus transportation monitoring and demand analysis web application built with Node.js, Express, MongoDB, and vanilla JavaScript.

The application provides a public departure board, simulated real-time bus tracking, administrative fleet controls, notice management, and a travel-demand analysis system for identifying high-demand transport slots.

## Features

### Public Departure Board

- View scheduled campus buses and departure times.
- Search buses by route, destination, bus number, or stop.
- Filter buses by on-time, delayed, completed, or in-transit status.
- View estimated arrival information and route details.
- Open the tracking view for buses with tracking visibility enabled.
- View transport notices published by administrators.

### Simulated Bus Tracking

- Visualize bus positions on an interactive map.
- Track progress across route stops.
- Calculate estimated arrival times for upcoming stops.
- Simulate GPS-enabled bus movement using route schedules and stored live state.
- Display bus status and delay information.

The current implementation uses simulated GPS coordinates and schedule-based movement rather than physical GPS hardware.

### Admin Dashboard

- Secure administrator login using JWT authentication.
- Add, update, and delete buses and routes.
- Enable or disable GPS visibility.
- Inject bus delays for simulation and testing.
- Manually move buses between route stops.
- Reset bus simulation state.
- Synchronize transport schedules from the LNMIIT transportation webpage.
- Manage transport notices and email recipients.

### Notice and Email System

- Publish transport notices from the admin dashboard.
- Display the latest notice on the public departure board.
- Store notice recipients in MongoDB.
- Send notice emails using Nodemailer and SMTP configuration.
- Add or remove notice recipients through the admin interface.

### Travel Demand Analysis

- Upload student travel-demand data using CSV files.
- Validate and normalize email, date, time, and travel direction.
- Aggregate demand by date, time slot, and direction.
- Compare passenger demand with available bus capacity.
- Generate alerts for oversubscribed transport slots.
- Create additional buses from demand alerts.
- View demand summaries and analysis results from the admin dashboard.
- Generate sample CSV data using upcoming dates for testing.

## Tech Stack

### Backend

- Node.js
- Express.js
- MongoDB
- Mongoose
- JSON Web Tokens
- bcryptjs
- Nodemailer

### Frontend

- HTML
- CSS
- Vanilla JavaScript
- Leaflet.js

## Project Structure

```text
public/
  admin.html
  index.html
  login.html
  map.html
  assets/
  css/
  js/

server/
  server.js
  config/
  middleware/
  models/
  routes/
  seed/
  services/
```

## Core Backend Components

### Authentication

Admin authentication is handled using JWT tokens.

Passwords are hashed with bcrypt and protected routes validate the bearer token through authentication middleware.

### Tracking and Simulation

`server/services/simulator.js` calculates simulated bus positions using route schedules, delay information, and stored live state.

`server/services/etaCalculator.js` calculates estimated arrival times for upcoming stops.

`server/services/statusEngine.js` determines bus visibility and operational status.

### Demand Engine

`server/services/demandEngine.js` handles:

- CSV parsing and validation.
- Travel-direction normalization.
- Demand aggregation.
- Capacity comparison.
- Demand alert generation.
- Additional bus creation.

### Email Notifications

`server/services/emailService.js` uses Nodemailer and SMTP configuration to send transport notices to configured recipients.

## Database Models

The application uses the following MongoDB models:

- `Admin` — administrator accounts.
- `Route` — transport routes and scheduled stops.
- `Bus` — bus schedule and tracking configuration.
- `LiveState` — simulated bus position and progress.
- `Notice` — transport notices.
- `Subscriber` — notice email recipients.
- `TravelDemand` — uploaded passenger demand entries.
- `DemandAlert` — alerts generated for high-demand slots.

## Setup and Installation

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Create a `.env` file in the project root.

You can use `.env.example` as a template:

```env
PORT=3000
MONGODB_URI=mongodb://localhost:27017/bus-tracker
JWT_SECRET=replace_with_a_long_random_secret

SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_gmail_app_password
EMAIL_FROM="Bus Tracker <your_email@gmail.com>"

PREDEFINED_NOTICE_EMAILS=student1@example.com,student2@example.com,staff@example.com
```

### 3. Seed the database

```bash
npm run seed
```

The seed script creates initial transport data and a default administrator account.

### 4. Start the application

```bash
npm start
```

For development with automatic restart:

```bash
npm run dev
```

## Local URLs

Public departure board:

```text
http://localhost:3000/
```

Admin dashboard:

```text
http://localhost:3000/admin.html
```

Bus tracking view:

```text
http://localhost:3000/map.html?id=<busId>
```

## Default Admin Account

The seed script creates the following development account:

```text
Username: admin
Password: admin123
```

The default credentials are intended for local development and demonstration only.

## API Overview

### Authentication

```text
POST /api/auth/login
```

### Public Tracking APIs

```text
GET /api/buses
GET /api/buses/routes
GET /api/tracking/board
GET /api/tracking/bus/:id
GET /api/notices
```

### Admin Bus APIs

```text
POST   /api/buses
PUT    /api/buses/:id
DELETE /api/buses/:id
PATCH  /api/buses/:id/delay
PATCH  /api/buses/:id/gps
PATCH  /api/buses/:id/move
POST   /api/buses/seed
POST   /api/buses/reset
```

### Demand APIs

```text
POST   /api/demand/upload
GET    /api/demand/responses
GET    /api/demand/summary
POST   /api/demand/analyze
GET    /api/demand/alerts
POST   /api/demand/alerts/:id/add-bus
POST   /api/demand/alerts/:id/dismiss
DELETE /api/demand/clear
```

Administrative endpoints require:

```text
Authorization: Bearer <token>
```

## Available Scripts

```bash
npm start
```

Starts the Express server.

```bash
npm run dev
```

Starts the server using Nodemon.

```bash
npm run seed
```

Seeds the MongoDB database with initial application data.

## Security Notes

- Never commit a real `.env` file.
- Use a long, random `JWT_SECRET`.
- Change default administrator credentials before production deployment.
- Use provider-specific SMTP credentials or application passwords.
- The current application is intended as an academic and demonstration project.

## Future Improvements

- Integrate physical GPS hardware or a real telemetry provider.
- Add role-based administrative permissions.
- Add automated tests for demand parsing and route simulation.
- Containerize the application using Docker.
- Add historical fleet analytics and transport utilization dashboards.

## License

This project is intended for academic and educational use.