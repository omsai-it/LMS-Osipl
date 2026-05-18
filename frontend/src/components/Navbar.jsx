import { useNavigate, Link, useLocation } from "react-router-dom";
import { useState, useRef, useEffect } from "react";
import api from "../services/api";
import osiplLogo from "../assets/osipl-logo.png";

export default function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = JSON.parse(localStorage.getItem("user") || "null");

  const [open, setOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);

  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const dropdownRef = useRef();

  const logout = () => {
    localStorage.removeItem("user");
    localStorage.removeItem("token");
    navigate("/");
  };

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [location]);

  if (!user) return null;

  const handleChangePassword = async () => {
    if (!oldPassword || !newPassword || !confirmPassword) {
      return alert("Please fill all fields");
    }
    if (newPassword !== confirmPassword) {
      return alert("New passwords do not match");
    }

    try {
      await api.post("/auth/change-password", { oldPassword, newPassword });
      alert("Password changed successfully");
      setShowPasswordModal(false);
      setOldPassword(""); setNewPassword(""); setConfirmPassword("");
    } catch (err) {
      alert(err.response?.data?.message || "Password change failed");
    }
  };

  return (
    <>
      <nav className="navbar">
        <div className="nav-container">
          <div className="nav-logo" onClick={() => navigate("/dashboard")}>
            <img src={osiplLogo} alt="Logo" />
            <h5 className="company-name">Om Sai Intex Pvt Ltd.</h5>
          </div>

          <div className={`hamburger ${menuOpen ? "active" : ""}`} onClick={() => setMenuOpen(!menuOpen)}>
            <span className="bar"></span>
            <span className="bar"></span>
            <span className="bar"></span>
          </div>

          <div className={`nav-links ${menuOpen ? "show" : ""}`}>
            <Link className={`nav-link ${location.pathname === "/dashboard" ? "active" : ""}`} to="/dashboard">Dashboard</Link>
            <Link className={`nav-link ${location.pathname === "/leave" ? "active" : ""}`} to="/leave">Apply</Link>
            <Link className={`nav-link ${location.pathname === "/history" ? "active" : ""}`} to="/history">History</Link>

            {/* Workflow Approval Routes */}
            {user.role === "Manager" && <Link className="nav-link" to="/manager">Approvals</Link>}
            {user.role === "HOD" && <Link className="nav-link" to="/hod">Approvals</Link>}
            {user.role === "HR" && <Link className="nav-link" to="/hr">Approvals</Link>}
            {user.role === "GM" && <Link className="nav-link" to="/gm">Approvals</Link>}
            {user.role === "Director" && <Link className="nav-link" to="/director">Approvals</Link>}

            {/* Admin Panel - Only for Admin and SuperAdmin */}
            {(user.role === "Admin" || user.role === "SuperAdmin") && (
              <Link className="nav-link admin-pill" to="/admin">Admin Panel</Link>
            )}

            {/* Help Button - Only visible inside hamburger menu on Mobile */}
            <button 
              className="help-btn mobile-only-help" 
              onClick={() => navigate("/help")}
            >
              <span>❓</span> Help Center
            </button>
          </div>
          
          <div className="nav-right" ref={dropdownRef}>
            {/* Help Button - Visible on Desktop only */}
            <button 
              className="help-btn desktop-only-help"
              onClick={() => navigate("/help")}
              title="Help Center"
            >
              <span>❓</span>
              <span>Help</span>
            </button>

            {/* Profile Section */}
            <div className="nav-user" onClick={() => setOpen(!open)}>
              <div className="nav-avatar">
                {user.empname?.charAt(0).toUpperCase()}
              </div>
              <span className="nav-username">
                {user.empname?.split(" ")[0]}
              </span>
              <span style={{ fontSize: '10px', marginLeft: '4px' }}>▼</span>
            </div>

            {/* Dropdown Menu */}
            {open && (
              <div className="nav-dropdown">
                <div className="dropdown-header">
                  <p className="user-name">{user.empname}</p>
                  <p className="user-role">{user.role}</p>
                </div>
                <div className="dropdown-divider"></div>
                <button className="dropdown-item" onClick={() => setShowPasswordModal(true)}>
                  Change Password
                </button>
                <button className="dropdown-item logout-btn" onClick={logout}>
                  Sign Out
                </button>
              </div>
            )}
          </div>
        </div>
      </nav>

      {/* Change Password Modal */}
      {showPasswordModal && (
        <div className="modal-overlay" onClick={() => setShowPasswordModal(false)}>
          <div className="modal-box modern-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="header-icon">🔐</div>
              <h3>Update Password</h3>
              <p>Maintain your account security</p>
              <button className="close-x" onClick={() => setShowPasswordModal(false)}>✕</button>
            </div>

            <div className="modal-body">
              <div className="modal-field">
                <label>Current Password</label>
                <input type="password" placeholder="••••••••" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} />
              </div>
              <div className="modal-field">
                <label>New Password</label>
                <input type="password" placeholder="••••••••" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
              </div>
              <div className="modal-field">
                <label>Confirm New Password</label>
                <input type="password" placeholder="••••••••" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
              </div>
            </div>

            <div className="modal-footer">
              <button className="btn-cancel" onClick={() => setShowPasswordModal(false)}>Cancel</button>
              <button className="btn-update" onClick={handleChangePassword}>Update Password</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}