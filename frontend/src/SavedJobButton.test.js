import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import SavedJobButton from "./SavedJobButton";

const job = { id: 7, title: "Frontend Engineer" };

function response(data, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: jest.fn().mockResolvedValue(data),
  };
}

beforeEach(() => {
  localStorage.setItem("access", "applicant-token");
});

afterEach(() => {
  jest.restoreAllMocks();
  localStorage.clear();
});

test("applicant can remove a saved job", async () => {
  window.fetch = jest.fn()
    .mockResolvedValueOnce(response([job]))
    .mockResolvedValueOnce(response(null, 204));

  render(<SavedJobButton jobId={job.id} isApplicant />);

  const removeButton = await screen.findByRole("button", {
    name: "Saved / Unsave",
  });
  fireEvent.click(removeButton);

  await waitFor(() => {
    expect(screen.getByRole("button", { name: "Save Job" })).toBeInTheDocument();
  });
  expect(window.fetch).toHaveBeenLastCalledWith(
    "http://127.0.0.1:8000/api/saved-jobs/7/",
    expect.objectContaining({
      method: "DELETE",
      headers: { Authorization: "Bearer applicant-token" },
    })
  );
});

test("applicant can save a job", async () => {
  window.fetch = jest.fn()
    .mockResolvedValueOnce(response([]))
    .mockResolvedValueOnce(response(job, 201));

  render(<SavedJobButton jobId={job.id} isApplicant />);
  fireEvent.click(await screen.findByRole("button", { name: "Save Job" }));

  await waitFor(() => {
    expect(
      screen.getByRole("button", { name: "Saved / Unsave" })
    ).toBeInTheDocument();
  });
  expect(window.fetch).toHaveBeenLastCalledWith(
    "http://127.0.0.1:8000/api/saved-jobs/",
    expect.objectContaining({
      method: "POST",
      headers: {
        Authorization: "Bearer applicant-token",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ job_id: job.id }),
    })
  );
});

test("refreshes an invalid access token and uses the new token for save requests", async () => {
  localStorage.setItem("access", "Bearer stale-access-token");
  localStorage.setItem("refresh", "refresh-token");
  window.fetch = jest.fn()
    .mockResolvedValueOnce(response({ detail: "Given token is not valid." }, 401))
    .mockResolvedValueOnce(response({ access: "new-access-token" }))
    .mockResolvedValueOnce(response([]))
    .mockResolvedValueOnce(response(job, 201));

  render(<SavedJobButton jobId={job.id} isApplicant />);

  fireEvent.click(await screen.findByRole("button", { name: "Save Job" }));
  expect(
    await screen.findByRole("button", { name: "Saved / Unsave" })
  ).toBeInTheDocument();

  expect(window.fetch).toHaveBeenNthCalledWith(
    1,
    "http://127.0.0.1:8000/api/saved-jobs/",
    expect.objectContaining({
      headers: { Authorization: "Bearer stale-access-token" },
    })
  );
  expect(window.fetch).toHaveBeenNthCalledWith(
    2,
    "http://127.0.0.1:8000/api/token/refresh/",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh: "refresh-token" }),
    }
  );
  expect(window.fetch).toHaveBeenNthCalledWith(
    3,
    "http://127.0.0.1:8000/api/saved-jobs/",
    expect.objectContaining({
      headers: { Authorization: "Bearer new-access-token" },
    })
  );
  expect(window.fetch).toHaveBeenNthCalledWith(
    4,
    "http://127.0.0.1:8000/api/saved-jobs/",
    expect.objectContaining({
      method: "POST",
      headers: {
        Authorization: "Bearer new-access-token",
        "Content-Type": "application/json",
      },
    })
  );
  expect(localStorage.getItem("access")).toBe("new-access-token");
});

test("uses a valid refresh token when the access token is missing", async () => {
  localStorage.removeItem("access");
  localStorage.setItem("refresh", "refresh-token");
  window.fetch = jest.fn()
    .mockResolvedValueOnce(response({ access: "refreshed-access-token" }))
    .mockResolvedValueOnce(response([]));

  render(<SavedJobButton jobId={job.id} isApplicant />);

  expect(await screen.findByRole("button", { name: "Save Job" })).toBeInTheDocument();
  expect(window.fetch).toHaveBeenNthCalledWith(
    1,
    "http://127.0.0.1:8000/api/token/refresh/",
    expect.objectContaining({
      body: JSON.stringify({ refresh: "refresh-token" }),
    })
  );
  expect(window.fetch).toHaveBeenNthCalledWith(
    2,
    "http://127.0.0.1:8000/api/saved-jobs/",
    expect.objectContaining({
      headers: { Authorization: "Bearer refreshed-access-token" },
    })
  );
});

test("clears invalid credentials when refresh is rejected", async () => {
  localStorage.setItem("access", "invalid-access-token");
  localStorage.setItem("refresh", "invalid-refresh-token");
  window.fetch = jest.fn()
    .mockResolvedValueOnce(response({ detail: "Invalid token." }, 401))
    .mockResolvedValueOnce(response({ detail: "Invalid token." }, 401));

  render(<SavedJobButton jobId={job.id} isApplicant />);

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Your session has expired. Please log in again."
  );
  expect(localStorage.getItem("access")).toBeNull();
  expect(localStorage.getItem("refresh")).toBeNull();
});

test("bookmark controls are hidden for non-applicants", () => {
  render(<SavedJobButton jobId={job.id} isApplicant={false} />);

  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});
