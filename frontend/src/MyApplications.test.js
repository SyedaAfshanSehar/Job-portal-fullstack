import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import MyApplications from "./MyApplications";

jest.mock("react-router-dom", () => jest.requireActual("react-router"));

const applications = [
  {
    id: 12,
    name: "Jordan Candidate",
    email: "jordan@example.com",
    phone: "555-0123",
    resume: "/media/resumes/jordan.pdf",
    cover_letter: "I am interested in this role.",
  },
];
let originalCreateObjectUrl;
let originalRevokeObjectUrl;

function response(data, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: jest.fn().mockResolvedValue(data),
    blob: jest.fn().mockResolvedValue(new Blob(["resume contents"])),
  };
}

function renderApplications() {
  return render(
    <MemoryRouter initialEntries={["/applications"]}>
      <Routes>
        <Route path="/applications" element={<MyApplications />} />
        <Route path="/login" element={<h1>Login Page</h1>} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  originalCreateObjectUrl = URL.createObjectURL;
  originalRevokeObjectUrl = URL.revokeObjectURL;
  localStorage.setItem("access", "applicant-access-token");
  localStorage.setItem("refresh", "applicant-refresh-token");
});

afterEach(() => {
  jest.restoreAllMocks();
  if (originalCreateObjectUrl) {
    URL.createObjectURL = originalCreateObjectUrl;
  } else {
    delete URL.createObjectURL;
  }
  if (originalRevokeObjectUrl) {
    URL.revokeObjectURL = originalRevokeObjectUrl;
  } else {
    delete URL.revokeObjectURL;
  }
  localStorage.clear();
});

test("loads application details using the access token", async () => {
  window.fetch = jest.fn().mockResolvedValue(response(applications));

  renderApplications();

  expect(await screen.findByText("Jordan Candidate")).toBeInTheDocument();
  expect(screen.getByText("jordan@example.com")).toBeInTheDocument();
  expect(screen.getByText("555-0123")).toBeInTheDocument();
  expect(screen.getByText("I am interested in this role.")).toBeInTheDocument();
  expect(window.fetch).toHaveBeenCalledWith(
    "http://127.0.0.1:8000/api/applications/",
    expect.objectContaining({
      headers: { Authorization: "Bearer applicant-access-token" },
      signal: expect.any(AbortSignal),
    })
  );
});

test("downloads a resume through the authenticated resume endpoint", async () => {
  window.fetch = jest.fn()
    .mockResolvedValueOnce(response(applications))
    .mockResolvedValueOnce(response(null));
  URL.createObjectURL = jest.fn(() => "blob:resume");
  URL.revokeObjectURL = jest.fn();
  const clickLink = jest
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => {});

  renderApplications();
  fireEvent.click(await screen.findByRole("button", { name: "Download Resume" }));

  await waitFor(() => {
    expect(window.fetch).toHaveBeenLastCalledWith(
      "http://127.0.0.1:8000/api/applications/12/resume/",
      { headers: { Authorization: "Bearer applicant-access-token" } }
    );
  });
  expect(clickLink).toHaveBeenCalled();
});

test("clears an expired session and redirects to login", async () => {
  window.fetch = jest.fn().mockResolvedValue(response({ detail: "Invalid token." }, 401));

  renderApplications();

  expect(await screen.findByRole("heading", { name: "Login Page" })).toBeInTheDocument();
  expect(localStorage.getItem("access")).toBeNull();
  expect(localStorage.getItem("refresh")).toBeNull();
});

test("redirects to login when the access token is missing", async () => {
  localStorage.removeItem("access");
  window.fetch = jest.fn();

  renderApplications();

  expect(await screen.findByRole("heading", { name: "Login Page" })).toBeInTheDocument();
  expect(window.fetch).not.toHaveBeenCalled();
});

test("shows a useful error when applications cannot be loaded", async () => {
  window.fetch = jest.fn().mockRejectedValue(new TypeError("Network unavailable"));

  renderApplications();

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Network unavailable"
  );
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});
