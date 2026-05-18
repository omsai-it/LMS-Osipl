import { useEffect, useState } from "react";
import api from "../services/api";
import Navbar from "../components/Navbar";

export default function GM() {
  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const [leaves, setLeaves] = useState([]);
  const [gmComments, setGmComments] = useState({});
  const [loading, setLoading] = useState(true);
  const [processedIds, setProcessedIds] = useState(new Set()); // Tracks actions locally

  /* ================= FETCH DATA ================= */
  const fetchLeaves = async () => {
    try {
      setLoading(true);
      const res = await api.get("/leave-custom/pending");
      setLeaves(res.data);
    } catch (err) {
      console.error("Error fetching GM custom leaves:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.empid) fetchLeaves();
  }, []);

  const handleCommentChange = (id, value) => {
    setGmComments((prev) => ({ ...prev, [id]: value }));
  };

  /* ================= PROCESS ACTION ================= */
  const processAction = async (id, type) => {
    const comment = gmComments[id]?.trim();
    if (!comment) {
      alert(`⚠️ Please provide a GM Remark before ${type.toLowerCase()}ing.`);
      return;
    }

    const isApprove = type === "APPROVE";
    const confirmMsg = isApprove 
      ? "Authorize this request and move to the next stage of the custom workflow?" 
      : "Reject this request and terminate the workflow?";
      
    if (!window.confirm(confirmMsg)) return;

    try {
      const action = isApprove ? "approve" : "reject";
      const endpoint = `/leave-custom/${action}/${id}`;

      const res = await api.put(endpoint, { comment });
      alert(res.data.message);

      // ✅ PERSISTENCE LOGIC: Mark locally so buttons hide immediately
      setProcessedIds((prev) => new Set(prev).add(id));
      setLeaves(prev => prev.map(l => l.id === id ? { ...l, localStatus: type } : l));

    } catch (err) {
      console.error("GM Action Error:", err);
      alert(err.response?.data?.message || `Action failed. Please try again.`);
    }
  };

  const formatDate = (d) => {
    if (!d) return "-";
    return new Date(d).toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit"
    });
  };

  return (
    <div className="gm-dashboard-root">
      <Navbar />
      <div className="gm-main-container">
        <header className="gm-glass-header">
          <div className="gm-title-section">
            <h1>Executive Review</h1>
            <p>Dynamic Workflow Authorization & General Management Review</p>
          </div>
          <div className="gm-status-badge">
            <span className="pulse-dot"></span>
            <strong>{leaves.length}</strong> Requests Pending
          </div>
        </header>

        {loading ? (
          <div className="gm-loader-wrapper"><div className="gm-spinner"></div></div>
        ) : leaves.length === 0 ? (
          <div className="gm-empty-state">
            <div className="empty-illustration">✨</div>
            <h3>Queue Fully Processed</h3>
          </div>
        ) : (
          <div className="gm-cards-grid">
            {leaves.map((leave) => {
              const flow = typeof leave.approval_flow === 'string' ? JSON.parse(leave.approval_flow || "[]") : (leave.approval_flow || []);
              const logs = typeof leave.approval_logs === 'string' ? JSON.parse(leave.approval_logs || "[]") : (leave.approval_logs || []);

              // ✅ REFRESH PERSISTENCE
              const hasAlreadyActed = logs.some(log => String(log.user) === String(user.empid)) || processedIds.has(leave.id);
              const finalStatus = logs.find(log => String(log.user) === String(user.empid))?.status || leave.localStatus;

              return (
                <div key={leave.id} className={`gm-modern-card ${hasAlreadyActed ? 'processed-card' : ''}`}>
                  <div className="gm-card-top">
                    <div className="gm-user-info">
                      <div className="gm-avatar-glow">{leave.empname?.charAt(0)}</div>
                      <div>
                        <h4>{leave.empname}</h4>
                        <span className="gm-dept-tag">ID: #{leave.empid} • {leave.designation || "Staff Member"}</span>
                      </div>
                    </div>
                    <div className="gm-duration-pill">{leave.days} Days</div>
                  </div>

                  <div className="gm-date-range">
                    <div className="date-block">
                      <label>From</label>
                      <span>{new Date(leave.from_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                    </div>
                    <div className="date-separator">→</div>
                    <div className="date-block">
                      <label>To</label>
                      <span>{new Date(leave.to_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                    </div>
                  </div>

                  <div className="gm-reason-box">
                    <h3>Employee's Reason</h3>
                    <p>{leave.reason}</p>
                  </div>

                   {/* ✅ HORIZONTAL ALIGNMENT FOR LOCATION AND PROJECT */}
                  <div className="gm-info-row-inline" style={{ display: 'flex', gap: '15px', marginTop: '15px' }}>
                    <div className="gm-reason-box" style={{ flex: 1, marginTop: 0 }}>
                      <h3>Location📍</h3>
                      <p>{leave.region}</p>
                    </div>

                    <div className="gm-reason-box" style={{ flex: 1, marginTop: 0 }}>
                      <h3>Project 🏢</h3>
                      <p>{leave.project}</p>
                    </div>
                  </div>

                  {/* ✅ VERTICAL HIERARCHY TIMELINE */}
                  <div className="history-timeline-container" style={{ marginTop: '20px' }}>
                    <label className="timeline-title">Approval Hierarchy & Progress</label>
                    <div className="history-stepper-vertical">
                      {flow.map((stage, idx) => {
                        const log = logs.find(l => l.role === stage.role && String(l.user) === String(stage.user));
                        const isCurrent = leave.current_stage === stage.role && !hasAlreadyActed;
                        
                        // ✅ FIX: Logic for red cross vs green tick
                        let status = 'pending';
                        if (log) {
                            status = (log.status.toLowerCase() === 'approved' || log.status === 'APPROVE') ? 'approved' : 'rejected';
                        } else if (isCurrent) {
                            status = 'current';
                        }

                        return (
                          <div key={idx} className={`stepper-row ${status}`}>
                            <div className="stepper-left">
                              <div className="stepper-dot">
                                {status === 'approved' && '✓'}
                                {status === 'rejected' && '✕'}
                                {status === 'current' && '⏳'}
                                {status === 'pending' && (idx + 1)}
                              </div>
                              {idx !== flow.length - 1 && <div className="stepper-line"></div>}
                            </div>
                            <div className="stepper-right">
                              <div className="stepper-head">
                                <strong>{stage.role}</strong>
                                <span className="approver-name">👤 {stage.name || "Assigned"}</span>
                              </div>
                              {log && (
                                <div className="stepper-comment">
                                  "{log.comment}"
                                  <div className="stepper-time">{formatDate(log.time)}</div>
                                </div>
                              )}
                              {isCurrent && <div className="stepper-time" style={{color: '#6366f1'}}>Pending your review...</div>}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="gm-input-section">
                    {hasAlreadyActed ? (
                      <div className={`status-notice-badge ${finalStatus === 'Approved' || finalStatus === 'APPROVE' ? 'bg-success' : 'bg-danger'}`}>
                        {finalStatus === 'Approved' || finalStatus === 'APPROVE' ? '✅ AUTHORIZED & APPROVED' : '❌ REQUEST REJECTED'}
                      </div>
                    ) : (
                      <>
                        <textarea
                          className="gm-textarea"
                          placeholder="Enter General Manager's final remarks or instructions..."
                          value={gmComments[leave.id] || ""}
                          onChange={(e) => handleCommentChange(leave.id, e.target.value)}
                        />
                        <div className="gm-action-btns">
                          <button className="btn-gm-reject" onClick={() => processAction(leave.id, "REJECT")}>Reject</button>
                          <button className="btn-gm-approve" onClick={() => processAction(leave.id, "APPROVE")}>Authorize Request</button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}