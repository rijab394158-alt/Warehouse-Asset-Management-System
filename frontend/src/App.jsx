
import { useEffect, useState } from "react";
import "./App.css";

const API = import.meta.env.VITE_API_URL;

const STATUS_OPTIONS = [
  "Available",
  "Assigned",
  "Under Maintenance",
  "Retired",
];

function App() {
  const [token, setToken] = useState(localStorage.getItem("token") || "");
  const [user, setUser] = useState(
    JSON.parse(localStorage.getItem("user") || "null")
  );

  const [page, setPage] = useState("Dashboard");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({});
  const [photo, setPhoto] = useState(null);

  const [dashboard, setDashboard] = useState({});
  const [assets, setAssets] = useState([]);
  const [categories, setCategories] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [maintenance, setMaintenance] = useState([]);
  const [logs, setLogs] = useState([]);
  const [users, setUsers] = useState([]);
  const [resetConfirmation, setResetConfirmation] = useState("");
  const [resetting, setResetting] = useState(false);

  // API helper
  const request = async (url, options = {}) => {
    const headers = {
      ...(options.headers || {}),
    };

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(`${API}${url}`, {
      ...options,
      headers,
    });

    const contentType = response.headers.get("content-type");

    const result = contentType?.includes("application/json")
      ? await response.json()
      : await response.text();

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        setToken("");
        setUser(null);
      }
      throw new Error(
        result.message || result || "Request failed."
      );
    }

    return result;
  };

  // Load data
  const loadData = async () => {
    if (!token) return;

    setLoading(true);
    setError("");

    try {
      const [
        dashboardData,
        assetsData,
        categoriesData,
        employeesData,
        assignmentsData,
        maintenanceData,
      ] = await Promise.all([
        request("/api/dashboard"),
        request("/api/assets"),
        request("/api/categories"),
        request("/api/employees"),
        request("/api/assignments"),
        request("/api/maintenance"),
      ]);

      setDashboard(dashboardData);
      setAssets(assetsData);
      setCategories(categoriesData);
      setEmployees(employeesData);
      setAssignments(assignmentsData);
      setMaintenance(maintenanceData);

      if (user?.role === "admin") {
        try {
          setLogs(await request("/api/logs"));
          setUsers(await request("/api/users"));
        } catch {
          setLogs([]);
          setUsers([]);
        }
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      loadData();
    }
  }, [token]);

  // Login
  const login = async (e) => {
    e.preventDefault();

    try {
      setLoading(true);

      const result = await request("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(form),
      });

      localStorage.setItem("token", result.token);
      localStorage.setItem("user", JSON.stringify(result.user));

      setToken(result.token);
      setUser(result.user);
      setForm({});
    } catch (err) {
      alert(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Logout
  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");

    setToken("");
    setUser(null);
    setPage("Dashboard");
  };

  // Modal
  const openModal = (type, record = null) => {
    setModal({ type, record });
    setPhoto(null);

    if (record) {
      setForm({ ...record });
    } else {
      setForm({});
    }
  };

  const closeModal = () => {
    setModal(null);
    setForm({});
    setPhoto(null);
  };

  const change = (e) => {
    const { name, value, files } = e.target;

    if (name === "photo") {
      setPhoto(files?.[0] || null);
    } else {
      setForm((previous) => ({
        ...previous,
        [name]: value,
      }));
    }
  };

  // Save all form types
  const saveForm = async (e) => {
    e.preventDefault();

    try {
      let url = "";
      let method = "POST";
      let body;
      let headers = {};

      switch (modal.type) {

        case "asset":
          url = "/api/assets";

          if (modal.record) {
            url += `/${modal.record.id}`;
            method = "PUT";
            body = JSON.stringify({
              asset_id: form.asset_id,
              category: form.category,
              status: form.status,
            });
            headers["Content-Type"] = "application/json";
          } else {
            body = new FormData();
            body.append("asset_id", form.asset_id);
            body.append("category", form.category);
            body.append("status", form.status || "Available");

            if (photo) {
              body.append("photo", photo);
            }
          }
          break;

        case "category":
          url = "/api/categories";

          if (modal.record) {
            url += `/${modal.record.id}`;
            method = "PUT";
          }

          body = JSON.stringify({
            name: form.name,
            description: form.description || "",
          });

          headers["Content-Type"] = "application/json";
          break;

        case "employee":
          url = "/api/employees";

          if (modal.record) {
            url += `/${modal.record.id}`;
            method = "PUT";
          }

          body = JSON.stringify({
            employee_id: form.employee_id,
            name: form.name,
            department: form.department,
            email: form.email || "",
            phone: form.phone || "",
            designation: form.designation || "",
            active: form.active ?? 1,
          });

          headers["Content-Type"] = "application/json";
          break;

        case "assignment":
          url = "/api/assignments";

          body = JSON.stringify({
            asset_id: form.asset_id,
            employee_id: form.employee_id,
            assigned_date: form.assigned_date,
            expected_return_date: form.expected_return_date || "",
            notes: form.notes || "",
          });

          headers["Content-Type"] = "application/json";
          break;

        case "maintenance":
          url = "/api/maintenance";

          body = JSON.stringify({
            asset_id: form.asset_id,
            issue: form.issue,
            description: form.description || "",
            service_provider: form.service_provider || "",
            cost: form.cost || 0,
            start_date: form.start_date,
            notes: form.notes || "",
          });

          headers["Content-Type"] = "application/json";
          break;

        case "user":
          url = "/api/users";

          body = JSON.stringify({
    username: form.username.trim(),
    password: form.password,
    role: form.role || "viewer",
});

          headers["Content-Type"] = "application/json";
          break;

        case "return":
          url = `/api/assignments/${modal.record.id}/return`;
          method = "PUT";
          body = JSON.stringify({
            actual_return_date: form.actual_return_date,
            notes: form.return_notes || "",
            return_notes: form.return_notes || "",
          });
          headers["Content-Type"] = "application/json";
          break;

        case "maintenanceStart":
          url = `/api/maintenance/${modal.record.id}`;
          method = "PUT";
          body = JSON.stringify({
            status: "In Progress",
            cost: form.cost || 0,
            start_date: form.start_date,
            completion_date: modal.record.completion_date || "",
            notes: form.notes || "",
          });
          headers["Content-Type"] = "application/json";
          break;

        case "maintenanceComplete":
          url = `/api/maintenance/${modal.record.id}`;
          method = "PUT";
          body = JSON.stringify({
            status: "Completed",
            cost: form.cost || 0,
            start_date: modal.record.start_date,
            completion_date: form.completion_date,
            notes: form.notes || "",
          });
          headers["Content-Type"] = "application/json";
          break;

        default:
          return;
      }

      await request(url, {
        method,
        headers,
        body,
      });

      alert("Saved successfully!");
      closeModal();
      await loadData();

    } catch (err) {
      alert(err.message);
    }
  };

  // Delete
  const remove = async (type, record) => {
    if (!window.confirm("Are you sure you want to delete this record?")) {
      return;
    }

    const endpoints = {
      asset: `/api/assets/${record.id}`,
      category: `/api/categories/${record.id}`,
      employee: `/api/employees/${record.id}`,
      user: `/api/users/${record.id}`,
    };

    try {
      await request(endpoints[type], {
        method: "DELETE",
      });

      alert("Deleted successfully!");
      await loadData();
    } catch (err) {
      alert(err.message);
    }
  };
  // =============================
// RESET ENTIRE SYSTEM
// =============================

const resetSystem = async () => {

  if (resetConfirmation !== "RESET SYSTEM") {
    alert('Please type exactly "RESET SYSTEM" to continue.');
    return;
  }

  const confirmed = window.confirm(
    "WARNING!\n\n" +
    "This will permanently delete:\n\n" +
    "- All assets\n" +
    "- All categories\n" +
    "- All employees\n" +
    "- All assignments\n" +
    "- All maintenance records\n" +
    "- All activity logs\n" +
    "- All uploaded asset photographs\n\n" +
    "All user accounts will be preserved.\n\n" +
    "Are you absolutely sure?"
  );

  if (!confirmed) {
    return;
  }

  try {

    setResetting(true);

    const result = await request("/api/system/reset", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        confirmation: resetConfirmation,
      }),
    });

    alert(result.message);

    setResetConfirmation("");

    // Reload all data from the now-empty database.
    await loadData();

  } catch (err) {

    alert(err.message);

  } finally {

    setResetting(false);
  }
};
  // Return asset - collect date and notes through a form
  const returnAsset = (assignment) => {
    openModal("return", assignment);
    setForm({
      actual_return_date: new Date().toISOString().slice(0, 10),
      return_notes: "",
    });
  };

  // Maintenance actions use forms rather than browser prompts
  const updateMaintenance = (record, status) => {
    if (status === "In Progress") {
      openModal("maintenanceStart", record);
      setForm({
        start_date: record.start_date || new Date().toISOString().slice(0, 10),
        cost: record.cost ?? 0,
        notes: record.notes || "",
      });
    } else if (status === "Completed") {
      openModal("maintenanceComplete", record);
      setForm({
        completion_date: new Date().toISOString().slice(0, 10),
        cost: record.cost ?? 0,
        notes: record.notes || "",
      });
    }
  };

  // Export CSV
  const exportCSV = async () => {
    try {
      const response = await fetch(
        `${API}/api/reports/export/assets`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) {
        throw new Error("Export failed.");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = "assets-report.csv";
      link.click();

      URL.revokeObjectURL(url);
    } catch (err) {
      alert(err.message);
    }
  };

  // Navigation
  const pages = [
  "Dashboard",
  "Assets",
  "Categories",
  "Employees",
  "Assignments",
  "Maintenance",
  "Reports",
  "Activity Logs",
  "Users",
  "Data Management",
];

  const role = String(user?.role || "").toLowerCase();
  const isAdmin = role === "admin";
  const canManage = isAdmin || role === "manager";
  const visiblePages = pages.filter((name) => {

  if (name === "Data Management") {
    return isAdmin;
  }

  if (name === "Users" || name === "Activity Logs") {
    return isAdmin;
  }

  return true;
});

  const navigate = (name) => {
    setPage(name);
    setSearch("");
  };

  // Login screen
  if (!token) {
    return (
      <div className="login-page">
        <div className="login-card">
          <div className="brand-icon">W</div>

          <h1>Warehouse Management</h1>
          <p>Sign in to your account</p>

          <form onSubmit={login}>
            <label>Username</label>

            <input
              name="username"
              value={form.username || ""}
              onChange={change}
              required
              placeholder="Enter username"
            />

            <label>Password</label>

            <input
              type="password"
              name="password"
              value={form.password || ""}
              onChange={change}
              required
              placeholder="Enter password"
            />

            <button className="primary-button" disabled={loading}>
              {loading ? "Signing in..." : "Login"}
            </button>
          </form>

          <small>Warehouse Asset Management System</small>
        </div>
      </div>
    );
  }

  // Dashboard
  const dashboardPage = () => (
    <>
      <div className="page-title">
        <div>
          <h1>Dashboard</h1>
          <p>Overview of warehouse assets and operations.</p>
        </div>
      </div>

      <div className="dashboard-grid">
        <Stat title="Total Assets" value={dashboard.assets?.total || 0} />
        <Stat title="Available" value={dashboard.assets?.available || 0} />
        <Stat title="Assigned" value={dashboard.assets?.assigned || 0} />
        <Stat title="Maintenance" value={dashboard.assets?.maintenance || 0} />
        <Stat title="Employees" value={dashboard.employees || 0} />
        <Stat title="Active Assignments" value={dashboard.activeAssignments || 0} />
      </div>

      <div className="panel">
        <h2>Recent Assets</h2>

        <Table
          columns={[
            "Asset ID",
            "Category",
            "Status",
            "Created",
          ]}
          rows={assets.slice(0, 8).map((a) => [
            a.asset_id,
            a.category,
            <Status value={a.status} />,
            a.created_at?.slice(0, 10) || "-",
          ])}
        />
      </div>
    </>
  );

  // Assets
  const assetsPage = () => {
    const filtered = assets.filter((a) =>
      `${a.asset_id} ${a.category} ${a.status}`
        .toLowerCase()
        .includes(search.toLowerCase())
    );

    return (
      <>
        <PageHeader
          title="Assets"
          subtitle="Manage warehouse inventory"
          button={canManage ? "Add Asset" : undefined}
          onClick={() => openModal("asset")}
        />

        <Search value={search} setValue={setSearch} />

        <div className="asset-cards">
          {filtered.map((asset) => (
            <div className="inventory-card" key={asset.id}>
              <img
                src={`${API}${asset.image_path}`}
                alt={asset.asset_id}
              />

              <div className="inventory-body">
                <h3>{asset.asset_id}</h3>
                <p>{asset.category}</p>
                <Status value={asset.status} />

                {asset.employee_name && (
                  <p>Employee: {asset.employee_name}</p>
                )}

                <div className="actions">
                  {canManage && (
                    <button onClick={() => openModal("asset", asset)}>Edit</button>
                  )}
                  {isAdmin && (
                    <button className="danger" onClick={() => remove("asset", asset)}>
                      Delete
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </>
    );
  };

  // Categories
  const categoriesPage = () => (
    <>
      <PageHeader
        title="Categories"
        subtitle="Manage asset categories"
        button={canManage ? "Add Category" : undefined}
        onClick={() => openModal("category")}
      />

      <Search value={search} setValue={setSearch} />

      <Table
        columns={["Category", "Description", "Actions"]}
        rows={categories
          .filter((c) => c.name.toLowerCase().includes(search.toLowerCase()))
          .map((c) => [
            c.name,
            c.description || "-",
            <Actions
              edit={canManage ? () => openModal("category", c) : undefined}
              remove={isAdmin ? () => remove("category", c) : undefined}
            />,
          ])}
      />
    </>
  );

  // Employees
  const employeesPage = () => (
    <>
      <PageHeader
        title="Employees"
        subtitle="Manage employees and departments"
        button={canManage ? "Add Employee" : undefined}
        onClick={() => openModal("employee")}
      />

      <Search value={search} setValue={setSearch} />

      <Table
        columns={[
          "Employee ID",
          "Name",
          "Department",
          "Designation",
          "Email",
          "Phone",
          "Actions",
        ]}
        rows={employees
          .filter((e) =>
            `${e.name} ${e.employee_id} ${e.department}`
              .toLowerCase()
              .includes(search.toLowerCase())
          )
          .map((e) => [
            e.employee_id,
            e.name,
            e.department,
            e.designation || "-",
            e.email || "-",
            e.phone || "-",
            <Actions
              edit={canManage ? () => openModal("employee", e) : undefined}
              remove={isAdmin ? () => remove("employee", e) : undefined}
            />,
          ])}
      />
    </>
  );

  // Assignments
  const assignmentsPage = () => (
    <>
      <PageHeader
        title="Assignments"
        subtitle="Assign and return warehouse assets"
        button={canManage ? "Assign Asset" : undefined}
        onClick={() => openModal("assignment")}
      />

      <Search value={search} setValue={setSearch} />

      <Table
        columns={[
          "Asset",
          "Employee",
          "Department",
          "Assigned Date",
          "Expected Return",
          "Status",
          "Actions",
        ]}
        rows={assignments
          .filter((a) =>
            `${a.asset_code} ${a.employee_name} ${a.department}`
              .toLowerCase()
              .includes(search.toLowerCase())
          )
          .map((a) => [
            a.asset_code,
            a.employee_name,
            a.department,
            a.assigned_date,
            a.expected_return_date || "-",
            <Status value={a.status} />,
            a.status === "Active" && canManage ? (
              <button className="primary-button small" onClick={() => returnAsset(a)}>
                Return
              </button>
            ) : (
              a.actual_return_date || (a.status === "Active" ? "Active" : "Returned")
            ),
          ])}
      />
    </>
  );

  // Maintenance
  const maintenancePage = () => (
    <>
      <PageHeader
        title="Maintenance"
        subtitle="Track repair and servicing"
        button={canManage ? "Create Record" : undefined}
        onClick={() => openModal("maintenance")}
      />

      <Search value={search} setValue={setSearch} />

      <Table
        columns={[
          "Asset",
          "Issue",
          "Provider",
          "Start Date",
          "Cost",
          "Status",
          "Actions",
        ]}
        rows={maintenance
          .filter((m) =>
            `${m.asset_code} ${m.issue} ${m.status}`
              .toLowerCase()
              .includes(search.toLowerCase())
          )
          .map((m) => [
            m.asset_code,
            m.issue,
            m.service_provider || "-",
            m.start_date,
            m.cost,
            <Status value={m.status} />,
            m.status !== "Completed" && canManage ? (
              <div className="actions">
                <button
                  onClick={() => updateMaintenance(m, "In Progress")}
                >
                  Start
                </button>

                <button
                  className="primary-button small"
                  onClick={() => updateMaintenance(m, "Completed")}
                >
                  Complete
                </button>
              </div>
            ) : (
              m.completion_date || "Completed"
            ),
          ])}
      />
    </>
  );

  // Reports
  const reportsPage = () => (
    <>
      <PageHeader
        title="Reports"
        subtitle="Warehouse reports and exports"
      />

      <div className="dashboard-grid">
        <Stat title="Total Assets" value={assets.length} />
        <Stat title="Active Assignments" value={assignments.filter((a) => a.status === "Active").length} />
        <Stat title="Maintenance Records" value={maintenance.length} />
      </div>

      <div className="panel">
        <h2>Asset Report</h2>

        <button className="primary-button" onClick={exportCSV}>
          Export Assets CSV
        </button>

        <Table
          columns={[
            "Asset ID",
            "Category",
            "Status",
            "Employee",
            "Created",
          ]}
          rows={assets.map((a) => [
            a.asset_id,
            a.category,
            <Status value={a.status} />,
            a.employee_name || "-",
            a.created_at?.slice(0, 10) || "-",
          ])}
        />
      </div>

      <div className="panel">
        <h2>Maintenance Expenses</h2>

        <p className="report-total">
          Total Cost:{" "}
          {maintenance.reduce(
            (total, m) => total + Number(m.cost || 0),
            0
          )}
        </p>

        <Table
          columns={["Asset", "Issue", "Cost", "Status"]}
          rows={maintenance.map((m) => [
            m.asset_code,
            m.issue,
            m.cost,
            m.status,
          ])}
        />
      </div>
    </>
  );

  // Activity logs
  const logsPage = () => (
    <>
      <PageHeader
        title="Activity Logs"
        subtitle="System activity history"
      />

      <Table
        columns={["User", "Action", "Details", "Date"]}
        rows={logs.map((l) => [
          l.username || "System",
          l.action,
          l.details,
          l.created_at,
        ])}
      />
    </>
  );

  // Users
  const usersPage = () => (
    <>
      <PageHeader
        title="Users"
        subtitle="Manage system accounts and roles"
        button={isAdmin ? "Add User" : undefined}
        onClick={() => openModal("user")}
      />

      <Table
        columns={["Username", "Role", "Created", "Actions"]}
        rows={users.map((u) => [
          u.username,
          u.role,
          u.created_at,
          <button className="danger" disabled={u.id === user?.id}
            onClick={() => remove("user", u)}>Delete</button>,
        ])}
      />
    </>
  );
  // =============================
// DATA MANAGEMENT
// =============================

const dataManagementPage = () => (
  <>
    <PageHeader
      title="Data Management"
      subtitle="Manage system data and reset the software for a new organization"
    />

    <div className="panel">
      <h2>Current System Data</h2>

      <div className="dashboard-grid">
        <Stat title="Assets" value={assets.length} />
        <Stat title="Categories" value={categories.length} />
        <Stat title="Employees" value={employees.length} />
        <Stat title="Assignments" value={assignments.length} />
        <Stat title="Maintenance Records" value={maintenance.length} />
        <Stat title="Activity Logs" value={logs.length} />
      </div>
    </div>

    <div className="panel">
      <h2>Reset System for a New Organization</h2>

      <p>
        This feature allows the Administrator to prepare the software
        for a completely new organization.
      </p>

      <p>
        The reset will permanently delete all existing organization
        data and uploaded asset photographs.
      </p>

      <h3>Records that will be deleted:</h3>

      <ul>
        <li>All assets</li>
        <li>All categories</li>
        <li>All employees</li>
        <li>All assignment records</li>
        <li>All maintenance records</li>
        <li>All activity logs</li>
        <li>All uploaded asset photographs</li>
      </ul>

      <h3>Records that will be preserved:</h3>

      <ul>
        <li>Administrator accounts</li>
        <li>Manager accounts</li>
        <li>Viewer accounts</li>
        <li>Software and database structure</li>
        <li>Login system</li>
      </ul>

      <div
        style={{
          background: "#fff3cd",
          border: "1px solid #ffc107",
          padding: "15px",
          borderRadius: "8px",
          marginTop: "20px",
          marginBottom: "20px",
        }}
      >
        <strong>Warning:</strong> This action cannot be undone.
        Make a database backup before proceeding.
      </div>

      <label className="field">
        Type RESET SYSTEM to confirm

        <input
          type="text"
          value={resetConfirmation}
          onChange={(e) => setResetConfirmation(e.target.value)}
          placeholder="Type RESET SYSTEM here"
        />
      </label>

      <button
        className="danger"
        disabled={
          resetting ||
          resetConfirmation !== "RESET SYSTEM"
        }
        onClick={resetSystem}
        style={{
          marginTop: "15px",
          padding: "12px 20px",
          opacity:
            resetConfirmation === "RESET SYSTEM" && !resetting
              ? 1
              : 0.5,
          cursor:
            resetConfirmation === "RESET SYSTEM" && !resetting
              ? "pointer"
              : "not-allowed",
        }}
      >
        {resetting
          ? "Resetting System..."
          : "Reset Entire System"}
      </button>
    </div>
  </>
);
  const pageContent = {
  Dashboard: dashboardPage,
  Assets: assetsPage,
  Categories: categoriesPage,
  Employees: employeesPage,
  Assignments: assignmentsPage,
  Maintenance: maintenancePage,
  Reports: reportsPage,
  "Activity Logs": logsPage,
  Users: usersPage,
  "Data Management": dataManagementPage,
};

  return (
    <div className="application">

      {/* Sidebar */}
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">W</div>
          <div>
            <h2>Warehouse</h2>
            <p>Management System</p>
          </div>
        </div>

        <nav>
          {visiblePages.map((name) => (
            <button
              key={name}
              className={page === name ? "nav-active" : "nav-button"}
              onClick={() => navigate(name)}
            >
              {name}
            </button>
          ))}
        </nav>

        <div className="sidebar-user">
          <p>{user?.username}</p>
          <small>{user?.role}</small>
          <button onClick={logout}>Logout</button>
        </div>
      </aside>

      {/* Main */}
      <main className="main">
        {loading && (
          <div className="loading">Loading...</div>
        )}

        {error && (
          <div className="error-box">
            {error}
            <button onClick={loadData}>Retry</button>
          </div>
        )}

        {!loading && (pageContent[page] ? pageContent[page]() : dashboardPage())}
      </main>

      {/* Modal forms */}
      {modal && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>
                {modal.type === "return"
                  ? "Return Asset"
                  : modal.type === "maintenanceStart"
                  ? "Start Maintenance"
                  : modal.type === "maintenanceComplete"
                  ? "Complete Maintenance"
                  : `${modal.record ? "Edit" : "Add"} ${
                      modal.type.charAt(0).toUpperCase() + modal.type.slice(1)
                    }`}
              </h2>

              <button onClick={closeModal}>×</button>
            </div>

            <form onSubmit={saveForm}>

              {/* Asset */}
              {modal.type === "asset" && (
                <>
                  <Field
                    label="Asset ID"
                    name="asset_id"
                    value={form.asset_id}
                    onChange={change}
                    required
                  />

                  <SelectField
                    label="Category"
                    name="category"
                    value={form.category}
                    onChange={change}
                    options={categories.map((c) => c.name)}
                    required
                  />

                  <SelectField
                    label="Status"
                    name="status"
                    value={form.status || "Available"}
                    onChange={change}
                    options={STATUS_OPTIONS}
                    required
                  />

                  {!modal.record && (
                    <Field
                      label="Photograph"
                      name="photo"
                      type="file"
                      onChange={change}
                      required
                    />
                  )}
                </>
              )}

              {/* Category */}
              {modal.type === "category" && (
                <>
                  <Field
                    label="Category Name"
                    name="name"
                    value={form.name}
                    onChange={change}
                    required
                  />

                  <Field
                    label="Description"
                    name="description"
                    value={form.description}
                    onChange={change}
                  />
                </>
              )}

              {/* Employee */}
              {modal.type === "employee" && (
                <>
                  <Field
                    label="Employee ID"
                    name="employee_id"
                    value={form.employee_id}
                    onChange={change}
                    required
                  />

                  <Field
                    label="Employee Name"
                    name="name"
                    value={form.name}
                    onChange={change}
                    required
                  />

                  <Field
                    label="Department"
                    name="department"
                    value={form.department}
                    onChange={change}
                    required
                  />

                  <Field
                    label="Designation"
                    name="designation"
                    value={form.designation}
                    onChange={change}
                  />

                  <Field
                    label="Email"
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={change}
                  />

                  <Field
                    label="Phone"
                    name="phone"
                    value={form.phone}
                    onChange={change}
                  />
                </>
              )}

              {/* Assignment */}
              {modal.type === "assignment" && (
                <>
                  <SelectField
                    label="Asset"
                    name="asset_id"
                    value={form.asset_id}
                    onChange={change}
                    options={assets
                      .filter((a) => a.status === "Available")
                      .map((a) => ({
                        value: a.id,
                        label: `${a.asset_id} - ${a.category}`,
                      }))}
                    required
                  />

                  <SelectField
                    label="Employee"
                    name="employee_id"
                    value={form.employee_id}
                    onChange={change}
                    options={employees
                      .filter((e) => e.active)
                      .map((e) => ({
                        value: e.id,
                        label: `${e.name} (${e.employee_id})`,
                      }))}
                    required
                  />

                  <Field
                    label="Assignment Date"
                    name="assigned_date"
                    type="date"
                    value={form.assigned_date}
                    onChange={change}
                    required
                  />

                  <Field
                    label="Expected Return Date"
                    name="expected_return_date"
                    type="date"
                    value={form.expected_return_date}
                    onChange={change}
                  />

                  <Field
                    label="Notes"
                    name="notes"
                    value={form.notes}
                    onChange={change}
                  />
                </>
              )}

              {/* Maintenance */}
              {modal.type === "maintenance" && (
                <>
                  <SelectField
                    label="Asset"
                    name="asset_id"
                    value={form.asset_id}
                    onChange={change}
                    options={assets
                      .filter((a) => a.status !== "Retired")
                      .map((a) => ({
                        value: a.id,
                        label: `${a.asset_id} - ${a.category}`,
                      }))}
                    required
                  />

                  <Field
                    label="Issue"
                    name="issue"
                    value={form.issue}
                    onChange={change}
                    required
                  />

                  <Field
                    label="Description"
                    name="description"
                    value={form.description}
                    onChange={change}
                  />

                  <Field
                    label="Service Provider"
                    name="service_provider"
                    value={form.service_provider}
                    onChange={change}
                  />

                  <Field
                    label="Estimated Cost"
                    name="cost"
                    type="number"
                    value={form.cost}
                    onChange={change}
                  />

                  <Field
                    label="Start Date"
                    name="start_date"
                    type="date"
                    value={form.start_date}
                    onChange={change}
                    required
                  />

                  <Field
                    label="Notes"
                    name="notes"
                    value={form.notes}
                    onChange={change}
                  />
                </>
              )}

              {/* Return form */}
              {modal.type === "return" && (
                <>
                  <Field label="Asset" name="asset_display"
                    value={modal.record?.asset_code || modal.record?.asset_id || ""}
                    onChange={() => {}} readOnly />
                  <Field label="Actual Return Date" name="actual_return_date"
                    type="date" value={form.actual_return_date}
                    onChange={change} required />
                  <Field label="Return Notes / Condition" name="return_notes"
                    value={form.return_notes} onChange={change} />
                </>
              )}

              {/* Start Maintenance */}
              {modal.type === "maintenanceStart" && (
                <>
                  <Field label="Asset" name="asset_display"
                    value={modal.record?.asset_code || ""}
                    onChange={() => {}} readOnly />
                  <Field label="Start Date" name="start_date" type="date"
                    value={form.start_date} onChange={change} required />
                  <Field label="Estimated Maintenance Cost" name="cost"
                    type="number" value={form.cost} onChange={change} required />
                  <Field label="Maintenance Notes" name="notes"
                    value={form.notes} onChange={change} />
                </>
              )}

              {/* Complete Maintenance */}
              {modal.type === "maintenanceComplete" && (
                <>
                  <Field label="Asset" name="asset_display"
                    value={modal.record?.asset_code || ""}
                    onChange={() => {}} readOnly />
                  <Field label="Completion Date" name="completion_date" type="date"
                    value={form.completion_date} onChange={change} required />
                  <Field label="Final Maintenance Cost" name="cost"
                    type="number" value={form.cost} onChange={change} required />
                  <Field label="Repair / Completion Notes" name="notes"
                    value={form.notes} onChange={change} />
                </>
              )}

              {/* User */}
              {modal.type === "user" && (
                <>
                  <Field
                    label="Username"
                    name="username"
                    value={form.username}
                    onChange={change}
                    required
                  />

                  <Field
                    label="Password"
                    name="password"
                    type="password"
                    value={form.password}
                    onChange={change}
                    required
                  />

                  <SelectField
                    label="Role"
                    name="role"
                    value={form.role || "viewer"}
                    onChange={change}
                    options={["admin", "manager", "viewer"]}
                    required
                  />
                </>
              )}

              <button className="primary-button" type="submit">
                Save
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// =============================
// COMPONENTS
// =============================

function Stat({ title, value }) {
  return (
    <div className="stat">
      <p>{title}</p>
      <h2>{value}</h2>
    </div>
  );
}

function PageHeader({ title, subtitle, button, onClick }) {
  return (
    <div className="page-title">
      <div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>

      {button && (
        <button className="primary-button" onClick={onClick}>
          + {button}
        </button>
      )}
    </div>
  );
}

function Search({ value, setValue }) {
  return (
    <input
      className="search"
      placeholder="Search..."
      value={value}
      onChange={(e) => setValue(e.target.value)}
    />
  );
}

function Status({ value }) {
  const status = value || "Available";

  return (
    <span className={`status ${status.toLowerCase().replaceAll(" ", "-")}`}>
      {status}
    </span>
  );
}

function Actions({ edit, remove }) {
  if (!edit && !remove) return <span>-</span>;
  return (
    <div className="actions">
      {edit && <button onClick={edit}>Edit</button>}
      {remove && <button className="danger" onClick={remove}>Delete</button>}
    </div>
  );
}

function Table({ columns, rows }) {
  return (
    <div className="table-wrapper">
      <table>
        <thead>
          <tr>
            {columns.map((column, i) => (
              <th key={i}>{column}</th>
            ))}
          </tr>
        </thead>

        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="no-data">
                No records found.
              </td>
            </tr>
          ) : (
            rows.map((row, i) => (
              <tr key={i}>
                {row.map((cell, j) => (
                  <td key={j}>{cell}</td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

function Field({
  label,
  name,
  value,
  onChange,
  type = "text",
  required = false,
  readOnly = false,
}) {
  return (
    <label className="field">
      {label}

      <input
        name={name}
        type={type}
        value={type === "file" ? undefined : value || ""}
        onChange={onChange}
        required={required}
        readOnly={readOnly}
      />
    </label>
  );
}

function SelectField({
  label,
  name,
  value,
  onChange,
  options,
  required = false,
}) {
  return (
    <label className="field">
      {label}

      <select
        name={name}
        value={value || ""}
        onChange={onChange}
        required={required}
      >
        <option value="">Select {label}</option>

        {options.map((option, i) => {
          const isObject = typeof option === "object";

          return (
            <option
              key={i}
              value={isObject ? option.value : option}
            >
              {isObject ? option.label : option}
            </option>
          );
        })}
      </select>
    </label>
  );
}

export default App;
