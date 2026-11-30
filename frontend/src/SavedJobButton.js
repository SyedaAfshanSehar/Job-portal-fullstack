import { useEffect, useState } from "react";
import { API_BASE_URL } from "./api";

function getStoredToken(key) {
  return (localStorage.getItem(key) || "")
    .trim()
    .replace(/^Bearer\s+/i, "");
}

function clearStoredTokens() {
  localStorage.removeItem("access");
  localStorage.removeItem("refresh");
}

async function refreshAccessToken() {
  const refresh = getStoredToken("refresh");
  if (!refresh) {
    clearStoredTokens();
    throw new Error("Your session has expired. Please log in again.");
  }

  const response = await fetch(`${API_BASE_URL}/api/token/refresh/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh }),
  });
  if (!response.ok) {
    clearStoredTokens();
    throw new Error("Your session has expired. Please log in again.");
  }

  const data = await response.json();
  const access = typeof data.access === "string"
    ? data.access.trim().replace(/^Bearer\s+/i, "")
    : "";
  if (!access) {
    clearStoredTokens();
    throw new Error("Unable to refresh your session. Please log in again.");
  }

  localStorage.setItem("access", access);
  if (typeof data.refresh === "string" && data.refresh.trim()) {
    localStorage.setItem(
      "refresh",
      data.refresh.trim().replace(/^Bearer\s+/i, "")
    );
  }
  return access;
}

async function fetchWithAccessToken(url, options = {}) {
  let access = getStoredToken("access");
  if (!access) {
    access = await refreshAccessToken();
  }

  const sendRequest = (token) => fetch(url, {
    ...options,
    headers: {
      ...options.headers,
      Authorization: `Bearer ${token}`,
    },
  });

  let response = await sendRequest(access);
  if (response.status !== 401) {
    return response;
  }

  access = await refreshAccessToken();
  response = await sendRequest(access);
  if (response.status === 401) {
    clearStoredTokens();
    throw new Error("Your session has expired. Please log in again.");
  }
  return response;
}

async function getResponseError(response, fallback) {
  try {
    const data = await response.json();
    return data.detail || fallback;
  } catch {
    return fallback;
  }
}

function SavedJobButton({ jobId, isApplicant }) {
  const [isSaved, setIsSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isApplicant) {
      setLoading(false);
      return undefined;
    }

    setLoading(true);
    setError("");
    const controller = new AbortController();
    async function checkSavedStatus() {
      try {
        const response = await fetchWithAccessToken(
          `${API_BASE_URL}/api/saved-jobs/`,
          { signal: controller.signal }
        );
        const data = await response.json();
        if (!response.ok) {
          throw new Error(
            data.detail || "Unable to check saved jobs. Please try again."
          );
        }
        if (!Array.isArray(data)) {
          throw new Error("The saved jobs response was invalid.");
        }
        setIsSaved(data.some((job) => job.id === jobId));
      } catch (requestError) {
        if (!controller.signal.aborted) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Unable to check saved jobs."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    checkSavedStatus();
    return () => controller.abort();
  }, [isApplicant, jobId]);

  const toggleSavedJob = async () => {
    setError("");
    setLoading(true);
    try {
      const response = await fetchWithAccessToken(
        isSaved
          ? `${API_BASE_URL}/api/saved-jobs/${jobId}/`
          : `${API_BASE_URL}/api/saved-jobs/`,
        {
          method: isSaved ? "DELETE" : "POST",
          headers: {
            ...(isSaved ? {} : { "Content-Type": "application/json" }),
          },
          ...(!isSaved && { body: JSON.stringify({ job_id: jobId }) }),
        }
      );
      if (!response.ok) {
        throw new Error(
          await getResponseError(response, "Unable to update saved jobs.")
        );
      }
      setIsSaved(!isSaved);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to update saved jobs."
      );
    } finally {
      setLoading(false);
    }
  };

  if (!isApplicant) {
    return null;
  }

  return (
    <div className="saved-job-control">
      <button
        type="button"
        className="apply-btn saved-job-control__button"
        onClick={toggleSavedJob}
        disabled={loading}
        aria-pressed={isSaved}
      >
        {loading ? "Loading saved status..." : isSaved ? "Saved / Unsave" : "Save Job"}
      </button>
      {error && <p className="saved-job-control__error" role="alert">{error}</p>}
    </div>
  );
}

export default SavedJobButton;
