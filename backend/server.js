require("dotenv").config(); // MUST be first

const express = require("express");
const cors = require("cors");
const db = require("./db");

const app = express();

/* ==================================================
   CORS CONFIGURATION
================================================== */
app.use(cors({
  origin: "http://localhost:5173",   // Your Vite frontend
  methods: ["GET", "POST", "PUT", "DELETE"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials: true
}));

/* ==================================================
   PREVENT CACHING (FIX 304 ISSUES)
================================================== */
app.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

/* ==================================================
   MIDDLEWARE
================================================== */
app.use(express.json());

/* ==================================================
   IMPORT ROUTES
================================================== */
const authRoutes = require("./routes/auth");
const adminRoutes = require("./routes/admin");
const hierarchyRoutes = require("./routes/hierarchy");
const leaveCustomRoutes = require("./routes/leaveCustom"); // Unified Leave Logic

/* ==================================================
   REGISTER ROUTES — ALL UNDER /api ✅
================================================== */
app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/hierarchy", hierarchyRoutes);

/** * 🔥 Legacy /api/leave removed. 
 * All leave operations (Apply, Pending, Approve, History) 
 * now run through the Custom Hierarchy logic.
 */
app.use("/api/leave-custom", leaveCustomRoutes); 

/* ==================================================
   HEALTH CHECK
================================================== */
app.get("/", (req, res) => {
  res.send("Custom Hierarchy Backend is running");
});

app.get("/api/test-db", (req, res) => {
  db.query("SELECT 1", (err) => {
    if (err) return res.status(500).send("DB error");
    res.send("Database connection OK");
  });
});

/* ==================================================
   GLOBAL ERROR HANDLER
================================================== */
app.use((err, req, res, next) => {
  console.error("🔥 Server Error:", err);
  res.status(500).json({ message: "Internal Server Error" });
});

/* ==================================================
   START SERVER
================================================== */
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`⚙️  Mode: Strict Custom Hierarchy Only`);
});