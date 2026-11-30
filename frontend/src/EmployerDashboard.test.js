import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import EmployerDashboard from "./EmployerDashboard";

jest.mock("react-router-dom", () => jest.requireActual("react-router"));

const applicant = {
  id: 21,
  name: "Alex Applicant",
  email: "alex@example.com",
  phone: "555-0101",
  cover_letter: "I am interested in this role.",
  resume: "/media/resumes/alex.pdf",
};

const postedJob = {
  id: 7,
  title: "Frontend Engineer",
  company: "Example Co",
  location: "Remote",
  salary: "PKR 100000",
  description: "Build accessible interfaces.",
  job_type: "Remote",
  posted_date: "2026-01-01",
  logo: "",
  applications: [applicant],
};

let originalCreateObjectUrl;
let originalRevokeObjectUrl;

function response(data, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: jest.fn().mockResolvedValue(data),
    blob: jest.fn().mockResolvedValue(new Blob(["resume"])),
  };
}

function renderDashboard() {
  return render(
    <MemoryRouter>
      <EmployerDashboard />
    </MemoryRouter>
  );
}

beforeEach(() => {
  originalCreateObjectUrl = URL.createObjectURL;
  originalRevokeObjectUrl = URL.revokeObjectURL;
  URL.createObjectURL = jest.fn(() => "blob:resume");
  URL.revokeObjectURL = jest.fn();
  localStorage.setItem("access", "employer-token");
  window.confirm = jest.fn(() => true);
  window.scrollTo = jest.fn();
  window.fetch = jest.fn((url) => {
    if (url.endsWith("/api/employer/jobs/")) {
      return Promise.resolve(response([postedJob]));
    }
    return Promise.resolve(response({}));
  });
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
});

test("shows employer-owned jobs and applicant contact details", async () => {
  renderDashboard();

  expect(await screen.findByText("Frontend Engineer")).toBeInTheDocument();
  expect(screen.getByText("Total Jobs").nextElementSibling).toHaveTextContent("1");
  expect(screen.getByText("Active Jobs").nextElementSibling).toHaveTextContent("1");
  expect(screen.getByText("Total Applications").nextElementSibling).toHaveTextContent("1");
  expect(screen.getByText("Total Applicants").nextElementSibling).toHaveTextContent("1");
  expect(screen.getAllByText("Example Co").length).toBeGreaterThan(0);
  expect(document.querySelector(".employer-job-card__metadata")).toHaveTextContent(
    "LocationRemoteSalaryPKR 100000Job typeRemote"
  );
  expect(screen.getByText("PKR 100000")).toBeInTheDocument();
  expect(screen.queryByText("PKR PKR 100000")).not.toBeInTheDocument();
  expect(screen.getByText("Posted").parentElement).toHaveTextContent("Jan 1, 2026");
  expect(screen.getByText("Alex Applicant")).toBeInTheDocument();
  expect(screen.getByText("alex@example.com")).toHaveAttribute(
    "href",
    "mailto:alex@example.com"
  );
  expect(document.querySelector(".employer-applicant")).toHaveTextContent(
    "Phone555-0101"
  );
  expect(screen.getByText(/I am interested in this role\./)).toBeInTheDocument();
  expect(screen.getByText("Received")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Download Resume" })).toBeInTheDocument();
});

test("shows the empty state when a job has no applications", async () => {
  window.fetch.mockImplementation((url) => {
    if (url.endsWith("/api/employer/jobs/")) {
      return Promise.resolve(
        response([{ ...postedJob, applications: [] }])
      );
    }
    return Promise.resolve(response({}));
  });

  renderDashboard();

  expect(await screen.findByText("Frontend Engineer")).toBeInTheDocument();
  expect(screen.getByText("No applications yet")).toBeInTheDocument();
  expect(screen.getByText("Total Applications").nextElementSibling).toHaveTextContent("0");
  expect(screen.getByText("Total Applicants").nextElementSibling).toHaveTextContent("0");
});

test("shows the empty state when the employer has no jobs", async () => {
  window.fetch.mockImplementation((url) => (
    url.endsWith("/api/employer/jobs/")
      ? Promise.resolve(response([]))
      : Promise.resolve(response({}))
  ));

  renderDashboard();

  expect(await screen.findByText("No jobs posted yet")).toBeInTheDocument();
  expect(screen.getByText("Total Jobs").nextElementSibling).toHaveTextContent("0");
  expect(screen.getByText("Active Jobs").nextElementSibling).toHaveTextContent("0");
});

test("downloads an applicant resume through the authenticated owner endpoint", async () => {
  const anchorClick = jest
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => {});
  window.fetch.mockImplementation((url) => {
    if (url.endsWith("/api/employer/jobs/")) {
      return Promise.resolve(response([postedJob]));
    }
    if (url.endsWith(`/api/applications/${applicant.id}/resume/`)) {
      return Promise.resolve(response(null));
    }
    return Promise.resolve(response({}, 404));
  });

  renderDashboard();
  fireEvent.click(await screen.findByRole("button", { name: "Download Resume" }));

  await waitFor(() => {
    expect(window.fetch).toHaveBeenCalledWith(
      expect.stringMatching(
        new RegExp(`/api/applications/${applicant.id}/resume/$`)
      ),
      { headers: { Authorization: "Bearer employer-token" } }
    );
  });
  expect(anchorClick).toHaveBeenCalled();
});

test("employer can create, edit, and delete jobs through authenticated APIs", async () => {
  let currentJobs = [];
  window.fetch.mockImplementation((url, options = {}) => {
    if (url.endsWith("/api/employer/jobs/")) {
      return Promise.resolve(response(currentJobs));
    }
    if (url.endsWith("/api/jobs/") && options.method === "POST") {
      currentJobs = [{ ...postedJob, ...JSON.parse(options.body), applications: [] }];
      return Promise.resolve(response(currentJobs[0], 201));
    }
    if (url.includes("/api/jobs/update/") && options.method === "PUT") {
      currentJobs = currentJobs.map((job) => ({
        ...job,
        ...JSON.parse(options.body),
      }));
      return Promise.resolve(response(currentJobs[0]));
    }
    if (url.includes("/api/jobs/delete/") && options.method === "DELETE") {
      currentJobs = [];
      return Promise.resolve(response({ message: "Job deleted" }));
    }
    return Promise.resolve(response({}, 404));
  });

  renderDashboard();
  expect(await screen.findByText("No jobs posted yet")).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText("Job Title"), {
    target: { value: "New Engineer" },
  });
  fireEvent.change(screen.getByLabelText("Company"), {
    target: { value: "Example Co" },
  });
  fireEvent.change(screen.getByLabelText("Location"), {
    target: { value: "Remote" },
  });
  fireEvent.change(screen.getByLabelText("Salary"), {
    target: { value: "150" },
  });
  fireEvent.change(screen.getByLabelText("Description"), {
    target: { value: "Build software." },
  });
  fireEvent.click(screen.getByRole("button", { name: "Post Job" }));

  expect(await screen.findByText("New Engineer")).toBeInTheDocument();
  expect(window.fetch).toHaveBeenCalledWith(
    expect.stringMatching(/\/api\/jobs\/$/),
    expect.objectContaining({
      method: "POST",
      headers: expect.objectContaining({
        Authorization: "Bearer employer-token",
      }),
    })
  );

  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  fireEvent.change(screen.getByLabelText("Job Title"), {
    target: { value: "Updated Engineer" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
  expect(await screen.findByText("Updated Engineer")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  await waitFor(() => {
    expect(screen.getByText("No jobs posted yet")).toBeInTheDocument();
  });
  expect(window.fetch).toHaveBeenCalledWith(
    expect.stringMatching(/\/api\/jobs\/delete\/\d+\/$/),
    expect.objectContaining({
      method: "DELETE",
      headers: { Authorization: "Bearer employer-token" },
    })
  );
});
