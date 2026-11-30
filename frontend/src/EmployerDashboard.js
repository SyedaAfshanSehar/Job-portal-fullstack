import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { API_BASE_URL } from "./api";
import "./employer-dashboard.css";

const emptyForm = {
  title: "",
  company: "",
  location: "",
  salary: "",
  description: "",
  job_type: "Remote",
  logo: "",
};

function formatPostingDate(date) {
  if (!date) {
    return "Date unavailable";
  }

  const parsedDate = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsedDate.getTime())) {
    return "Date unavailable";
  }

  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(parsedDate);
}

function formatSalary(salary) {
  const amount = String(salary ?? "").trim().replace(/^PKR\s*/i, "");
  return amount ? `PKR ${amount}` : "Not specified";
}

function EmployerDashboard() {
  const [jobs, setJobs] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();

  const applications = jobs.flatMap((job) =>
    Array.isArray(job.applications) ? job.applications : []
  );
  const applicants = new Set(
    applications.map((application) => {
      if (application.user) {
        return `user:${application.user}`;
      }
      if (application.email) {
        return `email:${application.email.trim().toLowerCase()}`;
      }
      return `application:${application.id}`;
    })
  );

  const getAccessToken = useCallback(() => localStorage.getItem("access"), []);

  const expireSession = useCallback(() => {
    localStorage.removeItem("access");
    localStorage.removeItem("refresh");
    navigate("/login", { replace: true });
  }, [navigate]);

  const loadJobs = useCallback(async (signal) => {
    const token = getAccessToken();
    if (!token) {
      expireSession();
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/employer/jobs/`, {
        headers: { Authorization: `Bearer ${token}` },
        signal,
      });

      if (response.status === 401) {
        expireSession();
        return;
      }
      if (response.status === 403) {
        throw new Error("Employer dashboard access is restricted to staff users.");
      }
      if (!response.ok) {
        throw new Error("Unable to load your jobs. Please try again.");
      }

      const data = await response.json();
      if (!Array.isArray(data)) {
        throw new Error("The employer jobs response was invalid.");
      }
      setJobs(data);
    } catch (requestError) {
      if (!signal?.aborted) {
        setError(
          requestError instanceof Error
            ? requestError.message
            : "Unable to load your jobs. Please try again."
        );
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, [expireSession, getAccessToken]);

  useEffect(() => {
    const controller = new AbortController();
    loadJobs(controller.signal);
    return () => controller.abort();
  }, [loadJobs]);

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
  };

  const updateForm = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const saveJob = async (event) => {
    event.preventDefault();
    const token = getAccessToken();
    if (!token) {
      expireSession();
      return;
    }

    setError("");
    setSaving(true);
    try {
      const response = await fetch(
        editingId
          ? `${API_BASE_URL}/api/jobs/update/${editingId}/`
          : `${API_BASE_URL}/api/jobs/`,
        {
          method: editingId ? "PUT" : "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(form),
        }
      );

      if (response.status === 401) {
        expireSession();
        return;
      }
      if (response.status === 403 || response.status === 404) {
        throw new Error("You are not allowed to manage this job.");
      }
      if (!response.ok) {
        throw new Error("Unable to save this job. Check the form and try again.");
      }

      resetForm();
      await loadJobs();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to save this job. Please try again."
      );
    } finally {
      setSaving(false);
    }
  };

  const editJob = (job) => {
    setEditingId(job.id);
    setForm({
      title: job.title,
      company: job.company,
      location: job.location,
      salary: job.salary,
      description: job.description,
      job_type: job.job_type,
      logo: job.logo || "",
    });
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const deleteJob = async (jobId) => {
    if (!window.confirm("Delete this job and its applications?")) {
      return;
    }
    const token = getAccessToken();
    if (!token) {
      expireSession();
      return;
    }

    setError("");
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/jobs/delete/${jobId}/`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      if (response.status === 401) {
        expireSession();
        return;
      }
      if (response.status === 403 || response.status === 404) {
        throw new Error("You are not allowed to delete this job.");
      }
      if (!response.ok) {
        throw new Error("Unable to delete this job. Please try again.");
      }

      setJobs((current) => current.filter((job) => job.id !== jobId));
      if (editingId === jobId) {
        resetForm();
      }
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to delete this job. Please try again."
      );
    }
  };

  const downloadResume = async (application) => {
    const token = getAccessToken();
    if (!token) {
      expireSession();
      return;
    }
    if (!application.resume) {
      setError("This applicant did not upload a resume.");
      return;
    }

    setError("");
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/applications/${application.id}/resume/`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (response.status === 401) {
        expireSession();
        return;
      }
      if (!response.ok) {
        throw new Error("Unable to download this resume.");
      }

      const blobUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = blobUrl;
      const filename = application.resume.split("/").pop();
      link.download = filename
        ? decodeURIComponent(filename)
        : `application-${application.id}-resume`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to download this resume."
      );
    }
  };

  return (
    <main className="employer-dashboard">
      <header className="employer-dashboard__header">
        <div>
          <p className="employer-dashboard__eyebrow">EMPLOYER WORKSPACE</p>
          <h1>Employer Dashboard</h1>
          <p>Manage your job listings and review applicants.</p>
        </div>
      </header>

      {error && <p className="employer-dashboard__error" role="alert">{error}</p>}

      <section className="employer-dashboard__summary" aria-label="Dashboard summary">
        <article className="employer-summary-card">
          <span className="employer-summary-card__label">Total Jobs</span>
          <strong className="employer-summary-card__value">{jobs.length}</strong>
          <span className="employer-summary-card__note">Your job listings</span>
        </article>
        <article className="employer-summary-card employer-summary-card--active">
          <span className="employer-summary-card__label">Active Jobs</span>
          <strong className="employer-summary-card__value">{jobs.length}</strong>
          <span className="employer-summary-card__note">Currently listed</span>
        </article>
        <article className="employer-summary-card">
          <span className="employer-summary-card__label">Total Applications</span>
          <strong className="employer-summary-card__value">{applications.length}</strong>
          <span className="employer-summary-card__note">Received for your jobs</span>
        </article>
        <article className="employer-summary-card">
          <span className="employer-summary-card__label">Total Applicants</span>
          <strong className="employer-summary-card__value">{applicants.size}</strong>
          <span className="employer-summary-card__note">Unique applicants</span>
        </article>
      </section>

      <section className="employer-dashboard__form-panel" aria-labelledby="job-form-title">
        <div className="employer-section-heading">
          <div>
            <p className="employer-dashboard__eyebrow">
              {editingId ? "UPDATE LISTING" : "GROW YOUR TEAM"}
            </p>
            <h2 id="job-form-title">{editingId ? "Edit Job" : "Add New Job"}</h2>
          </div>
          <span className="employer-section-heading__hint">
            {editingId ? "Changes update your published listing." : "Share an opportunity with qualified candidates."}
          </span>
        </div>
        <form className="employer-dashboard__form" onSubmit={saveJob}>
          <label>
            Job Title
            <input name="title" value={form.title} onChange={updateForm} required maxLength={200} />
          </label>
          <label>
            Company
            <input name="company" value={form.company} onChange={updateForm} required maxLength={200} />
          </label>
          <label>
            Location
            <input name="location" value={form.location} onChange={updateForm} required maxLength={100} />
          </label>
          <label>
            Salary
            <input name="salary" value={form.salary} onChange={updateForm} required maxLength={100} />
          </label>
          <label>
            Company Logo URL
            <input name="logo" type="url" value={form.logo} onChange={updateForm} />
          </label>
          <label>
            Job Type
            <select name="job_type" value={form.job_type} onChange={updateForm}>
              <option value="Remote">Remote</option>
              <option value="Hybrid">Hybrid</option>
              <option value="Onsite">Onsite</option>
            </select>
          </label>
          <label className="employer-dashboard__form-wide">
            Description
            <textarea name="description" value={form.description} onChange={updateForm} required />
          </label>
          <div className="employer-dashboard__form-actions employer-dashboard__form-wide">
            <button type="submit" className="apply-btn" disabled={saving}>
              {saving ? "Saving..." : editingId ? "Save Changes" : "Post Job"}
            </button>
            {editingId && (
              <button type="button" className="edit-btn" onClick={resetForm}>
                Cancel Edit
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="employer-dashboard__list" aria-labelledby="employer-jobs-title">
        <div className="employer-section-heading employer-section-heading--list">
          <div>
            <p className="employer-dashboard__eyebrow">LISTINGS &amp; CANDIDATES</p>
            <h2 id="employer-jobs-title">Your Jobs</h2>
          </div>
          {!loading && jobs.length > 0 && (
            <span className="employer-job-count">
              {jobs.length} {jobs.length === 1 ? "job" : "jobs"}
            </span>
          )}
        </div>
        {loading && <p role="status">Loading your jobs...</p>}
        {!loading && jobs.length === 0 && !error && (
          <div className="employer-empty-state">
            <span className="employer-empty-state__icon" aria-hidden="true">+</span>
            <h3>No jobs posted yet</h3>
            <p>Your listings and applications will appear here after you post your first job.</p>
          </div>
        )}

        {jobs.map((job) => (
          <article className="employer-job-card" key={job.id}>
            <div className="employer-job-card__heading">
              <div className="employer-job-card__identity">
                {job.logo ? (
                <img className="employer-job-card__logo" src={job.logo} alt="" />
                ) : (
                <span className="employer-job-card__logo employer-job-card__logo--placeholder" aria-hidden="true">
                  {job.company?.charAt(0)?.toUpperCase() || "J"}
                </span>
                )}
                <div>
                <h3>{job.title}</h3>
                <p className="employer-job-card__company">{job.company}</p>
                </div>
              </div>
              <div className="employer-job-card__actions">
                <button type="button" className="employer-action-button employer-action-button--edit" onClick={() => editJob(job)}>
                Edit
                </button>
                <button type="button" className="employer-action-button employer-action-button--delete" onClick={() => deleteJob(job.id)}>
                Delete
                </button>
              </div>
            </div>

            <div className="employer-job-card__metadata">
              <span><strong>Location</strong>{job.location}</span>
              <span><strong>Salary</strong>{formatSalary(job.salary)}</span>
              <span><strong>Job type</strong>{job.job_type}</span>
              <span><strong>Posted</strong>{formatPostingDate(job.posted_date)}</span>
            </div>

            {job.description && (
              <p className="employer-job-card__description">{job.description}</p>
            )}
            <div className="employer-applications-heading">
              <div>
                <h4>Applications</h4>
                <span>{Array.isArray(job.applications) ? job.applications.length : 0} received</span>
              </div>
            </div>
            {!Array.isArray(job.applications) || job.applications.length === 0 ? (
              <div className="employer-empty-state employer-empty-state--applications">
                <h5>No applications yet</h5>
                <p>Applicants will appear here when they apply to this job.</p>
              </div>
            ) : (
              <div className="employer-applicants">
                {job.applications.map((application) => (
                <section className="employer-applicant" key={application.id}>
                  <div className="employer-applicant__heading">
                    <div>
                      <h5>{application.name}</h5>
                      <span className="employer-applicant__status">Received</span>
                    </div>
                  </div>
                  <p><strong>Email</strong><a href={`mailto:${application.email}`}>{application.email}</a></p>
                  <p><strong>Phone</strong>{application.phone}</p>
                  <div className="employer-applicant__cover-letter">
                    <strong>Cover letter</strong>
                    <p>{application.cover_letter || "No cover letter provided."}</p>
                  </div>
                    {application.resume ? (
                      <button
                        type="button"
                        className="apply-btn"
                        onClick={() => downloadResume(application)}
                      >
                        Download Resume
                      </button>
                    ) : (
                      <p>No resume uploaded.</p>
                    )}
                  </section>
                ))}
              </div>
            )}
          </article>
        ))}
      </section>
    </main>
  );
}

export default EmployerDashboard;
