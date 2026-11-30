import Signup from "./Signup";
import Login from "./Login";
import "./App.css";
import { useCallback, useEffect, useState } from "react";
import {
  Routes,
  Route,
  Link,
  useLocation,
  useNavigate,
} from "react-router-dom";
import JobDetails from "./JobDetails";
import ProtectedRoute from "./ProtectedRoute";
import Profile from "./Profile";
import MyApplications from "./MyApplications";
import EmployerDashboard from "./EmployerDashboard";
import SavedJobs from "./SavedJobs";
import SavedJobButton from "./SavedJobButton";
import { API_BASE_URL } from "./api";


function formatJobSalary(salary) {
  const amount = String(salary ?? "").trim().replace(/^(?:PKR\s*)+/i, "");
  return amount ? `PKR ${amount}` : "Not specified";
}



function App() {
  const currentRoute = useLocation();
  const navigate = useNavigate();
  const [jobs, setJobs] = useState([]);
  const [search, setSearch] = useState("");
  const [title, setTitle] = useState("");
const [company, setCompany] = useState("");
const [location, setLocation] = useState("");
const [salary, setSalary] = useState("");
const [description, setDescription] = useState("");
const [jobType, setJobType] = useState("Remote");
const [logo, setLogo] = useState("");
const [editingId, setEditingId] = useState(null);
const [isStaff, setIsStaff] = useState(false);
const [currentUserId, setCurrentUserId] = useState(null);
const [isAuthenticated, setIsAuthenticated] = useState(
  Boolean(localStorage.getItem("access"))
);
const [apiError, setApiError] = useState("");

const resetJobForm = useCallback(() => {
  setEditingId(null);
  setTitle("");
  setCompany("");
  setLocation("");
  setSalary("");
  setDescription("");
  setJobType("Remote");
  setLogo("");
}, []);

const logout = () => {
  localStorage.removeItem("access");
  localStorage.removeItem("refresh");
  setIsAuthenticated(false);
  setIsStaff(false);
  setCurrentUserId(null);
  resetJobForm();
  alert("Logged Out Successfully!");
  navigate("/login");
};
  useEffect(() => {
    fetch(`${API_BASE_URL}/api/jobs/`)
      .then((response) => response.json())
      .then((data) => setJobs(data));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
  const accessToken = localStorage.getItem("access");
    setIsAuthenticated(Boolean(accessToken));
    setIsStaff(false);
    setCurrentUserId(null);

    if (!accessToken) {
      resetJobForm();
      return () => controller.abort();
    }

    fetch(`${API_BASE_URL}/api/profile/`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: controller.signal,
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!controller.signal.aborted) {
          setIsStaff(data?.is_staff === true);
          setCurrentUserId(data?.id ?? null);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setIsStaff(false);
          setCurrentUserId(null);
        }
      });

    return () => controller.abort();
  }, [currentRoute.pathname, resetJobForm]);
  const addJob = async () => {
    setApiError("");
    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${localStorage.getItem("access") || ""}`,
    };

    if (editingId) {

  const updatedJob = {
  title,
  company,
  location,
  salary,
  description,
  job_type: jobType,
  logo,
};

  const response = await fetch(
    `${API_BASE_URL}/api/jobs/update/${editingId}/`,
    {
      method: "PUT",
      headers,
      body: JSON.stringify(updatedJob),
    }
  );

  if (!response.ok) {
    setApiError("Unable to update this job. Your account may not have permission.");
    return;
  }
  const data = await response.json();

  setJobs(
    jobs.map((job) =>
      job.id === editingId ? data : job
    )
  );

  resetJobForm();

  return;
}
  const newJob = {
  title,
  company,
  location,
  salary,
  description,
  job_type: jobType,
  logo,
};

  const response = await fetch(
  `${API_BASE_URL}/api/jobs/`,
  {
  method: "POST",
  headers,
  body: JSON.stringify(newJob),
  }
);

if (!response.ok) {
  setApiError("Unable to create this job. Your account may not have permission.");
  return;
}

const data = await response.json();
setJobs([...jobs, data]);

resetJobForm();
};
const deleteJob = async (id) => {

  const confirmDelete = window.confirm(
    "Are you sure you want to delete this job?"
  );

  if (!confirmDelete) {
    return;
  }

  setApiError("");
  const response = await fetch(
    `${API_BASE_URL}/api/jobs/delete/${id}/`,
    {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${localStorage.getItem("access") || ""}`,
      },
    }
  );

  if (!response.ok) {
    setApiError("Unable to delete this job. Your account may not have permission.");
    return;
  }
  setJobs(jobs.filter((job) => job.id !== id));
};

const editJob = (job) => {

  setEditingId(job.id);

  setTitle(job.title);
  setCompany(job.company);
  setLocation(job.location);
  setSalary(job.salary);
  setDescription(job.description);
  setJobType(job.job_type);
  setLogo(job.logo);
  setApiError("");
};
return (
  <Routes>

    <Route
  path="/"
  element={
        <>
    
<div className="navbar">
  <div className="logo">
     JobPortal
  </div>

  <div className="nav-links">
    <a href="/">Home</a>
    <a href="/">Jobs</a>
    <a href="/">Contact</a>

    {isAuthenticated ? (
      <>
        {!isStaff && <Link to="/saved-jobs">Saved Jobs</Link>}
        {isStaff && <Link to="/employer/dashboard">Employer Dashboard</Link>}
        <button onClick={logout} className="apply-btn">
          Logout
        </button>
      </>
    ) : (
      <>
        <Link to="/login">Login</Link>
        <Link to="/signup">Sign Up</Link>
      </>
    )}
  </div>
</div>
    <div className="container">
      <div className="hero">
  <h1>Find Your Dream Job Today</h1>

  <p>
    Discover the latest remote and onsite opportunities from top companies.
    Start your career with confidence.
  </p>

  <a className="hero-btn" href="#latest-jobs">
    Explore Jobs
  </a>
</div>
<div className="stats">

  <div className="stat-card">
    <h2>500+</h2>
    <p>Jobs Available</p>
  </div>

  <div className="stat-card">
    <h2>100+</h2>
    <p>Companies</p>
  </div>

  <div className="stat-card">
    <h2>1000+</h2>
    <p>Applications</p>
  </div>

</div>
      <section
        id="latest-jobs"
        className="latest-jobs"
        aria-labelledby="latest-jobs-heading"
      >
      <h1 className="heading" id="latest-jobs-heading">Latest Jobs</h1>
      {isStaff && <div className="job-card">
  <h2>{editingId ? "Edit Job" : "Add New Job"}</h2>

  <input
    type="text"
    placeholder="Job Title"
    className="search-box"
    value={title}
    onChange={(e) => setTitle(e.target.value)}
  />

  <input
  type="text"
  placeholder="Company Logo URL"
  className="search-box"
  value={logo}
  onChange={(e) => setLogo(e.target.value)}
/>

<input
    type="text"
    placeholder="Company"
    className="search-box"
    value={company}
    onChange={(e) => setCompany(e.target.value)}
  />

  <input
    type="text"
    placeholder="Location"
    className="search-box"
    value={location}
    onChange={(e) => setLocation(e.target.value)}
  />

  <input
    type="text"
    placeholder="Salary"
    className="search-box"
    value={salary}
    onChange={(e) => setSalary(e.target.value)}
  />

  <textarea
    placeholder="Description"
    className="search-box"
    value={description}
    onChange={(e) => setDescription(e.target.value)}
  />

  <select
  className="search-box"
  value={jobType}
  onChange={(e) => setJobType(e.target.value)}
>
  <option value="Remote">Remote</option>
  <option value="Hybrid">Hybrid</option>
  <option value="Onsite">Onsite</option>
</select>

 <button className="apply-btn" onClick={addJob}>
  {editingId ? "Update Job" : "Add Job"}
</button>
  {editingId && (
    <button
      type="button"
      className="edit-btn"
      onClick={resetJobForm}
    >
      Cancel Edit
    </button>
  )}
</div>}
      {apiError && <p role="alert">{apiError}</p>}
      <input
  type="text"
  placeholder="Search jobs..."
  className="search-box"
  onChange={(e) => setSearch(e.target.value)}
/>

<div className="jobs-grid">
      {jobs
  .filter((job) =>
          job.title &&

    job.title.toLowerCase().includes(search.toLowerCase())
  )
  .map((job) => (
        <div className="job-card" key={job.id}>

          <div style={{ display: "flex", alignItems: "center", gap: "15px" }}>
    {job.logo && (
      <img
        src={job.logo}
        alt="Company Logo"
        style={{
          width: "60px",
          height: "60px",
          objectFit: "contain",
          borderRadius: "8px",
        }}
      />
    )}

    <h2>{job.title}</h2>
  </div>

  
  <p>🏢 <strong>Company:</strong> {job.company}</p>

<p>📍 <strong>Location:</strong> {job.location}</p>

<p>💰 <strong>Salary:</strong> {formatJobSalary(job.salary)}</p>

<p>🏠 <strong>Job Type:</strong> {job.job_type}</p>

<p>📅 <strong>Posted:</strong> {job.posted_date}</p>

          <p>{job.description}</p>

          <Link to={`/job/${job.id}`}>
  <button className="apply-btn">
    Apply Now
  </button>
</Link>
          <Link to={`/job/${job.id}`}>
  <button className="apply-btn">
    View Details
  </button>
</Link>
          <SavedJobButton
            jobId={job.id}
  isApplicant={isAuthenticated && !isStaff}
          />
          
          {isStaff && job.owner === currentUserId && <button
 className="edit-btn"
  onClick={() => editJob(job)}
>
  Edit
          </button>}
          
          {isStaff && job.owner === currentUserId && <button
  className="delete-btn"
  onClick={() => deleteJob(job.id)}
>
  Delete
          </button>}
        </div>
      ))}
    </div>
    </section>
    </div>
    </>

      }
    />

    <Route
  path="/job/:id"
  element={<JobDetails />}
/>

<Route
  path="/signup"
  element={<Signup />}
/>

<Route
  path="/login"
  element={<Login />}
/>
<Route
  path="/profile"
  element={
    <ProtectedRoute>
      <Profile />
    </ProtectedRoute>
  }
/>

<Route
  path="/applications"
  element={
    <ProtectedRoute>
      <MyApplications />
    </ProtectedRoute>
  }
/>
<Route
  path="/saved-jobs"
  element={
    <ProtectedRoute>
      <SavedJobs />
    </ProtectedRoute>
  }
/>
<Route
  path="/employer/dashboard"
  element={
    <ProtectedRoute>
      <EmployerDashboard />
    </ProtectedRoute>
  }
/>

</Routes>
);
}
export default App;