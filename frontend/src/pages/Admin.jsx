import { useState, useEffect } from "react";
import api from "../services/api";
import * as XLSX from "xlsx";
import Navbar from "../components/Navbar";

export default function Admin() {
  const [employees, setEmployees] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [editing, setEditing] = useState(false);
  const [viewing, setViewing] = useState(false);
  const [details, setDetails] = useState(null);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [showResetModal, setShowResetModal] = useState(false);
  const [newPass, setNewPass] = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  // ✅ Bulk Selection States
  const [selectedEmployees, setSelectedEmployees] = useState(new Set());
  const [uploadFile, setUploadFile] = useState(null);
  const [validationErrors, setValidationErrors] = useState([]);
  const [validRows, setValidRows] = useState([]);
  const [showValidationPopup, setShowValidationPopup] = useState(false);
  const [mailEnabled, setMailEnabled] = useState(true);
  const currentUser = JSON.parse(localStorage.getItem("user") || "null");

  const initialFormState = {
    empid: "",
    empname: "",
    email: "",
    phone: "",
    designation: "",
    department: "",
    role: "Employee",
    cl: 0,
    sl: 0,
    lop: 0,
    balance_leave: 0,
    password: "",
  };

  const [form, setForm] = useState(initialFormState);

  useEffect(() => {
    fetchEmployees();
    fetchMailStatus();
  }, []);

  const fetchEmployees = async () => {
    try {
      const res = await api.get("/admin/employees");
      setEmployees(res.data);
    } catch (err) {
      console.error("Error fetching employees");
    }
  };
  const fetchMailStatus = async () => {
    try {
      const res = await api.get("/admin/mail-status");

      console.log("MAIL STATUS:", res.data.enabled);
      console.log("TYPE:", typeof res.data.enabled);

      setMailEnabled(res.data.enabled);
    } catch (err) {
      console.error("Failed to fetch mail status");
    }
  };
  /* ================= DOWNLOAD ALL EMPLOYEES REPORT ================= */
  const handleDownloadAll = async () => {
    try {
      const res = await api.get("/admin/download-all", {
        responseType: "blob",
        params: { startDate, endDate }, // Axios sends these as query strings (?startDate=...&endDate=...)
      });

      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute(
        "download",
        `Full_Report_${startDate || "all"}_to_${endDate || "all"}.xlsx`,
      );
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert("Download failed. Please check the date range.");
    }
  };

  const filteredEmployees = employees.filter(
    (emp) =>
      emp.empname.toLowerCase().includes(searchTerm.toLowerCase()) ||
      emp.empid.toString().includes(searchTerm),
  );

  const viewDetails = async (empid) => {
    try {
      const res = await api.get(`/admin/details/${empid}`);
      setDetails(res.data);
      setViewing(true);
    } catch (err) {
      alert("Failed to load details");
    }
  };

  const handleChange = (e) =>
    setForm({ ...form, [e.target.name]: e.target.value });

  const canModify = (targetUser) => {
    if (!currentUser || currentUser.empid === targetUser.empid) {
      return false;
    }

    const roleRank = {
      SuperAdmin: 6,
      Admin: 5,
      HR: 4,
      GM: 3,
      Director: 3,
      HOD: 2,
      Manager: 2,
      Employee: 1,
    };

    const currentRank = roleRank[currentUser.role] || 0;
    const targetRank = roleRank[targetUser.role] || 0;

    // ✅ SuperAdmin can modify everyone except self
    if (currentUser.role === "SuperAdmin") {
      return true;
    }

    // ✅ Admin can modify everyone except SuperAdmin/Admin
    if (currentUser.role === "Admin") {
      return !["SuperAdmin", "Admin"].includes(targetUser.role);
    }

    // ✅ Other roles can modify only lower ranks
    return currentRank > targetRank;
  };

  const addEmployee = async () => {
    try {
      await api.post("/admin/add-employee", form);
      alert("Employee added successfully. Please set their approval flow.");
      setForm(initialFormState);
      fetchEmployees();
    } catch (err) {
      alert(err.response?.data?.message || "Error adding employee");
    }
  };

  const openEdit = (emp) => {
    if (!canModify(emp)) return;
    setForm({ ...emp, password: "" });
    setEditing(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const updateEmployee = async () => {
    try {
      await api.put(`/admin/edit/${form.empid}`, form);
      alert("Employee updated successfully");
      setEditing(false);
      setForm(initialFormState);
      fetchEmployees();
    } catch (err) {
      alert(err.response?.data?.message || "Error updating employee");
    }
  };

  const deleteEmployee = async (empid) => {
    const target = employees.find((e) => e.empid === empid);
    if (!canModify(target)) return;
    if (!window.confirm("Mark this employee as inactive?")) return;
    try {
      await api.delete(`/admin/delete/${empid}`);
      fetchEmployees();
    } catch (err) {
      alert(err.response?.data?.message || "Error deleting");
    }
  };

  const handleDownloadProfile = async () => {
    try {
      const res = await api.get(`/admin/download/${details.employee.empid}`, {
        responseType: "blob",
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement("a");
      a.href = url;
      a.download = `profile_${details.employee.empid}.xlsx`;
      a.click();
    } catch (err) {
      alert("Download failed");
    }
  };
  const toggleMailService = async () => {
    try {
      const newStatus = !mailEnabled;

      const confirmAction = window.confirm(
        `Are you sure you want to ${
          newStatus ? "enable" : "disable"
        } all application mails?`,
      );

      if (!confirmAction) return;

      const res = await api.put("/admin/toggle-mail", {
        enabled: newStatus,
      });

      // ✅ Update exact new state
      setMailEnabled(newStatus);

      alert(res.data.message);

      // ✅ Optional refresh from DB
      fetchMailStatus();
    } catch (err) {
      alert(err.response?.data?.message || "Failed to update mail setting");
    }
  };
  const handleDownloadLeaves = async () => {
    try {
      const res = await api.get(
        `/admin/download-leaves/${details.employee.empid}`,
        { responseType: "blob" },
      );
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement("a");
      a.href = url;
      a.download = `leaves_${details.employee.empid}.xlsx`;
      a.click();
    } catch (err) {
      alert("Download failed");
    }
  };
  const downloadSampleExcel = () => {
    const sampleData = [
      {
        empid: "EMP001",
        empname: "John Doe",
        designation: "Software Engineer",
        status: "Active",
        cl: 5,
        sl: 4,
        lop: 0,
        balance_leave: 9,
        email: "john@example.com",
        phone: "9876543210",
        role: "Employee",
        department: "IT",
      },
    ];

    const worksheet = XLSX.utils.json_to_sheet(sampleData);
    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(workbook, worksheet, "Employees");

    XLSX.writeFile(workbook, "Employee_Bulk_Upload_Template.xlsx");
  };

  const handleResetPassword = async () => {
    if (selectedEmployees.size === 0) {
      return alert("Please select employees");
    }

    if (!newPass || !confirmPass) {
      return alert("Please fill all fields");
    }

    if (newPass !== confirmPass) {
      return alert("Passwords do not match");
    }

    const confirmReset = window.confirm(
      `Reset password for ${selectedEmployees.size} employees?`,
    );

    if (!confirmReset) return;

    try {
      const res = await api.put("/admin/reset-password-selected", {
        empids: [...selectedEmployees],
        newPassword: newPass,
      });

      alert(res.data.message);

      setShowResetModal(false);
      setNewPass("");
      setConfirmPass("");
      setSelectedEmployees(new Set());
    } catch (err) {
      alert(err.response?.data?.message || "Reset failed");
    }
  };

  /* ================= EMPLOYEE SELECTION ================= */

  const toggleEmployeeSelection = (empid) => {
    setSelectedEmployees((prev) => {
      const updated = new Set(prev);

      if (updated.has(empid)) {
        updated.delete(empid);
      } else {
        updated.add(empid);
      }

      return updated;
    });
  };

  const handleSelectAllEmployees = () => {
    if (selectedEmployees.size === filteredEmployees.length) {
      setSelectedEmployees(new Set());
    } else {
      setSelectedEmployees(new Set(filteredEmployees.map((emp) => emp.empid)));
    }
  };

  /* ================= BULK DELETE ================= */

  const handleBulkDelete = async () => {
    if (selectedEmployees.size === 0) {
      return alert("Please select employees");
    }

    const confirmDelete = window.confirm(
      `Are you sure you want to delete ${selectedEmployees.size} employees?\n\nThis action cannot be undone.`,
    );

    // ✅ Cancel option handling
    if (!confirmDelete) {
      return alert("Bulk delete cancelled");
    }

    try {
      await api.delete("/admin/bulk-delete", {
        data: {
          empids: [...selectedEmployees],
        },
      });

      alert("Employees deleted successfully");

      setSelectedEmployees(new Set());
      fetchEmployees();
    } catch (err) {
      alert(err.response?.data?.message || "Bulk delete failed");
    }
  };

  const handleBulkUpload = async () => {
    try {
      // ✅ Merge corrected error rows + already valid rows
      const correctedErrorRows = validationErrors.map((err) => err.data);

      const finalRows = [...validRows, ...correctedErrorRows];

      // ✅ Frontend duplicate recheck
      const emailSet = new Set();
      const empidSet = new Set();

      for (const row of finalRows) {
        const empid = row.empid ? String(row.empid).trim() : "";

        const email = row.email ? String(row.email).trim() : "";

        if (empid) {
          if (empidSet.has(empid)) {
            return alert(`Duplicate Employee ID found: ${empid}`);
          }

          empidSet.add(empid);
        }

        if (email && email !== "NA" && email !== "N/A") {
          if (emailSet.has(email)) {
            return alert(`Duplicate Email found: ${email}`);
          }

          emailSet.add(email);
        }
      }

      // ✅ Send corrected rows directly
      const res = await api.post("/admin/bulk-upload-corrected", {
        employees: finalRows,
      });

      // ✅ CLOSE POPUP FIRST
      setShowValidationPopup(false);

      // ✅ Cleanup
      setValidationErrors([]);
      setValidRows([]);
      setUploadFile(null);

      // ✅ Refresh employee table
      fetchEmployees();

      // ✅ THEN SHOW ALERT
      alert(res.data.message);
    } catch (err) {
      alert(err.response?.data?.message || "Bulk upload failed");
    }
  };
  const handleValidateExcel = async () => {
    if (!uploadFile) {
      return alert("Select excel file");
    }

    const formData = new FormData();
    formData.append("file", uploadFile);

    try {
      const res = await api.post("/admin/validate-bulk-upload", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });

      setValidationErrors(res.data.errors);
      setValidRows(res.data.validRows);

      setShowValidationPopup(true);
    } catch (err) {
      alert("Validation failed");
    }
  };
  /* ================= BULK INACTIVE ================= */

  const handleBulkInactive = async () => {
    if (selectedEmployees.size === 0) {
      return alert("Please select employees");
    }

    const confirmInactive = window.confirm(
      `Mark ${selectedEmployees.size} employees as inactive?`,
    );

    // ✅ Cancel option handling
    if (!confirmInactive) {
      return alert("Bulk inactive operation cancelled");
    }

    try {
      await api.put("/admin/bulk-inactive", {
        empids: [...selectedEmployees],
      });

      alert("Employees marked inactive");

      setSelectedEmployees(new Set());
      fetchEmployees();
    } catch (err) {
      alert(err.response?.data?.message || "Bulk inactive failed");
    }
  };

  const reactivateEmployee = async (empid) => {
    const target = employees.find((e) => e.empid === empid);

    if (!canModify(target)) return;

    const confirmReactivate = window.confirm("Reactivate this employee?");

    if (!confirmReactivate) return;

    try {
      const res = await api.put(`/admin/reactivate/${empid}`);

      alert(res.data.message);

      fetchEmployees();
    } catch (err) {
      alert(err.response?.data?.message || "Reactivation failed");
    }
  };

  const handleBulkHierarchy = () => {
    if (selectedEmployees.size === 0) {
      return alert("Please select employees");
    }

    const ids = [...selectedEmployees].join(",");

    // Redirect with multiple empids
    window.location.href = `/set-hierarchy?empids=${ids}`;
  };
  return (
    <div
      className="admin-page-wrapper"
      style={{
        width: "100%",
        maxWidth: "1600px",
        margin: "0 auto",
        padding: "0 20px",
      }}
    >
      <Navbar />
      <div className="admin-main-container">
        <header className="admin-header-responsive">
          <div className="header-branding">
            <h1>Employee Management</h1>
            <span className="badge">{filteredEmployees.length} Total</span>
          </div>

          <div className="admin-controls-grid">
            {/* Group 1: Date Filters */}
            <div className="control-card filter-section">
              <label className="section-label">Date Filter</label>
              <div className="input-group">
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
                <span className="to-text">to</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
              <button className="btn-download" onClick={handleDownloadAll}>
                ⬇️ Report
              </button>
            </div>

            {/* Group 4: Bulk Upload */}
            <div className="control-card upload-section">
              <label className="section-label">Bulk Upload</label>

              <input
                type="file"
                accept=".xlsx,.xls"
                onChange={(e) => setUploadFile(e.target.files[0])}
              />

              <div
                style={{
                  display: "flex",
                  gap: "10px",
                  marginTop: "10px",
                  flexWrap: "wrap",
                }}
              >
                <button className="btn-download" onClick={downloadSampleExcel}>
                  📄 Sample Format
                </button>

                <button
                  className="btn-bulk btn-gear"
                  onClick={handleValidateExcel}
                >
                  ⬆ Upload Excel
                </button>
              </div>
            </div>

            {/* Group 2: Bulk Actions */}
            <div
              className={`control-card bulk-section ${selectedEmployees.size > 0 ? "active" : ""}`}
            >
              <label className="section-label">
                Bulk Actions ({selectedEmployees.size})
              </label>
              <div className="button-group">
                <button
                  className="btn-bulk btn-pass"
                  onClick={() => setShowResetModal(true)}
                >
                  🔐 Reset
                </button>
                <button
                  className="btn-bulk btn-off"
                  onClick={handleBulkInactive}
                >
                  🚫 Inactive
                </button>
                <button
                  className="btn-bulk btn-gear"
                  onClick={handleBulkHierarchy}
                >
                  ⚙️ Hierarchy
                </button>
                {currentUser?.role === "SuperAdmin" && (
                  <button
                    className="btn-bulk btn-trash"
                    onClick={handleBulkDelete}
                  >
                    🗑 Delete
                  </button>
                )}
              </div>
            </div>

            {/* Group 3: Search */}
            <div className="search-section">
              {currentUser?.role === "SuperAdmin" && (
                <div className="mail-service-container">
                  <span className="section-label">Mail Service</span>

                  {/* Modern Toggle Switch Wrapper */}
                  <button
                    onClick={() => {
                      console.log("BUTTON CLICKED");
                      toggleMailService();
                    }}
                    className={`toggle-switch ${mailEnabled ? "enabled" : "disabled"}`}
                    aria-label="Toggle Mail Service"
                  >
                    <div className="toggle-dot" />
                  </button>

                  <span className="toggle-status-text">
                    {mailEnabled ? "Enabled" : "Disabled"}
                  </span>
                </div>
              )}
              <div className="search-input-wrapper">
                <span className="search-icon">🔍</span>
                <input
                  type="text"
                  placeholder="Search name or ID..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            </div>
          </div>
        </header>

        <div className="admin-content-grid">
          {/* --- FORM SIDE --- */}
          <aside className="form-container">
            <div className="sticky-form">
              <h3>{editing ? "Edit Profile" : "Register New Staff"}</h3>
              <div className="modern-form">
                <div className="input-row">
                  <div className="field">
                    <label>Employee ID</label>
                    <input
                      name="empid"
                      onChange={handleChange}
                      value={form.empid}
                      disabled={editing}
                      placeholder="ID"
                    />
                  </div>
                  <div className="field">
                    <label>Full Name</label>
                    <input
                      name="empname"
                      onChange={handleChange}
                      value={form.empname}
                      placeholder="Name"
                    />
                  </div>
                </div>
                <div className="field">
                  <label>Designation</label>
                  <input
                    name="designation"
                    onChange={handleChange}
                    value={form.designation}
                    placeholder="Job Title"
                  />
                </div>
                <div className="field">
                  <label>Department</label>
                  <input
                    name="department"
                    onChange={handleChange}
                    value={form.department}
                    placeholder="Department"
                  />
                </div>
                <div className="field">
                  <label>Email</label>
                  <input
                    name="email"
                    type="email"
                    onChange={handleChange}
                    value={form.email}
                    placeholder="Email"
                  />
                </div>
                <div className="input-row">
                  <div className="field">
                    <label>Role</label>
                    <select
                      name="role"
                      onChange={handleChange}
                      value={form.role}
                    >
                      <option value="Employee">Employee</option>
                      <option value="HOD">HOD</option>
                      <option value="Manager">Manager</option>
                      <option value="HR">HR</option>
                      <option value="GM">GM</option>
                      <option value="Director">Director</option>
                      <option value="Admin">Admin</option>
                      <option value="SuperAdmin">SuperAdmin</option>
                    </select>
                  </div>
                  <div className="field">
                    <label>Phone</label>
                    <input
                      name="phone"
                      onChange={handleChange}
                      value={form.phone}
                      placeholder="Contact"
                    />
                  </div>
                </div>
                <div className="leave-stats-inputs">
                  <div className="mini-field">
                    <label>CL</label>
                    <input
                      name="cl"
                      type="number"
                      onChange={handleChange}
                      value={form.cl}
                    />
                  </div>
                  <div className="mini-field">
                    <label>SL</label>
                    <input
                      name="sl"
                      type="number"
                      onChange={handleChange}
                      value={form.sl}
                    />
                  </div>
                  <div className="mini-field">
                    <label>LOP</label>
                    <input
                      name="lop"
                      type="number"
                      onChange={handleChange}
                      value={form.lop}
                    />
                  </div>
                  <div className="mini-field">
                    <label>Bal</label>
                    <input
                      name="balance_leave"
                      type="number"
                      onChange={handleChange}
                      value={form.balance_leave}
                    />
                  </div>
                </div>
                <div className="field">
                  <label>
                    Password{" "}
                    {editing && <small>(Leave blank to keep same)</small>}
                  </label>
                  <input
                    name="password"
                    type="password"
                    onChange={handleChange}
                    value={form.password}
                  />
                </div>
                <div className="form-btns">
                  <button
                    className="submit-btn"
                    onClick={editing ? updateEmployee : addEmployee}
                  >
                    {editing ? "Save Changes" : "Create Account"}
                  </button>
                  {editing && (
                    <button
                      className="cancel-text-btn"
                      onClick={() => {
                        setEditing(false);
                        setForm(initialFormState);
                      }}
                    >
                      Discard
                    </button>
                  )}
                </div>
              </div>
            </div>
          </aside>

          {/* --- TABLE SIDE --- */}
          <main className="table-container">
            <div className="table-card">
              <table className="modern-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Role & Title</th>
                    <th>Stats</th>
                    <th>Balance</th>
                    <th>Status</th>
                    <th className="text-right">Workflow & Actions</th>
                    <th className="checkbox-cell">
                      <div className="checkbox-wrapper">
                        <span>Select All</span>
                        <input
                          type="checkbox"
                          checked={
                            filteredEmployees.filter(
                              (emp) =>
                                emp.role !== "SuperAdmin" &&
                                String(emp.empid) !== String(currentUser.empid),
                            ).length > 0 &&
                            selectedEmployees.size ===
                              filteredEmployees.filter(
                                (emp) =>
                                  emp.role !== "SuperAdmin" &&
                                  String(emp.empid) !==
                                    String(currentUser.empid),
                              ).length
                          }
                          onChange={handleSelectAllEmployees}
                        />
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEmployees.map((emp) => {
                    const allowed = canModify(emp);
                    return (
                      <tr
                        key={emp.empid}
                        className={!allowed ? "row-disabled" : ""}
                      >
                        <td>
                          <div className="user-info">
                            <div className="user-avatar">
                              {emp.empname?.[0]}
                            </div>
                            <div className="user-details">
                              <span className="name">{emp.empname}</span>
                              <span className="id">#{emp.empid}</span>
                            </div>
                          </div>
                        </td>

                        <td>
                          <div className="role-cell">
                            <span className={`badge ${emp.role.toLowerCase()}`}>
                              {emp.role}
                            </span>
                            <span className="designation-text">
                              {emp.designation}
                            </span>
                          </div>
                        </td>
                        <td className="numbers">
                          <div className="quota-group">
                            <span className="cl-dot" title="CL">
                              {emp.cl}
                            </span>
                            <span className="sl-dot" title="SL">
                              {emp.sl}
                            </span>
                            <span className="lop-dot" title="LOP">
                              {emp.lop}
                            </span>
                          </div>
                        </td>
                        <td>
                          <span className="balance-cell">
                            {emp.balance_leave}d
                          </span>
                        </td>

                        <td>
                          <span
                            className={`status-pill ${
                              emp.status === "Inactive"
                                ? "rejected"
                                : "approved"
                            }`}
                          >
                            {emp.status || "Active"}
                          </span>
                        </td>

                        <td className="text-right">
                          <div className="action-row">
                            <button
                              className="action-btn-hierarchy-modern"
                              disabled={!allowed}
                              onClick={() =>
                                (window.location.href = `/set-hierarchy/${emp.empid}`)
                              }
                              style={{ marginRight: "8px" }}
                            >
                              <span className="icon">⚙️</span> Hierarchy
                            </button>
                            <button
                              className="action-btn-view"
                              onClick={() => viewDetails(emp.empid)}
                            >
                              View
                            </button>
                            <button
                              className="action-btn-edit"
                              disabled={!allowed}
                              onClick={() => openEdit(emp)}
                            >
                              Edit
                            </button>
                            {emp.status === "Inactive" ? (
                              <button
                                className="action-btn-edit"
                                disabled={!allowed}
                                onClick={() => reactivateEmployee(emp.empid)}
                                style={{
                                  background: "#16a34a",
                                  color: "white",
                                }}
                              >
                                Reactivate
                              </button>
                            ) : (
                              <button
                                className="action-btn-delete"
                                disabled={!allowed}
                                onClick={() => deleteEmployee(emp.empid)}
                              >
                                Make Inactive
                              </button>
                            )}
                          </div>
                        </td>

                        <td className="checkbox-cell">
                          <input
                            type="checkbox"
                            disabled={
                              emp.role === "SuperAdmin" ||
                              String(emp.empid) === String(currentUser.empid)
                            }
                            checked={selectedEmployees.has(emp.empid)}
                            onChange={() => toggleEmployeeSelection(emp.empid)}
                            style={{
                              cursor:
                                emp.role === "SuperAdmin" ||
                                String(emp.empid) === String(currentUser.empid)
                                  ? "not-allowed"
                                  : "pointer",
                              opacity:
                                emp.role === "SuperAdmin" ||
                                String(emp.empid) === String(currentUser.empid)
                                  ? 0.5
                                  : 1,
                            }}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </main>
        </div>

        {showResetModal && (
          <div
            className="modal-overlay"
            onClick={() => setShowResetModal(false)}
          >
            <div
              className="modal-box"
              onClick={(e) => e.stopPropagation()}
              style={{
                background: "white",
                padding: "25px",
                borderRadius: "12px",
                width: "400px",
              }}
            >
              <h3>🔐 Reset Selected Passwords</h3>
              <p style={{ color: "#666", fontSize: "13px" }}>
                This will update password only for selected employees.
              </p>

              <input
                type="password"
                placeholder="New Password"
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                style={{ width: "100%", marginTop: "10px", padding: "8px" }}
              />

              <input
                type="password"
                placeholder="Confirm Password"
                value={confirmPass}
                onChange={(e) => setConfirmPass(e.target.value)}
                style={{ width: "100%", marginTop: "10px", padding: "8px" }}
              />

              <div style={{ marginTop: "15px", display: "flex", gap: "10px" }}>
                <button
                  onClick={() => setShowResetModal(false)}
                  style={{ flex: 1 }}
                >
                  Cancel
                </button>
                <button
                  onClick={handleResetPassword}
                  style={{
                    flex: 1,
                    background: "#ff4d4f",
                    color: "white",
                    border: "none",
                  }}
                >
                  Reset All
                </button>
              </div>
            </div>
          </div>
        )}

        {/* --- MODAL OVERLAY --- */}
        {viewing && details && (
          <div className="details-overlay" onClick={() => setViewing(false)}>
            <div
              className="details-modal modern-profile-modal"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="details-header">
                <div className="header-title">
                  <div className="gm-avatar-glow">
                    {details.employee.empname?.[0]}
                  </div>
                  <div>
                    <h2>{details.employee.empname}</h2>
                    <p className="sub-text">
                      #{details.employee.empid} • {details.employee.role}
                    </p>
                  </div>
                </div>
                <div className="header-actions">
                  <button
                    className="action-btn-hierarchy-modern"
                    onClick={handleDownloadProfile}
                  >
                    ⬇️ Profile
                  </button>
                  <button
                    className="action-btn-hierarchy-modern"
                    onClick={handleDownloadLeaves}
                  >
                    📄 Leaves
                  </button>
                  <button
                    className="close-modal-btn"
                    onClick={() => setViewing(false)}
                  >
                    ✕
                  </button>
                </div>
              </div>

              <div className="modal-scroll-area">
                <div className="modal-grid">
                  <section className="modal-section stats-banner">
                    <div className="stat-pill">
                      <label>Balance</label>
                      <strong>{details.employee.balance_leave} Days</strong>
                    </div>
                    <div className="stat-pill">
                      <label>LOP</label>
                      <strong>{details.employee.lop} Days</strong>
                    </div>
                    <div className="stat-pill">
                      <label>Status</label>

                      <strong>{details.employee.status}</strong>
                    </div>
                  </section>

                  <section className="modal-section basic-info">
                    <div className="modal-section-title">Personnel Details</div>
                    <div className="info-grid-modern">
                      <div className="info-item">
                        <label>Email</label>
                        <p>{details.employee.email}</p>
                      </div>
                      <div className="info-item">
                        <label>Dept</label>
                        <p>{details.employee.department || "General"}</p>
                      </div>
                      <div className="info-item">
                        <label>Designation</label>
                        <p>{details.employee.designation}</p>
                      </div>
                      <div className="info-item">
                        <label>Phone</label>
                        <p>{details.employee.phone || "N/A"}</p>
                      </div>
                    </div>
                  </section>

                  <section className="modal-section history-table-section">
                    <div className="modal-section-title">Leave Log</div>
                    {details.leaveHistory.length > 0 ? (
                      <div className="modal-table-wrapper">
                        <table className="history-modern-table">
                          <thead>
                            <tr>
                              <th>Duration</th>
                              <th>Reason</th>
                              <th>Days</th>
                              <th>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {details.leaveHistory.map((l) => (
                              <tr key={l.id}>
                                <td>
                                  <div className="date-stack">
                                    <span>
                                      {new Date(
                                        l.from_date,
                                      ).toLocaleDateString()}
                                    </span>
                                    <small>to</small>
                                    <span>
                                      {new Date(l.to_date).toLocaleDateString()}
                                    </span>
                                  </div>
                                </td>
                                <td className="reason-cell">{l.reason}</td>
                                <td>
                                  <strong>{l.days}</strong>
                                </td>
                                <td>
                                  <span
                                    className={`status-pill ${l.final_status?.toLowerCase()}`}
                                  >
                                    {l.final_status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="empty-msg">No records found.</p>
                    )}
                  </section>

                  <section className="modal-section">
                    <div className="modal-section-title">Timeline</div>

                    {details.leaveHistory.map((leave) => {
                      const flow = leave.flow || [];
                      const logs = leave.approval_logs || [];

                      return (
                        <div
                          key={leave.id}
                          className="history-stepper-vertical"
                          style={{ marginBottom: "25px" }}
                        >
                          <div
                            style={{ marginBottom: "10px", fontWeight: "600" }}
                          >
                            {new Date(leave.from_date).toLocaleDateString()} →{" "}
                            {new Date(leave.to_date).toLocaleDateString()}
                          </div>
                          <div className="gm-reason-box">
                            <label>Request Reason</label>
                            <p>{leave.reason}</p>
                          </div>

                          {flow.map((stage, idx) => {
                            const log = logs.find(
                              (l) =>
                                l.role === stage.role &&
                                String(l.user) === String(stage.user),
                            );

                            const status =
                              leave.final_status === "Rejected"
                                ? idx < leave.current_level
                                  ? "approved"
                                  : idx === leave.current_level
                                    ? "rejected"
                                    : "pending"
                                : leave.final_status === "Approved"
                                  ? "approved"
                                  : idx < leave.current_level
                                    ? "approved"
                                    : idx === leave.current_level
                                      ? "current"
                                      : "pending";

                            return (
                              <div
                                key={idx}
                                className={`stepper-row ${status}`}
                              >
                                <div className="stepper-left">
                                  <div className="stepper-dot">
                                    {status === "approved" && "✓"}
                                    {status === "rejected" && "✕"}
                                    {status === "current" && "⏳"}
                                  </div>
                                  {idx !== flow.length - 1 && (
                                    <div className="stepper-line"></div>
                                  )}
                                </div>

                                <div className="stepper-right">
                                  <div className="stepper-head">
                                    <strong>{stage.role}</strong>
                                    <span className="approver-name">
                                      👤{" "}
                                      {log?.name ||
                                        stage.name ||
                                        "Not Assigned"}
                                    </span>
                                  </div>

                                  {log?.time && (
                                    <div className="stepper-time">
                                      {new Date(log.time).toLocaleString()}
                                    </div>
                                  )}

                                  <div className="stepper-comment">
                                    {log?.comment ? (
                                      `"${log.comment}"`
                                    ) : (
                                      <span className="no-comment">
                                        No remarks provided
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </section>
                </div>
              </div>
            </div>
          </div>
        )}

        {showValidationPopup && (
          <div className="modal-overlay">
            <div
              className="modal-box"
              style={{
                width: "90%",
                maxHeight: "80vh",
                overflow: "auto",
                background: "#fff",
                padding: "20px",
              }}
            >
              <h2>Excel Validation</h2>

              {validationErrors.length > 0 ? (
                <>
                  <h3 style={{ color: "red" }}>Errors Found</h3>

                  <table
                    style={{
                      width: "100%",
                      borderCollapse: "collapse",
                    }}
                  >
                    <thead>
                      <tr>
                        <th>Row</th>
                        <th>Emp ID</th>
                        <th>Name</th>
                        <th>Email</th>
                        <th>Errors</th>
                      </tr>
                    </thead>

                    <tbody>
                      {validationErrors.map((err, index) => (
                        <tr key={index}>
                          <td>{err.rowNumber}</td>

                          <td>
                            <input
                              value={err.data.empid || ""}
                              onChange={(e) => {
                                const updated = [...validationErrors];
                                updated[index].data.empid = e.target.value;
                                setValidationErrors(updated);
                              }}
                            />
                          </td>

                          <td>
                            <input
                              value={err.data.empname || ""}
                              onChange={(e) => {
                                const updated = [...validationErrors];
                                updated[index].data.empname = e.target.value;
                                setValidationErrors(updated);
                              }}
                            />
                          </td>

                          <td>
                            <input
                              value={err.data.email || ""}
                              onChange={(e) => {
                                const updated = [...validationErrors];
                                updated[index].data.email = e.target.value;
                                setValidationErrors(updated);
                              }}
                            />
                          </td>

                          <td style={{ color: "red" }}>
                            {err.errors.join(", ")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              ) : (
                <h3 style={{ color: "green" }}>No Errors Found</h3>
              )}

              <div
                style={{
                  marginTop: "20px",
                  display: "flex",
                  gap: "10px",
                }}
              >
                <button onClick={() => setShowValidationPopup(false)}>
                  Cancel
                </button>

                <button onClick={handleBulkUpload}>Save & Upload</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
