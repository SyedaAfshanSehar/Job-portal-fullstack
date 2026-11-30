import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import SavedJobs from "./SavedJobs";

jest.mock("react-router-dom", () => jest.requireActual("react-router"));

const jobs = [
  {
    id: 7,
    title: "Frontend Engineer",
    company: "Example",
    location: "Remote",
    salary: "100",
    job_type: "Remote",
    logo: "",
  },
];

function response(data, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: jest.fn().mockResolvedValue(data),
  };
}

function renderSavedJobs() {
  return render(
    <MemoryRouter>
      <SavedJobs />
    </MemoryRouter>
  );
}

beforeEach(() => {
  localStorage.setItem("access", "applicant-token");
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  localStorage.clear();
});

test("shows saved jobs and lets applicants remove them", async () => {
  window.fetch = jest.fn()
    .mockResolvedValueOnce(response(jobs))
    .mockResolvedValueOnce(response(null, 204));

  renderSavedJobs();

  expect(await screen.findByRole("heading", {
    name: "Frontend Engineer",
  })).toBeInTheDocument();
  expect(window.fetch).toHaveBeenCalledWith(
    "http://127.0.0.1:8000/api/saved-jobs/",
    expect.objectContaining({
      headers: { Authorization: "Bearer applicant-token" },
      signal: expect.any(AbortSignal),
    })
  );
  expect(screen.getByRole("link", { name: "View job details" })).toHaveAttribute(
    "href",
    "/job/7"
  );

  fireEvent.click(screen.getByRole("button", { name: "Remove" }));

  await waitFor(() => {
    expect(screen.getByRole("heading", { name: "No saved jobs yet" })).toBeInTheDocument();
  });
  expect(window.fetch).toHaveBeenLastCalledWith(
    "http://127.0.0.1:8000/api/saved-jobs/7/",
    expect.objectContaining({
      method: "DELETE",
      headers: { Authorization: "Bearer applicant-token" },
    })
  );
});

test("shows a clear empty state when there are no saved jobs", async () => {
  window.fetch = jest.fn().mockResolvedValue(response([]));

  renderSavedJobs();

  expect(
    await screen.findByRole("heading", { name: "No saved jobs yet" })
  ).toBeInTheDocument();
  expect(screen.getByText(/save interesting roles/i)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Explore open jobs" })).toHaveAttribute(
    "href",
    "/"
  );
});

test("shows a clear message when the account is not an applicant", async () => {
  window.fetch = jest.fn().mockResolvedValue(
    response({ detail: "Only applicants can manage saved jobs." }, 403)
  );

  renderSavedJobs();

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Only applicants can manage saved jobs."
  );
});

test("shows an error and exits loading when the request fails", async () => {
  window.fetch = jest.fn().mockRejectedValue(new TypeError("Failed to fetch"));

  renderSavedJobs();

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Unable to connect to the server. Please try again."
  );
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

test("shows an error when the saved jobs response is not an array", async () => {
  window.fetch = jest.fn().mockResolvedValue(response({ results: jobs }));

  renderSavedJobs();

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "The saved jobs response was invalid."
  );
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

test("exits loading with a useful message when the request times out", async () => {
  jest.useFakeTimers();
  window.fetch = jest.fn((url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => reject(new Error("Request aborted")));
  }));

  renderSavedJobs();
  await act(async () => {
    jest.advanceTimersByTime(15000);
    await Promise.resolve();
  });

  expect(screen.getByRole("alert")).toHaveTextContent(
    "Loading saved jobs timed out. Please try again."
  );
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  jest.useRealTimers();
});

test("shows an authentication error when no access token is available", async () => {
  localStorage.removeItem("access");
  window.fetch = jest.fn();

  renderSavedJobs();

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Log in to view your saved jobs."
  );
  expect(window.fetch).not.toHaveBeenCalled();
});
