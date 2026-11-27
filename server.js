require("dotenv").config();
const express = require("express");
const path = require("path");
const { Pool } = require("pg");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const cors = require("cors");
const nodemailer = require("nodemailer");

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || "fallback_secret_key_change_me";
const ADMIN_USER = process.env.ADMIN_USERNAME || "drpooja";
const ADMIN_PASS_HASH = bcrypt.hashSync(process.env.ADMIN_PASSWORD || "Swarnashree@2026", 10);

if (!process.env.DATABASE_URL) {
  console.error("ERROR: DATABASE_URL is missing in .env");
  process.exit(1);
}

// Cloud PostgreSQL Connection Pool
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

// Configure Nodemailer for Automated Email Notifications
const mailEnabled = Boolean(process.env.SMTP_USER && process.env.SMTP_PASS && process.env.DOCTOR_EMAIL);
const transporter = mailEnabled
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port: Number(process.env.SMTP_PORT) || 465,
      secure: Number(process.env.SMTP_PORT || 465) === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    })
  : null;

async function sendBookingEmail(booking) {
  if (!transporter) return;
  try {
    await transporter.sendMail({
      from: `"Swarnashree Homoeopathy" <${process.env.SMTP_USER}>`,
      to: process.env.DOCTOR_EMAIL,
      subject: `New Appointment [${booking.bookingRef}] — ${booking.patientName}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 560px; padding: 20px; border: 1px solid #dce5df; border-radius: 10px;">
          <h2 style="color: #193326; margin-top: 0;">New Patient Appointment</h2>
          <p><strong>Booking ID:</strong> ${booking.bookingRef}</p>
          <p><strong>Patient Name:</strong> ${booking.patientName} (${booking.age} yrs, ${booking.gender})</p>
          <p><strong>Phone / WhatsApp:</strong> ${booking.phone}</p>
          <p><strong>City:</strong> ${booking.city || "Not provided"}</p>
          <p><strong>Consultation Mode:</strong> ${booking.consultMode}</p>
          <p><strong>Preferred Date:</strong> ${booking.preferredDate || "Flexible"}</p>
          <p><strong>Health Concern:</strong><br/>${booking.concern}</p>
          <hr style="border:none; border-top:1px solid #eee; margin: 16px 0;" />
          <p style="font-size: 12px; color: #666;">Saved automatically in Swarnashree Homoeopathy Cloud SQL database.</p>
        </div>
      `,
    });
  } catch (err) {
    console.error("Email notification failed:", err.message);
  }
}

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json({ limit: "100kb" }));
app.use(express.static(path.join(__dirname, "public")));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  message: { error: "Too many requests from this IP, please try again later." },
});

function authenticateAdmin(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Unauthorized access" });
  }
  const token = authHeader.split(" ")[1];
  try {
    req.admin = jwt.verify(token, JWT_SECRET);
    next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired session" });
  }
}

app.get("/api/config", (req, res) => {
  res.json({
    whatsappNumber: process.env.CLINIC_WHATSAPP || "919309576244",
    clinicName: "Swarnashree Homoeopathy",
    doctorName: "Dr. Pooja Gadekar",
  });
});

// Create New Appointment
app.post("/api/appointments", apiLimiter, async (req, res) => {
  try {
    const {
      patientName,
      age,
      gender,
      phone,
      city,
      consultMode,
      preferredDate,
      concern,
      language,
    } = req.body;

    if (!patientName || !age || !phone || !consultMode || !concern) {
      return res.status(400).json({ error: "Please fill all required fields." });
    }

    const numericAge = parseInt(age, 10);
    if (isNaN(numericAge) || numericAge < 0 || numericAge > 120) {
      return res.status(400).json({ error: "Please enter a valid age." });
    }

    const bookingRef = "SH-" + Date.now().toString().slice(-6) + Math.floor(10 + Math.random() * 90);
    const cleanBooking = {
      bookingRef,
      patientName: String(patientName).trim().slice(0, 100),
      age: numericAge,
      gender: String(gender || "Not Specified").trim().slice(0, 30),
      phone: String(phone).trim().slice(0, 25),
      city: String(city || "").trim().slice(0, 80),
      consultMode: String(consultMode).trim().slice(0, 50),
      preferredDate: String(preferredDate || "").trim().slice(0, 30),
      concern: String(concern).trim().slice(0, 1000),
      language: language === "mr" ? "mr" : "en",
    };

    const result = await pool.query(
      `INSERT INTO appointments
      (booking_ref, patient_name, age, gender, phone, city, consult_mode, preferred_date, concern, language)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING id`,
      [
        cleanBooking.bookingRef,
        cleanBooking.patientName,
        cleanBooking.age,
        cleanBooking.gender,
        cleanBooking.phone,
        cleanBooking.city,
        cleanBooking.consultMode,
        cleanBooking.preferredDate,
        cleanBooking.concern,
        cleanBooking.language,
      ]
    );

    sendBookingEmail(cleanBooking);

    res.status(201).json({
      success: true,
      id: result.rows[0]?.id || null,
      bookingRef,
      message: "Appointment saved successfully!",
    });
  } catch (err) {
    console.error("Booking error:", err);
    res.status(500).json({ error: "Server error while saving appointment." });
  }
});

// Admin Login
app.post("/api/admin/login", apiLimiter, (req, res) => {
  const { username, password } = req.body;
  if (username === ADMIN_USER && bcrypt.compareSync(password || "", ADMIN_PASS_HASH)) {
    const token = jwt.sign({ username }, JWT_SECRET, { expiresIn: "12h" });
    return res.json({ success: true, token });
  }
  return res.status(401).json({ error: "Invalid username or password" });
});

// Get All Appointments & Stats
app.get("/api/admin/appointments", authenticateAdmin, async (req, res) => {
  try {
    const { status, search } = req.query;
    let query = "SELECT * FROM appointments WHERE 1=1";
    const params = [];

    if (status && status !== "All") {
      params.push(status);
      query += ` AND status = $${params.length}`;
    }

    if (search && search.trim() !== "") {
      params.push(`%${search.trim()}%`);
      const idx = params.length;
      query += ` AND (patient_name ILIKE $${idx} OR phone ILIKE $${idx} OR booking_ref ILIKE $${idx} OR city ILIKE $${idx})`;
    }

    query += " ORDER BY id DESC";

    const [rowsRes, statsRes] = await Promise.all([
      pool.query(query, params),
      pool.query(`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE status = 'Pending')::int AS pending,
          COUNT(*) FILTER (WHERE status = 'Confirmed')::int AS confirmed,
          COUNT(*) FILTER (WHERE status = 'Completed')::int AS completed
        FROM appointments
      `),
    ]);

    res.json({
      appointments: rowsRes.rows,
      stats: statsRes.rows[0] || { total: 0, pending: 0, confirmed: 0, completed: 0 },
    });
  } catch (err) {
    console.error("Fetch appointments error:", err);
    res.status(500).json({ error: "Failed to load appointments." });
  }
});

// Update Appointment Status & Notes
app.patch("/api/admin/appointments/:id", authenticateAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { status, doctor_notes } = req.body;

    const allowedStatuses = ["Pending", "Confirmed", "Completed", "Cancelled"];
    if (status && !allowedStatuses.includes(status)) {
      return res.status(400).json({ error: "Invalid status value." });
    }

    const existingRes = await pool.query("SELECT * FROM appointments WHERE id = $1", [id]);
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ error: "Appointment not found." });
    }

    const existing = existingRes.rows[0];
    const updatedStatus = status || existing.status;
    const updatedNotes =
      doctor_notes !== undefined ? String(doctor_notes).slice(0, 1000) : existing.doctor_notes;

    await pool.query("UPDATE appointments SET status = $1, doctor_notes = $2 WHERE id = $3", [
      updatedStatus,
      updatedNotes,
      id,
    ]);

    res.json({ success: true });
  } catch (err) {
    console.error("Update error:", err);
    res.status(500).json({ error: "Failed to update appointment." });
  }
});

// Delete Appointment
app.delete("/api/admin/appointments/:id", authenticateAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    await pool.query("DELETE FROM appointments WHERE id = $1", [id]);
    res.json({ success: true });
  } catch (err) {
    console.error("Delete error:", err);
    res.status(500).json({ error: "Failed to delete record." });
  }
});

// Fallback route
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// Initialize Database Table & Start Server
async function startServer() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS appointments (
        id SERIAL PRIMARY KEY,
        booking_ref VARCHAR(30) UNIQUE NOT NULL,
        patient_name VARCHAR(120) NOT NULL,
        age INTEGER NOT NULL,
        gender VARCHAR(30) DEFAULT 'Not Specified',
        phone VARCHAR(30) NOT NULL,
        city VARCHAR(100) DEFAULT '',
        consult_mode VARCHAR(60) NOT NULL,
        preferred_date VARCHAR(30) DEFAULT '',
        concern TEXT NOT NULL,
        language VARCHAR(10) DEFAULT 'en',
        status VARCHAR(30) DEFAULT 'Pending',
        doctor_notes TEXT DEFAULT '',
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    app.listen(PORT, () => {
      console.log(`Swarnashree Homoeopathy Server running on http://localhost:${PORT}`);
      console.log("Connected to Cloud PostgreSQL database.");
      console.log(`Email notifications: ${mailEnabled ? "ENABLED" : "NOT CONFIGURED"}`);
    });
  } catch (err) {
    console.error("Failed to connect to PostgreSQL:", err.message);
    process.exit(1);
  }
}

startServer();