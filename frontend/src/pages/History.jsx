import { useEffect, useState } from "react";
import api from "../services/api";
import Navbar from "../components/Navbar";

export default function History() {
  const user = JSON.parse(localStorage.getItem("user") || "null");
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchHistory();
  }, []);

  const fetchHistory = async () => {
    try {
      setLoading(true);
      const res = await api.get("/leave-custom/history");
      setLeaves(res.data);
    } catch (err) {
      console.error("❌ Fetch error:", err);
    } finally {
      setLoading(false);
    }
  };

  /* ================= CANCEL LOGIC ================= */
  const handleCancel = async (id) => {
    const confirmWithdraw = window.confirm("Are you sure you want to withdraw this leave request?");
    if (!confirmWithdraw) return;

    try {
      const res = await api.delete(`/leave-custom/cancel/${id}`);
      alert(res.data.message);
      fetchHistory(); // Refresh the list
    } catch (err) {
      alert(err.response?.data?.message || "Withdrawal failed");
    }
  };

  const canCancel = (leave, logs) => {
    return (
      leave.final_status === "Pending" &&
      (!logs || logs.length === 0)
    );
  };

  /* ================= HELPERS ================= */
  const formatDateTime = (dt) => {
    if (!dt || dt === "-") return null;
    return new Date(dt).toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  };

  const getCustomStageStatus = (leave, idx) => {
    if (leave.final_status === "Rejected") {
      if (idx < leave.current_level) return "approved";
      if (idx === leave.current_level) return "rejected";
      return "pending";
    }
    if (leave.final_status === "Approved") return "approved";
    if (leave.final_status === "Cancelled") return "rejected"; // Visual fallback for cancelled
    if (idx < leave.current_level) return "approved";
    if (idx === leave.current_level) return "current";
    return "pending";
  };

  return (
    <div className="gm-dashboard-root">
      <Navbar />
      <div className="gm-main-container">
        
        <header className="gm-glass-header">
          <div className="gm-title-section">
            <h1>Custom Leave History</h1>
            <p>Track your applications, assigned approvers, and detailed workflow remarks.</p>
          </div>
          <div className="gm-status-badge">
            <strong>{leaves.length}</strong> Workflow Records
          </div>
        </header>

        {loading ? (
          <div className="gm-loader-wrapper">
            <div className="gm-spinner"></div>
            <p>Loading records...</p>
          </div>
        ) : (
          <div className="gm-cards-grid">
            {leaves.length === 0 ? (
              <div className="gm-modern-card" style={{ textAlign: 'center', padding: '40px' }}>
                <p style={{ color: '#64748b' }}>No leave records found.</p>
              </div>
            ) : (
              leaves.map((leave) => {
                const flow = leave.flow || [];
                const logs = typeof leave.approval_logs === "string"
                  ? JSON.parse(leave.approval_logs || "[]")
                  : (leave.approval_logs || []);

                return (
                  <div key={leave.id} className={`gm-modern-card history-card-border ${leave.final_status.toLowerCase()}`}>
                    
                    <div className="gm-card-top">
                      <div className="gm-user-info">
                        <div className="gm-avatar-glow">{new Date(leave.from_date).getDate()}</div>
                        <div>
                          <h4>{new Date(leave.from_date).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</h4>
                          <span className={`status-pill ${leave.final_status.toLowerCase()}`}>
                            {leave.final_status}
                          </span>
                        </div>
                      </div>
                      <div className="gm-duration-pill">{leave.days || 0} Days</div>
                    </div>

                    <div className="gm-date-range">
                      <div className="date-block">
                        <label>Start</label>
                        <span>{new Date(leave.from_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}</span>
                      </div>
                      <div className="date-separator">→</div>
                      <div className="date-block">
                        <label>End</label>
                        <span>{new Date(leave.to_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}</span>
                      </div>
                    </div>

                    <div className="gm-reason-box">
                      <label>Request Reason</label>
                      <p>{leave.reason}</p>
                    </div>

                    <div className="history-timeline-container">
                      <label className="timeline-title">Approval Sequence & Remarks</label>
                      <div className="history-stepper-vertical">
                        {flow.map((stage, idx) => {
                          const log = logs.find(
                            l => l.role === stage.role && String(l.user) === String(stage.user)
                          );
                          const status = getCustomStageStatus(leave, idx);
                          const actionTime = formatDateTime(log?.time);

                          return (
                            <div key={idx} className={`stepper-row ${status}`}>
                              <div className="stepper-left">
                                <div className="stepper-dot">
                                  {status === 'approved' && '✓'}
                                  {status === 'rejected' && '✕'}
                                  {status === 'current' && '⏳'}
                                </div>
                                {idx !== flow.length - 1 && <div className="stepper-line"></div>}
                              </div>
                              <div className="stepper-right">
                                <div className="stepper-head">
                                  <strong>{stage.role}</strong>
                                  <span className="approver-name">
                                    👤 {log?.name || stage.name || "Not Assigned"}
                                  </span>
                                </div>
                                {actionTime && <div className="stepper-time">{actionTime}</div>}
                                <div className="stepper-comment">
                                  {log?.comment ? `"${log.comment}"` : <span className="no-comment">No remarks provided</span>}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* ✅ WITHDRAW BUTTON UI */}
                    {canCancel(leave, logs) && (
                      <div style={{ marginTop: "20px", borderTop: "1px solid #eee", paddingTop: "15px" }}>
                        <button
                          className="btn-withdraw-modern"
                          onClick={() => handleCancel(leave.id)}
                          style={{
                            width: '100%',
                            padding: '10px',
                            borderRadius: '8px',
                            border: '1px solid #ff4d4f',
                            background: 'white',
                            color: '#ff4d4f',
                            fontWeight: '600',
                            cursor: 'pointer',
                            transition: 'all 0.3s ease'
                          }}
                          onMouseOver={(e) => {
                            e.target.style.background = '#fff1f0';
                          }}
                          onMouseOut={(e) => {
                            e.target.style.background = 'white';
                          }}
                        >
                          🗑️ Withdraw Request
                        </button>
                      </div>
                    )}

                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
}