const express = require("express");
const db = require("../db");
const { verifyToken } = require("../middleware/authMiddleware");
const { sendMail } = require("../utils/mailer");

const router = express.Router();

/* ==================================================
   HELPERS
================================================== */
function calculateLeaveDays(startDate, endDate) {
  const start = new Date(startDate);
  const end = new Date(endDate);

  let totalDays = 0;
  const dates = [];

  const temp = new Date(start);
  while (temp <= end) {
    dates.push(new Date(temp));
    temp.setDate(temp.getDate() + 1);
  }

  for (let i = 0; i < dates.length; i++) {
    const day = dates[i].getDay();

    if (day === 0) {
      // Sunday counted only when sandwiched between leave days
      if (i > 0 && i < dates.length - 1) {
        totalDays++;
      }
    } else {
      totalDays++;
    }
  }

  return totalDays;
}

function safeParse(data) {
  try {
    if (!data) return [];
    if (typeof data === "string") return JSON.parse(data);
    if (Array.isArray(data)) return data;
    return [];
  } catch {
    return [];
  }
}

const formatLogsHtml = (logs) => {
  if (!logs || logs.length === 0) {
    return "<p style='color:#777;'>No approvals yet</p>";
  }

  return logs.map((l) => `
    <div style="border-left: 3px solid #007bff; padding-left: 10px; margin-bottom: 10px; background: #f9f9f9; padding: 8px;">
      <b>${l.role}:</b> ${l.name} <br/>
      <b>Status:</b> <span style="color: ${l.status === "Approved" ? "green" : "red"}">${l.status}</span> <br/>
      <b>Comment:</b> ${l.comment || "-"} <br/>
      <small style="color:#666;">Time: ${new Date(l.time).toLocaleString()}</small>
    </div>
  `).join("");
};

function rollbackAndRespond(connection, res, message, err) {
  return connection.rollback(() => {
    console.error(message, err);
    res.status(500).json({ message });
  });
}

/* ==================================================
   APPLY LEAVE
================================================== */
router.post("/apply", verifyToken, (req, res) => {
  const { empid, reason, region, project, from_date, to_date } = req.body;

  if (!reason || !from_date || !to_date) {
    return res.status(400).json({ message: "Missing required fields" });
  }

  const days = calculateLeaveDays(from_date, to_date);

  db.query("SELECT empid, empname, approval_flow FROM employees", (errAll, allUsers) => {
    if (errAll) return res.status(500).json({ message: "Database Error" });

    const userMap = Object.fromEntries(allUsers.map((u) => [String(u.empid), u.empname]));
    const currentUser = allUsers.find((u) => u.empid == empid);

    if (!currentUser) return res.status(400).json({ message: "Employee not found" });

    const flow = safeParse(currentUser.approval_flow);
    if (!flow.length) return res.status(400).json({ message: "No hierarchy defined" });

    const firstStage = flow[0];

    db.query(
      `INSERT INTO leaves 
      (empid, reason, region, project, from_date, to_date, days, current_stage, current_level, current_approver, final_status, approval_logs, approval_flow_snapshot) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?,?)`,
      [
        empid,
        reason,
        region,
        project,
        from_date,
        to_date,
        days,
        firstStage.role,
        0,
        firstStage.user,
        JSON.stringify([]),
        JSON.stringify(flow)
      ],
      (err) => {
        if (err) return res.status(500).json({ message: "Insert failed" });

        db.query("SELECT email FROM employees WHERE empid=?", [firstStage.user], async (err3, approverRows) => {
          if (!err3 && approverRows.length > 0) {
            const flowHtml = flow
              .map((f, i) => `<li><b>Level ${i + 1}:</b> ${f.role} (${userMap[f.user] || "Unknown"} - ${f.user})</li>`)
              .join("");

            const html = `
              <div style="font-family: Arial, sans-serif; color: #333;">
                <h2>📩 New Leave Request Pending</h2>
                <h3>👤 Employee: ${currentUser.empname} (#${empid})</h3>
                <p><b>From:</b> ${from_date} | <b>To:</b> ${to_date} | <b>Days:</b> ${days}</p>
                <p><b>Reason:</b> ${reason}</p>
                <p><b>Project:</b> ${project || "-"} | <b>Region:</b> ${region || "-"}</p>
                <hr/>
                <h3>🔁 Approval Hierarchy</h3>
                <ul>${flowHtml}</ul>
              </div>`;

            try {
              await sendMail(approverRows[0].email, "🔔 New Leave Approval Required", html);
            } catch (e) {
              console.error(e);
            }
          }
        });

        res.json({ message: `Sent to ${firstStage.role}`, days });
      }
    );
  });
});

/* ==================================================
   APPROVE LEAVE
================================================== */
router.put("/approve/:id", verifyToken, (req, res) => {
  const leaveId = req.params.id;
  const approverId = req.user.empid;
  const comment = req.body.comment || "";

  db.query("SELECT * FROM leaves WHERE id=?", [leaveId], (err, rows) => {
    if (err || rows.length === 0) {
      return res.status(404).json({ message: "Leave not found" });
    }

    const leave = rows[0];

    if (leave.final_status === "Approved") {
      return res.json({ message: "Already approved" });
    }

    if (leave.current_approver != approverId) {
      return res.status(403).json({ message: "Unauthorized" });
    }

    db.query("SELECT empid, empname FROM employees", (err2, allUsers) => {
      if (err2) return res.status(500).json({ message: "User fetch error" });

      const userMap = Object.fromEntries(allUsers.map((u) => [String(u.empid), u.empname]));
      const approverName = userMap[String(approverId)] || "Unknown";

      const logs = safeParse(leave.approval_logs);
      logs.push({
        role: leave.current_stage,
        user: approverId,
        name: approverName,
        status: "Approved",
        comment,
        time: new Date()
      });

      const logsHtml = formatLogsHtml(logs);

      db.query("SELECT empname, approval_flow FROM employees WHERE empid=?", [leave.empid], (errFlow, empRow) => {
        if (errFlow || empRow.length === 0) {
          return res.status(500).json({ message: "Flow fetch error" });
        }

        const applicant = empRow[0];
        const flow = safeParse(applicant.approval_flow);
        const nextLevel = leave.current_level + 1;

        // --- CASE A: FINAL APPROVAL ---
        if (nextLevel >= flow.length) {
          db.beginTransaction((txErr) => {
            if (txErr) {
              console.error("Transaction start failed", txErr);
              return res.status(500).json({ message: "Transaction start failed" });
            }

            db.query("SELECT * FROM leaves WHERE id=? FOR UPDATE", [leaveId], (lockErr, lockedRows) => {
              if (lockErr || lockedRows.length === 0) {
                return rollbackAndRespond(db, res, "Leave lock failed", lockErr);
              }

              const lockedLeave = lockedRows[0];

              if (lockedLeave.final_status === "Approved") {
                return db.rollback(() => {
                  res.json({ message: "Already approved" });
                });
              }

              if (lockedLeave.current_approver != approverId) {
                return db.rollback(() => {
                  res.status(403).json({ message: "Unauthorized" });
                });
              }

              db.query(
                "SELECT balance_leave, lop FROM employees WHERE empid=? FOR UPDATE",
                [lockedLeave.empid],
                (balErr, balRows) => {
                  if (balErr || balRows.length === 0) {
                    return rollbackAndRespond(db, res, "Balance fetch failed", balErr);
                  }

                  let balance = Number(balRows[0].balance_leave || 0);
                  let lop = Number(balRows[0].lop || 0);
                  let remainingDays = Number(lockedLeave.days || 0);

                  if (balance >= remainingDays) {
                    balance -= remainingDays;
                  } else {
                    remainingDays -= balance;
                    balance = 0;
                    lop += remainingDays;
                  }

                  db.query(
                    "UPDATE employees SET balance_leave=?, lop=? WHERE empid=?",
                    [balance, lop, lockedLeave.empid],
                    (updBalErr) => {
                      if (updBalErr) {
                        return rollbackAndRespond(db, res, "Balance update failed", updBalErr);
                      }

                      db.query(
                        "UPDATE leaves SET final_status='Approved', current_stage='Completed', current_approver=NULL, approval_logs=? WHERE id=?",
                        [JSON.stringify(logs), leaveId],
                        (updLeaveErr) => {
                          if (updLeaveErr) {
                            return rollbackAndRespond(db, res, "Final approval update failed", updLeaveErr);
                          }

                          db.commit((commitErr) => {
                            if (commitErr) {
                              return rollbackAndRespond(db, res, "Commit failed", commitErr);
                            }

                            db.query("SELECT email FROM employees WHERE empid=?", [lockedLeave.empid], async (e, user) => {
                              if (user?.[0]?.email) {
                                const html = `<h2>✅ Leave Approved</h2><p>Your request has been fully approved.</p>${logsHtml}`;
                                try {
                                  await sendMail(user[0].email, "Leave Approved ✅", html);
                                } catch (mailErr) {
                                  console.error("Approval email failed", mailErr);
                                }
                              }
                            });

                            res.json({ message: "Leave fully approved" });
                          });
                        }
                      );
                    }
                  );
                }
              );
            });
          });
        }

        // --- CASE B: NEXT STAGE ---
        else {
          const nextStage = flow[nextLevel];

          db.query(
            "UPDATE leaves SET current_level=?, current_stage=?, current_approver=?, approval_logs=? WHERE id=?",
            [nextLevel, nextStage.role, nextStage.user, JSON.stringify(logs), leaveId],
            async (updErr) => {
              if (updErr) return res.status(500).json({ message: "Stage update failed" });

              db.query("SELECT email, empname FROM employees WHERE empid=?", [nextStage.user], async (errNext, nextRows) => {
                if (!errNext && nextRows.length > 0) {
                  const nextApprover = nextRows[0];
                  const flowHtml = flow
                    .map((f, i) => `<li><b>Level ${i + 1}:</b> ${f.role} (${userMap[f.user] || "Unknown"} - ${f.user})</li>`)
                    .join("");

                  const html = `
                    <div style="font-family: Arial; color:#333;">
                      <h2 style="color: #007bff;">📩 Leave Pending Your Approval</h2>
                      <h3>👤 Employee: ${applicant.empname} (#${leave.empid})</h3>
                      <p><b>From:</b> ${leave.from_date} | <b>To:</b> ${leave.to_date} | <b>Days:</b> ${leave.days}</p>
                      <p><b>Reason:</b> ${leave.reason}</p>
                      <p><b>Project:</b> ${leave.project || "-"} | <b>Region:</b> ${leave.region || "-"}</p>
                      <hr/>
                      <h3>🔁 Approval Hierarchy</h3>
                      <ul>${flowHtml}</ul>
                      <h3>📜 Previous Approvals</h3>
                      ${logsHtml}
                    </div>`;

                  try {
                    await sendMail(nextApprover.email, "🔔 Leave Approval Required", html);
                  } catch (mailErr) {
                    console.error("Next approver mail failed", mailErr);
                  }
                }
              });

              res.json({ message: `Moved to ${nextStage.role}` });
            }
          );
        }
      });
    });
  });
});

/* ==================================================
   REJECT LEAVE
================================================== */
router.put("/reject/:id", verifyToken, (req, res) => {
  const leaveId = req.params.id;
  const approverId = req.user.empid;
  const comment = req.body.comment || "";

  db.query("SELECT * FROM leaves WHERE id=?", [leaveId], (err, rows) => {
    if (err || rows.length === 0) return res.status(404).json({ message: "Leave not found" });

    const leave = rows[0];
    if (leave.current_approver != approverId) return res.status(403).json({ message: "Unauthorized" });

    db.query("SELECT empid, empname, email FROM employees", (err2, allUsers) => {
      if (err2) return res.status(500).json({ message: "User fetch error" });

      const userMap = Object.fromEntries(allUsers.map((u) => [String(u.empid), u.empname]));
      const approverName = userMap[String(approverId)] || "Unknown";

      const logs = safeParse(leave.approval_logs);
      logs.push({
        role: leave.current_stage,
        user: approverId,
        name: approverName,
        status: "Rejected",
        comment,
        time: new Date()
      });

      const logsHtml = formatLogsHtml(logs);

      db.query(
        "UPDATE leaves SET approval_logs=?, final_status='Rejected', current_stage='Rejected', current_approver=NULL WHERE id=?",
        [JSON.stringify(logs), leaveId],
        async (updErr) => {
          if (updErr) return res.status(500).json({ message: "Reject update failed" });

          const applicant = allUsers.find((u) => u.empid == leave.empid);
          if (applicant?.email) {
            const html = `<h2>❌ Leave Rejected</h2><p>Your request was rejected.</p>${logsHtml}`;
            try {
              await sendMail(applicant.email, "Leave Rejected ❌", html);
            } catch (mailErr) {
              console.error("Reject mail failed", mailErr);
            }
          }

          res.json({ message: "Leave Rejected" });
        }
      );
    });
  });
});

/* ==================================================
   HISTORY & PENDING
================================================== */
router.get("/pending", verifyToken, (req, res) => {
  const approverId = req.user.empid;

  db.query(
    `
    SELECT l.*, e.empname, e.designation
    FROM leaves l
    JOIN employees e ON l.empid = e.empid
    WHERE l.current_approver = ? OR JSON_CONTAINS(l.approval_logs, JSON_OBJECT('user', ?))
    ORDER BY l.id DESC
    `,
    [approverId, approverId],
    (err, rows) => {
      if (err) return res.status(500).json({ message: "DB error" });

      db.query("SELECT empid, empname FROM employees", (err2, users) => {
        if (err2) return res.status(500).json({ message: "DB error" });

        const userMap = Object.fromEntries(users.map((u) => [String(u.empid), u.empname]));
        const formatted = rows.map((r) => ({
          ...r,
          approval_flow: safeParse(r.approval_flow_snapshot).map((f) => ({
            ...f,
            name: userMap[String(f.user)] || "Unknown"
          })),
          approval_logs: safeParse(r.approval_logs)
        }));

        res.json(formatted);
      });
    }
  );
});

router.get("/history", verifyToken, (req, res) => {
  const empid = req.user.empid;

  db.query(
    `SELECT l.*, e.approval_flow FROM leaves l JOIN employees e ON l.empid = e.empid WHERE l.empid=? ORDER BY l.id DESC`,
    [empid],
    (err, rows) => {
      if (err) return res.status(500).json({ message: "DB error" });

      db.query("SELECT empid, empname FROM employees", (err2, users) => {
        if (err2) return res.status(500).json({ message: "DB error" });

        const map = Object.fromEntries(users.map((u) => [String(u.empid), u.empname]));
        const updated = rows.map((r) => ({
          ...r,
          flow: safeParse(r.approval_flow_snapshot).map((f) => ({
            ...f,
            name: map[String(f.user)] || "Unknown"
          })),
          approval_logs: safeParse(r.approval_logs)
        }));

        res.json(updated);
      });
    }
  );
});

router.delete("/cancel/:id", verifyToken, (req, res) => {
  const leaveId = req.params.id;
  const empid = req.user.empid;

  db.query("SELECT * FROM leaves WHERE id=?", [leaveId], (err, rows) => {
    if (err || rows.length === 0) return res.status(404).json({ message: "Leave not found" });

    const leave = rows[0];

    if (leave.empid != empid) return res.status(403).json({ message: "Unauthorized" });

    if (leave.final_status !== "Pending" || safeParse(leave.approval_logs).length > 0) {
      return res.status(400).json({ message: "Cannot cancel. Process already started." });
    }

    db.query(
      "UPDATE leaves SET final_status='Cancelled', current_stage='Cancelled', current_approver=NULL WHERE id=?",
      [leaveId],
      (updErr) => {
        if (updErr) return res.status(500).json({ message: "Cancel failed" });
        res.json({ message: "Leave cancelled ✅" });
      }
    );
  });
});

module.exports = router;