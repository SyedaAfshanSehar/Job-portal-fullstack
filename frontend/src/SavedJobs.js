import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { API_BASE_URL } from "./api";
import "./saved-jobs.css";

function SavedJobs() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [removingId, setRemovingId] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const token = localStorage.getItem("access");
    let timedOut = false;

    if (!token) {
      setError("Log in to view your saved jobs.");
      setLoading(false);
      return () => controller.abort();
    }

    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 15000);

    async function loadSavedJobs() {
      try {
        const response = await fetch(`${API_BASE_URL}/api/saved-jobs/`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });

        let data;
        try {
          data = await response.json();
        } catch {
          if (!response.ok) {
            throw new Error(
              `Unable to load your saved jobs (HTTP ${response.status}).`
            );
          }
          throw new Error("The saved jobs response was not valid JSON.");
        }

        if (!response.ok) {
          throw new Error(
            response.status === 401
              ? "Your session has expired. Please log in again."
              : data.detail || "Unable to load your saved jobs."
          );
        }
        if (!Array.isArray(data)) {
          throw new Error("The saved jobs response was invalid.");
        }
        setJobs(data);
      } catch (requestError) {
        if (timedOut) {
          setError("Loading saved jobs timed out. Please try again.");
        } else if (!controller.signal.aborted) {
          setError(
            requestError instanceof Error
              ? requestError.message === "Failed to fetch"
                ? "Unable to connect to the server. Please try again."
                : requestError.message
              : "Unable to load your saved jobs. Please try again."
          );
        }
      } finally {
        window.clearTimeout(timeoutId);
        if (!controller.signal.aborted || timedOut) {
          setLoading(false);
        }
      }
    }

    loadSavedJobs();
    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, []);

  const removeSavedJob = async (jobId) => {
    const token = localStorage.getItem("access");
    if (!token) {
      setError("Log in to manage saved jobs.");
      return;
    }

    setError("");
    setRemovingId(jobId);
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/saved-jobs/${jobId}/`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.detail || "Unable to remove this saved job.");
      }
      setJobs((currentJobs) => currentJobs.filter((job) => job.id !== jobId));
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to remove this saved job."
      );
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <main className="saved-jobs">
      <header className="saved-jobs__header">
        <div>
          <p className="saved-jobs__eyebrow">YOUR CAREER SHORTLIST</p>
          <h1>Saved Jobs</h1>
          <p>Keep track of opportunities you want to explore.</p>
        </div>
        <Link className="saved-jobs__back-link" to="/">
          Browse jobs
        </Link>
      </header>

      {error && <p className="saved-jobs__error" role="alert">{error}</p>}
      {loading ? (
        <p className="saved-jobs__message" role="status">Loading saved jobs...</p>
      ) : jobs.length === 0 && !error ? (
        <section className="saved-jobs__empty" aria-labelledby="saved-jobs-empty-title">
          <h2 id="saved-jobs-empty-title">No saved jobs yet</h2>
          <p>Save interesting roles and they will be collected here.</p>
          <Link className="saved-jobs__browse-button" to="/">
            Explore open jobs
          </Link>
        </section>
      ) : (
        <section className="saved-jobs__list" aria-label="Your saved jobs">
          {jobs.map((job) => (
            <article className="saved-job-card" key={job.id}>
              {job.logo && (
                <img
                  className="saved-job-card__logo"
                  src={job.logo}
                  alt={`${job.company} logo`}
                />
              )}
              <div className="saved-job-card__content">
                <h2>{job.title}</h2>
                <p>{job.company} · {job.location}</p>
                <p>{job.job_type} · PKR {job.salary}</p>
                <Link to={`/job/${job.id}`}>View job details</Link>
              </div>
              <button
                type="button"
                className="saved-job-card__remove"
                onClick={() => removeSavedJob(job.id)}
                disabled={removingId === job.id}
              >
                {removingId === job.id ? "Removing..." : "Remove"}
              </button>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}

export default SavedJobs;
