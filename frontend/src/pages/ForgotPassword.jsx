import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "../services/api";

export default function ForgotPassword() {
  const [empid, setEmpid] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const sendOTP = async () => {
    if (!empid) return alert("Please enter your Employee ID");
    setLoading(true);
    try {
      await api.post("/auth/forgot-password", { empid });
      alert("OTP sent to your registered email");
      setStep(2);
    } catch (err) {
      alert(err.response?.data?.message || "Failed to send OTP");
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async () => {
    if (!otp || !newPassword) return alert("Please fill all fields");
    setLoading(true);
    try {
      await api.post("/auth/reset-password", { empid, otp, newPassword });
      alert("Password reset successful");
      navigate("/");
    } catch (err) {
      alert(err.response?.data?.message || "Reset failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-wrapper">
      <div className="login-card">
        <div className="login-header">
          <h2>{step === 1 ? "Reset Password" : "Secure Reset"}</h2>
          <p>
            {step === 1
              ? "We'll send a code to your registered email"
              : "Enter the 6-digit code and choose a new password"}
          </p>
        </div>

        <div className="login-form">
          {step === 1 ? (
            <div className="form-group">
              <label>Employee ID</label>
              <input
                type="text"
                placeholder="e.g. EMP101"
                value={empid}
                onChange={(e) => setEmpid(e.target.value)}
              />
              <button
                className="login-btn"
                style={{ marginTop: "1.5rem" }}
                onClick={sendOTP}
                disabled={loading}
              >
                {loading ? "Sending OTP..." : "Get Verification Code"}
              </button>
            </div>
          ) : (
            <>
              <div className="form-group">
                <label>Verification Code</label>
                <input
                  type="text"
                  placeholder="000000"
                  style={{ textAlign: "center", letterSpacing: "8px", fontWeight: "bold" }}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  maxLength="6"
                />
              </div>

              <div className="form-group">
                <label>New Password</label>
                <input
                  type="password"
                  placeholder="••••••••"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </div>

              <button className="login-btn" onClick={resetPassword} disabled={loading}>
                {loading ? "Updating..." : "Update Password"}
              </button>
            </>
          )}

          <div className="login-footer" style={{ border: "none", marginTop: "1rem" }}>
            <Link to="/" style={{ color: "#64748b", textDecoration: "none", fontSize: "0.9rem", fontWeight: "600" }}>
              ← Back to Sign In
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}