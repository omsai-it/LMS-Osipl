import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "../services/api";
import osiplLogo from "../assets/osipl-logo.png";

export default function Login() {
  const [empid, setEmpid] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const login = async () => {
    // Basic validation
    if (!empid || !password) {
      return alert("Please enter both Employee ID and Password");
    }

    setLoading(true);

    try {
      // API call to the unified custom-hierarchy auth endpoint
      const res = await api.post("/auth/login", { empid, password });

      // Save the JWT token
      localStorage.setItem("token", res.data.token);

      /**
       * We store the user object. 
       * With default hierarchy removed, the backend should return 
       * is_custom_hierarchy: true for all valid users.
       */
      const userData = res.data.user;
      localStorage.setItem("user", JSON.stringify(userData));

      // Redirect to the custom dashboard
      navigate("/dashboard");
      
    } catch (err) {
      // Specific error handling for failed authentication
      const errorMsg = err.response?.data?.message || "Authentication failed. Please check your credentials.";
      alert(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  // Allow login on 'Enter' key press
  const handleKeyPress = (e) => {
    if (e.key === "Enter") login();
  };

  return (
    <div className="login-wrapper">
      <div className="login-card">
        <div className="login-header">
          <div className="login-logo">
            <img src={osiplLogo} alt="OSIPL Logo" />
            <h5 className="company-name">Om Sai Intex Pvt Ltd.</h5>
          </div>
          <h2>Welcome Back</h2>
          <p>Sign in to manage your custom leave workflow</p>
        </div>

        <div className="login-form" onKeyDown={handleKeyPress}>
          <div className="form-group">
            <label>Employee ID</label>
            <input
              type="text"
              value={empid}
              onChange={(e) => setEmpid(e.target.value)}
              placeholder="e.g. EMP101"
              autoFocus
            />
          </div>

          <div className="form-group">
            <div className="label-row">
              <label>Password</label>
              <Link to="/forgot-password">Forgot Password?</Link>
            </div>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>

          <button 
            className="login-btn" 
            onClick={login} 
            disabled={loading}
          >
            {loading ? (
              <div className="btn-loader-content">
                <span className="spinner-mini"></span> Authenticating...
              </div>
            ) : (
              "Sign In"
            )}
          </button>
        </div>

        <div className="login-footer">
          <p>© 2026 Leave Management System</p>
          <small>Custom Workflow Powered</small>
        </div>
      </div>
    </div>
  );
}