const express = require("express");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const db = require("../db");
const { sendMail } = require("../utils/mailer");
const { verifyToken } = require("../middleware/authMiddleware");

const router = express.Router();

/* ================= LOGIN USING EMPID ================= */
router.post("/login", (req, res) => {
  const { empid, password } = req.body;

  if (!empid || !password) {
    return res.status(400).json({ message: "Employee ID and password required" });
  }

  db.query(
    "SELECT * FROM employees WHERE empid = ?",
    [empid],
    async (err, rows) => {
      if (err) return res.status(500).json({ message: "Database error" });
      if (rows.length === 0)
        return res.status(401).json({ message: "Invalid Employee ID" });

      const user = rows[0];

      if (user.status !== "Active") {
        return res.status(403).json({ message: "Employee is inactive" });
      }

      const match = await bcrypt.compare(password, user.password);
      if (!match)
        return res.status(401).json({ message: "Wrong password" });

      const token = jwt.sign(
        { empid: user.empid },
        process.env.JWT_SECRET,
        { expiresIn: "1d" }
      );

      res.json({
        message: "Login successful",
        token,
        user: {
          sno: user.sno,
          empid: user.empid,
          empname: user.empname,
          designation: user.designation,
          role: user.role,
          status: user.status,
          cl: user.cl,
          sl: user.sl,
          lop: user.lop,
          balance_leave: user.balance_leave,
          email: user.email,
        },
      });
    }
  );
});

/* ================= FORGOT PASSWORD USING EMPID ================= */
router.post("/forgot-password", (req, res) => {
  const { empid } = req.body;

  if (!empid) {
    return res.status(400).json({ message: "Employee ID required" });
  }

  db.query(
    "SELECT * FROM employees WHERE empid = ?",
    [empid],
    async (err, rows) => {
      if (err) return res.status(500).json({ message: "Database error" });
      if (rows.length === 0)
        return res.status(404).json({ message: "Employee not found" });

      const user = rows[0];

      if (!user.email) {
        return res.status(400).json({ message: "No email registered" });
      }

      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      const expiry = new Date(Date.now() + 5 * 60 * 1000); // 5 min

      db.query(
        "UPDATE employees SET otp = ?, otp_expiry = ? WHERE empid = ?",
        [otp, expiry, empid],
        async (err) => {
          if (err)
            return res.status(500).json({ message: "Failed to generate OTP" });

          try {
            await sendMail(
              user.email,
              "Your Password Reset OTP",
              `
              <h3>Password Reset Request</h3>
              <p>Your OTP is:</p>
              <h2 style="color:#2563eb">${otp}</h2>
              <p>This OTP is valid for 5 minutes.</p>
              `
            );

            res.json({ message: "OTP sent to your registered email" });
          } catch (mailErr) {
            console.error("Mailer error:", mailErr);
            res.status(500).json({ message: "Failed to send OTP email" });
          }
        }
      );
    }
  );
});

/* ================= RESET PASSWORD ================= */
router.post("/reset-password", async (req, res) => {
  const { empid, otp, newPassword } = req.body;

  db.query(
    "SELECT * FROM employees WHERE empid = ?",
    [empid],
    async (err, rows) => {
      if (err || rows.length === 0)
        return res.status(404).json({ message: "Invalid request" });

      const user = rows[0];

      if (user.otp !== otp)
        return res.status(400).json({ message: "Invalid OTP" });

      if (new Date(user.otp_expiry) < new Date())
        return res.status(400).json({ message: "OTP expired" });

      const hashedPassword = await bcrypt.hash(newPassword, 10);

      db.query(
        "UPDATE employees SET password = ?, otp = NULL, otp_expiry = NULL WHERE empid = ?",
        [hashedPassword, empid],
        (err) => {
          if (err)
            return res.status(500).json({ message: "Failed to reset password" });

          res.json({ message: "Password reset successful" });
        }
      );
    }
  );
});

/* ================= GET FRESH USER DATA ================= */
/* ================= GET FRESH USER DATA (WITH HIERARCHY FLAGS) ================= */
router.get("/user/:empid", (req, res) => {
  db.query(
    `SELECT 
        sno, 
        empid, 
        empname, 
        designation, 
        role, 
        status, 
        cl, 
        sl, 
        lop, 
        balance_leave, 
        email,
        approval_flow,        -- 🔥 Added for custom workflow
        is_custom_hierarchy   -- 🔥 Added for workflow detection
     FROM employees 
     WHERE empid = ?`,
    [req.params.empid],
    (err, rows) => {
      if (err) {
        console.error("Fetch user error:", err);
        return res.status(500).json({ message: "Database error" });
      }
      
      if (rows.length === 0) {
        return res.status(404).json({ message: "User not found" });
      }

      // Return the complete user object including the new flags
      res.json(rows[0]);
    }
  );
});
/* ================= CHANGE PASSWORD (LOGGED IN USER) ================= */
router.post("/change-password", verifyToken, async (req, res) => {
  const { oldPassword, newPassword } = req.body;
  const empid = req.user.empid;

  if (!oldPassword || !newPassword) {
    return res.status(400).json({ message: "All fields required" });
  }

  db.query(
    "SELECT password FROM employees WHERE empid = ?",
    [empid],
    async (err, rows) => {
      if (err || rows.length === 0)
        return res.status(400).json({ message: "User not found" });

      const match = await bcrypt.compare(oldPassword, rows[0].password);

      if (!match)
        return res.status(401).json({ message: "Old password incorrect" });

      const hashedPassword = await bcrypt.hash(newPassword, 10);

      db.query(
        "UPDATE employees SET password = ? WHERE empid = ?",
        [hashedPassword, empid],
        (err) => {
          if (err)
            return res.status(500).json({ message: "Failed to update password" });

          res.json({ message: "Password changed successfully" });
        }
      );
    }
  );
});


module.exports = router;
