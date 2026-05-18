import { useEffect, useState } from "react";
import api from "../services/api";
import Navbar from "../components/Navbar";

export default function Director() {
  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const [leaves, setLeaves] = useState([]);
  const [directorComments, setDirectorComments] = useState({});
  const [loading, setLoading] = useState(true);
  const [processedIds, setProcessedIds] = useState(new Set());

  const [selectedIds, setSelectedIds] = useState(new Set());
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkAction, setBulkAction] = useState(null);
  const [bulkComment, setBulkComment] = useState("");

  /* ================= FETCH DATA ================= */
  const fetchLeaves = async () => {
    try {
      setLoading(true);
      const res = await api.get("/leave-custom/pending");
      setLeaves(res.data);
      setSelectedIds(new Set());
    } catch (err) {
      console.error("Error fetching Director custom leaves:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.empid) fetchLeaves();
  }, []);

  /* ================= HELPERS ================= */
  const isActionable = (leave) => {
    const logs =
      typeof leave.approval_logs === "string"
        ? JSON.parse(leave.approval_logs || "[]")
        : leave.approval_logs || [];

    const alreadyActed =
      logs.some((log) => String(log.user) === String(user.empid)) ||
      processedIds.has(leave.id);

    return !alreadyActed;
  };

  const actionableLeaves = leaves.filter(isActionable);
  const allActionableSelected =
    actionableLeaves.length > 0 && selectedIds.size === actionableLeaves.length;

  /* ================= SELECTION LOGIC ================= */
  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(id)) newSet.delete(id);
      else newSet.add(id);
      return newSet;
    });
  };

  const selectAll = () => {
    if (selectedIds.size === actionableLeaves.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(actionableLeaves.map((l) => l.id)));
    }
  };

  /* ================= BULK ACTION HANDLERS ================= */
  const openBulkModal = (type) => {
    if (selectedIds.size === 0) {
      alert("Please select at least one request.");
      return;
    }
    setBulkAction(type);
    setShowBulkModal(true);
  };

  const processBulkAction = async () => {
    if (!bulkComment.trim()) {
      return alert("Common remarks are mandatory for bulk action.");
    }

    const confirmMsg =
      bulkAction === "APPROVE"
        ? `Approve ${selectedIds.size} selected requests?`
        : `Reject ${selectedIds.size} selected requests?`;

    if (!window.confirm(confirmMsg)) return;

    try {
      setLoading(true);
      const actionPath = bulkAction === "APPROVE" ? "approve" : "reject";

      for (let id of selectedIds) {
        await api.put(`/leave-custom/${actionPath}/${id}`, {
          comment: bulkComment,
        });
      }

      alert(`Successfully processed ${selectedIds.size} requests.`);

      const newProcessed = new Set(processedIds);
      selectedIds.forEach((id) => newProcessed.add(id));
      setProcessedIds(newProcessed);

      setLeaves((prev) =>
        prev.map((l) =>
          selectedIds.has(l.id) ? { ...l, localStatus: bulkAction } : l,
        ),
      );

      setShowBulkModal(false);
      setBulkComment("");
      setSelectedIds(new Set());
    } catch (err) {
      console.error("Bulk Action Error:", err);
      alert("An error occurred during bulk processing.");
    } finally {
      setLoading(false);
    }
  };

  /* ================= SINGLE ACTION HANDLERS ================= */
  const handleCommentChange = (id, value) => {
    setDirectorComments((prev) => ({ ...prev, [id]: value }));
  };

  const processAction = async (id, type) => {
    const comment = directorComments[id]?.trim();
    if (!comment) return alert("⚠️ Final Remarks are mandatory.");

    const isApprove = type === "APPROVE";
    const confirmMsg = isApprove
      ? "Confirm final approval and balance deduction?"
      : "Confirm rejection of this request?";

    if (!window.confirm(confirmMsg)) return;

    try {
      const actionPath = isApprove ? "approve" : "reject";
      const res = await api.put(`/leave-custom/${actionPath}/${id}`, {
        comment,
      });

      alert(res.data.message);

      setProcessedIds((prev) => new Set(prev).add(id));
      setLeaves((prev) =>
        prev.map((l) => (l.id === id ? { ...l, localStatus: type } : l)),
      );
    } catch (err) {
      alert(err.response?.data?.message || "System error.");
    }
  };

  const formatDate = (d) => {
    if (!d) return "-";
    return new Date(d).toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <>
      <style>{`
        .bulk-control-bar-director {
          display: flex;
          flex-wrap: wrap;
          gap: 12px;
          margin-top: 20px;
          align-items: center;
        }

        .bulk-select-label {
          display: inline-flex;
          align-items: center;
          gap: 10px;
          color: #111827;
          cursor: pointer;
          font-size: 0.95rem;
          font-weight: 600;
          background: #ffffff;
          border: 1px solid #dbe3ef;
          border-radius: 10px;
          padding: 10px 14px;
          min-height: 44px;
          line-height: 1.2;
        }

        .director-checkbox {
          appearance: none;
          -webkit-appearance: none;
          width: 18px;
          height: 18px;
          min-width: 18px;
          min-height: 18px;
          border: 2px solid #64748b;
          border-radius: 5px;
          background: #fff;
          display: inline-grid;
          place-content: center;
          cursor: pointer;
          transition: all 0.2s ease;
          margin: 0;
          position: relative;
          flex-shrink: 0;
        }

        .director-checkbox:hover {
          border-color: #2563eb;
        }

        .director-checkbox:checked {
          background: #2563eb;
          border-color: #2563eb;
        }

        .director-checkbox:checked::after {
          content: "";
          width: 5px;
          height: 9px;
          border: solid #fff;
          border-width: 0 2px 2px 0;
          transform: rotate(45deg);
          margin-top: -1px;
        }

        .director-checkbox:focus-visible {
          outline: 3px solid rgba(37, 99, 235, 0.22);
          outline-offset: 2px;
        }

        .gm-modern-card {
          position: relative;
          overflow: visible;
        }

        .gm-card-select-wrap {
          position: absolute;
          top: 14px;
          right: 14px;
          z-index: 5;
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(255, 255, 255, 0.96);
          border: 1px solid #dbe3ef;
          border-radius: 10px;
          padding: 8px;
          box-shadow: 0 4px 12px rgba(15, 23, 42, 0.08);
        }

        .gm-modern-card.has-select-checkbox .gm-card-top {
          padding-right: 62px;
        }

        .gm-info-row-inline {
          display: flex;
          gap: 15px;
          margin-top: 15px;
        }

        .bulk-action-btn {
          min-height: 42px;
          white-space: nowrap;
        }

        .director-modal-actions {
          display: flex;
          gap: 10px;
          justify-content: flex-end;
          flex-wrap: wrap;
        }

        .director-modal-textarea {
          width: 100%;
          min-height: 120px;
          padding: 12px;
          margin: 20px 0;
          border: 1px solid #cbd5e1;
          border-radius: 10px;
          resize: vertical;
          outline: none;
        }

        .director-modal-textarea:focus {
          border-color: #2563eb;
          box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12);
        }

        @media (max-width: 768px) {
          .bulk-control-bar-director {
            flex-direction: column;
            align-items: stretch;
          }

          .bulk-select-label {
            width: 100%;
            justify-content: flex-start;
          }

          .bulk-action-btn {
            width: 100%;
          }

          .gm-info-row-inline {
            flex-direction: column;
            gap: 12px;
          }

          .gm-modern-card.has-select-checkbox .gm-card-top {
            padding-right: 58px;
          }

          .gm-card-select-wrap {
            top: 12px;
            right: 12px;
            padding: 7px;
          }
        }

        @media (max-width: 480px) {
          .bulk-select-label {
            font-size: 0.88rem;
            padding: 10px 12px;
          }

          .director-checkbox {
            width: 17px;
            height: 17px;
            min-width: 17px;
            min-height: 17px;
          }

          .gm-modern-card.has-select-checkbox .gm-card-top {
            padding-right: 54px;
          }

          .gm-card-select-wrap {
            border-radius: 8px;
          }
        }
      `}</style>

      <div className="gm-dashboard-root">
        <Navbar />

        <div className="gm-main-container">
          <header className="gm-glass-header">
            <div className="gm-title-section">
              <h1>Director Sign-off</h1>
              <p>
                Final Dynamic Workflow Authorization & Organizational
                Finalization
              </p>

              {!loading && leaves.length > 0 && (
                <div className="bulk-control-bar-director">
                  <label className="bulk-select-label">
                    <input
                      type="checkbox"
                      className="director-checkbox"
                      onChange={selectAll}
                      checked={allActionableSelected}
                    />
                    <span>Select All Pending</span>
                  </label>

                  <button
                    className="btn-gm-approve bulk-action-btn"
                    onClick={() => openBulkModal("APPROVE")}
                  >
                    Approve Selected ({selectedIds.size})
                  </button>

                  <button
                    className="btn-gm-reject bulk-action-btn"
                    onClick={() => openBulkModal("REJECT")}
                  >
                    Reject Selected
                  </button>
                </div>
              )}
            </div>

            <div className="gm-status-badge">
              <span className="pulse-dot"></span>
              <strong>{leaves.length}</strong> Total Records
            </div>
          </header>

          {loading ? (
            <div className="gm-loader-wrapper">
              <div className="gm-spinner"></div>
            </div>
          ) : leaves.length === 0 ? (
            <div className="gm-empty-state">
              <div className="empty-illustration">🎯</div>
              <h3>Workflow Completed</h3>
            </div>
          ) : (
            <div className="gm-cards-grid">
              {leaves.map((leave) => {
                const flow =
                  typeof leave.approval_flow === "string"
                    ? JSON.parse(leave.approval_flow || "[]")
                    : leave.approval_flow || [];

                const logs =
                  typeof leave.approval_logs === "string"
                    ? JSON.parse(leave.approval_logs || "[]")
                    : leave.approval_logs || [];

                const hasAlreadyActed = !isActionable(leave);
                const finalStatus =
                  logs.find((log) => String(log.user) === String(user.empid))
                    ?.status || leave.localStatus;

                return (
                  <div
                    key={leave.id}
                    className={`gm-modern-card ${
                      hasAlreadyActed ? "processed-card" : ""
                    } ${!hasAlreadyActed ? "has-select-checkbox" : ""}`}
                  >
                    {!hasAlreadyActed && (
                      <div className="gm-card-select-wrap">
                        <input
                          type="checkbox"
                          className="director-checkbox"
                          checked={selectedIds.has(leave.id)}
                          onChange={() => toggleSelect(leave.id)}
                          aria-label={`Select leave request ${leave.id}`}
                        />
                      </div>
                    )}

                    <div className="gm-card-top">
                      <div className="gm-user-info">
                        <div className="gm-avatar-glow">
                          {leave.empname?.charAt(0)}
                        </div>
                        <div>
                          <h4>{leave.empname}</h4>
                          <span className="gm-dept-tag">
                            ID: #{leave.empid} • {leave.designation}
                          </span>
                        </div>
                      </div>
                      <div className="gm-duration-pill">{leave.days} Days</div>
                    </div>

                    <div className="gm-date-range">
                      <div className="date-block">
                        <label>From</label>
                        <span>
                          {new Date(leave.from_date).toLocaleDateString(
                            "en-GB",
                            {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            },
                          )}
                        </span>
                      </div>

                      <div className="date-separator">→</div>

                      <div className="date-block">
                        <label>To</label>
                        <span>
                          {new Date(leave.to_date).toLocaleDateString("en-GB", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                        </span>
                      </div>
                    </div>

                    <div className="gm-reason-box">
                      <h3>Employee's Reason</h3>
                      <p>{leave.reason}</p>
                    </div>

                    <div className="gm-info-row-inline">
                      <div
                        className="gm-reason-box"
                        style={{ flex: 1, marginTop: 0 }}
                      >
                        <h3>Location📍</h3>
                        <p>{leave.region}</p>
                      </div>

                      <div
                        className="gm-reason-box"
                        style={{ flex: 1, marginTop: 0 }}
                      >
                        <h3>Project 🏢</h3>
                        <p>{leave.project}</p>
                      </div>
                    </div>

                    <div
                      className="history-timeline-container"
                      style={{ marginTop: "20px" }}
                    >
                      <label className="timeline-title">
                        Approval Hierarchy & Progress
                      </label>

                      <div className="history-stepper-vertical">
                        {flow.map((stage, idx) => {
                          const log = logs.find(
                            (l) =>
                              l.role === stage.role &&
                              String(l.user) === String(stage.user),
                          );

                          const isCurrent =
                            leave.current_stage === stage.role &&
                            !hasAlreadyActed;

                          let status = "pending";
                          if (log) {
                            status =
                              log.status.toLowerCase() === "approved" ||
                              log.status === "APPROVE"
                                ? "approved"
                                : "rejected";
                          } else if (isCurrent) {
                            status = "current";
                          }

                          return (
                            <div key={idx} className={`stepper-row ${status}`}>
                              <div className="stepper-left">
                                <div className="stepper-dot">
                                  {status === "approved" && "✓"}
                                  {status === "rejected" && "✕"}
                                  {status === "current" && "⏳"}
                                  {status === "pending" && idx + 1}
                                </div>
                                {idx !== flow.length - 1 && (
                                  <div className="stepper-line"></div>
                                )}
                              </div>

                              <div className="stepper-right">
                                <div className="stepper-head">
                                  <strong>{stage.role}</strong>
                                  <span className="approver-name">
                                    👤 {stage.name}
                                  </span>
                                </div>

                                {log && (
                                  <div className="stepper-comment">
                                    "{log.comment}"
                                    <div className="stepper-time">
                                      {formatDate(log.time)}
                                    </div>
                                  </div>
                                )}

                                {isCurrent && (
                                  <div
                                    className="stepper-time"
                                    style={{ color: "#6366f1" }}
                                  >
                                    Awaiting sign-off...
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="gm-input-section">
                      {hasAlreadyActed ? (
                        <div
                          className={`status-notice-badge ${
                            finalStatus?.includes("APPROVE") ||
                            finalStatus === "Approved"
                              ? "bg-success"
                              : "bg-danger"
                          }`}
                        >
                          {finalStatus?.includes("APPROVE") ||
                          finalStatus === "Approved"
                            ? "✅ APPROVED"
                            : "❌ REJECTED"}
                        </div>
                      ) : (
                        <>
                          <textarea
                            className="gm-textarea"
                            placeholder="Individual remarks..."
                            value={directorComments[leave.id] || ""}
                            onChange={(e) =>
                              handleCommentChange(leave.id, e.target.value)
                            }
                          />

                          <div className="gm-action-btns">
                            <button
                              className="btn-gm-reject"
                              onClick={() => processAction(leave.id, "REJECT")}
                            >
                              Reject
                            </button>
                            <button
                              className="btn-gm-approve"
                              onClick={() => processAction(leave.id, "APPROVE")}
                            >
                              Final Approval
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {showBulkModal && (
            <div
              className="modal-overlay"
              style={{
                position: "fixed",
                top: 0,
                left: 0,
                width: "100%",
                height: "100%",
                backgroundColor: "rgba(0,0,0,0.7)",
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                zIndex: 1000,
                padding: "16px",
              }}
            >
              <div
                className="modal-box"
                style={{
                  background: "white",
                  padding: "30px",
                  borderRadius: "15px",
                  width: "100%",
                  maxWidth: "500px",
                }}
              >
                <h2 style={{ color: "#1e293b" }}>
                  {bulkAction === "APPROVE"
                    ? "Bulk Final Approval"
                    : "Bulk Rejection"}
                </h2>

                <p style={{ color: "#64748b", marginTop: "8px" }}>
                  Processing <strong>{selectedIds.size}</strong> requests.
                </p>

                <textarea
                  className="director-modal-textarea"
                  placeholder="Common remarks..."
                  value={bulkComment}
                  onChange={(e) => setBulkComment(e.target.value)}
                />

                <div className="director-modal-actions">
                  <button
                    onClick={() => setShowBulkModal(false)}
                    style={{ padding: "10px 20px", cursor: "pointer" }}
                  >
                    Cancel
                  </button>

                  <button
                    onClick={processBulkAction}
                    className={
                      bulkAction === "APPROVE"
                        ? "btn-gm-approve"
                        : "btn-gm-reject"
                    }
                    style={{
                      padding: "10px 20px",
                      cursor: "pointer",
                      color: "white",
                    }}
                  >
                    Confirm {bulkAction}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
