import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { API_BASE_URL } from "./api";

function MyApplications() {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState(null);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    const controller = new AbortController();
    const token = localStorage.getItem("access");

    if (!token) {
      localStorage.removeItem("access");
      localStorage.removeItem("refresh");
      setError("Please log in to view your applications.");
      setLoading(false);
      navigate("/login", { replace: true });
      return () => controller.abort();
    }

    async function loadApplications() {
      try {
        const response = await fetch(`${API_BASE_URL}/api/applications/`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });

        if (response.status === 401) {
          localStorage.removeItem("access");
          localStorage.removeItem("refresh");
          navigate("/login", { replace: true });
          return;
        }
        if (!response.ok) {
          throw new Error("Unable to load your applications. Please try again.");
        }

        const data = await response.json();
        if (!Array.isArray(data)) {
          throw new Error("The applications response was invalid.");
        }
        setApplications(data);
      } catch (requestError) {
        if (!controller.signal.aborted) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Unable to load your applications. Please try again."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadApplications();
    return () => controller.abort();
  }, [navigate]);

  const downloadResume = async (application) => {
    const token = localStorage.getItem("access");
    if (!token) {
      localStorage.removeItem("access");
      localStorage.removeItem("refresh");
      navigate("/login", { replace: true });
      return;
    }
    if (!application.resume) {
      setError("No resume was uploaded for this application.");
      return;
    }

    setError("");
    setDownloadingId(application.id);
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/applications/${application.id}/resume/`,
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (response.status === 401) {
        localStorage.removeItem("access");
        localStorage.removeItem("refresh");
        navigate("/login", { replace: true });
        return;
      }
      if (!response.ok) {
        throw new Error("Unable to download this resume. Please try again.");
      }

      const blobUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      const filename = application.resume?.split("/").pop();
      link.href = blobUrl;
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
          : "Unable to download this resume. Please try again."
      );
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <main className="container">
      <h1>My Applications</h1>
      {error && <p role="alert">{error}</p>}
      {loading ? (
        <p role="status">Loading your applications...</p>
      ) : applications.length === 0 && !error ? (
        <p>You have not applied to any jobs yet.</p>
      ) : (
        applications.map((app) => (
          <section className="job-card" key={app.id}>
            <p><strong>Name:</strong> {app.name}</p>
            <p><strong>Email:</strong> {app.email}</p>
            <p><strong>Phone:</strong> {app.phone}</p>
            <p>
              <strong>Resume:</strong>{" "}
              {app.resume ? (
                <button
                  type="button"
                  className="apply-btn"
                  onClick={() => downloadResume(app)}
                  disabled={downloadingId === app.id}
                >
                  {downloadingId === app.id ? "Downloading..." : "Download Resume"}
                </button>
              ) : (
                <span>No resume uploaded</span>
              )}
            </p>
            <p><strong>Cover Letter:</strong> {app.cover_letter}</p>
          </section>
        ))
      )}
      {!loading && (
        <Link to="/">Browse jobs</Link>
      )}
    </main>
  );
}

export default MyApplications;
