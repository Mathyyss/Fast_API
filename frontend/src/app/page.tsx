
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

const navigation = [
  "Overview",
  "Pipelines",
  "Deployments",
  "Builds",
  "Environments",
];

type Workflow = {
  id: number;
  name: string;
  state: string;
};

type GitHubRun = {
  id: number;
  name: string | null;
  workflow_id: number;
  head_branch: string;
  head_sha: string;
  status: string;
  conclusion: string | null;
  html_url: string;
  created_at: string;
  updated_at: string;
  run_started_at: string | null;
};


type JobStep = {
  name: string;
  status: string;
  conclusion: string | null;
  number: number;
  started_at: string | null;
  completed_at: string | null;
};

type WorkflowJob = {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  started_at: string | null;
  completed_at: string | null;
  html_url: string;
  steps: JobStep[];
};

type Pipeline = {
  id: number;
  name: string;
  branch: string;
  commit: string;
  status: "Success" | "Running" | "Failed" | "Pending";
  duration: string;
  time: string;
  url: string;
  createdAt: Date;
  startedAt: Date | null;
  updatedAt: Date;
};

function formatDuration(start: Date | null, end: Date) {
  if (!start) return "—";

  const seconds = Math.max(
    0,
    Math.floor((end.getTime() - start.getTime()) / 1000)
  );

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;

  return `${minutes}m ${remainingSeconds.toString().padStart(2, "0")}s`;
}

function formatRelativeTime(date: Date) {
  const seconds = Math.floor((date.getTime() - Date.now()) / 1000);
  const formatter = new Intl.RelativeTimeFormat("en", {
    numeric: "auto",
  });

  if (Math.abs(seconds) < 60) {
    return formatter.format(seconds, "second");
  }

  if (Math.abs(seconds) < 3600) {
    return formatter.format(Math.round(seconds / 60), "minute");
  }

  if (Math.abs(seconds) < 86400) {
    return formatter.format(Math.round(seconds / 3600), "hour");
  }

  return formatter.format(Math.round(seconds / 86400), "day");
}

function mapStatus(run: GitHubRun): Pipeline["status"] {
  if (run.status === "in_progress" || run.status === "queued") {
    return "Running";
  }

  if (run.conclusion === "success") {
    return "Success";
  }

  if (
    ["failure", "cancelled", "timed_out", "action_required"].includes(
      run.conclusion || ""
    )
  ) {
    return "Failed";
  }

  return "Pending";
}

export default function Home() {
  const [active, setActive] = useState("Overview");
  const [filter, setFilter] = useState("All");
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [selectedRun, setSelectedRun] = useState<Pipeline | null>(null);
  const [jobs, setJobs] = useState<WorkflowJob[]>([]);
  const [jobsLoading, setJobsLoading] = useState(false);
  const [jobsError, setJobsError] = useState<string | null>(null);


  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const [runsResponse, workflowsResponse] = await Promise.all([
        fetch(`${API_URL}/api/github/runs`, { cache: "no-store" }),
        fetch(`${API_URL}/api/github/workflows`, { cache: "no-store" }),
      ]);

      if (!runsResponse.ok) {
        throw new Error(`GitHub runs API error (${runsResponse.status})`);
      }

      if (!workflowsResponse.ok) {
        throw new Error(
          `GitHub workflows API error (${workflowsResponse.status})`
        );
      }

      const runsData = await runsResponse.json();
      const workflowsData = await workflowsResponse.json();

      const workflowList: Workflow[] = workflowsData.workflows || [];
      const workflowMap = new Map(
        workflowList.map((workflow) => [workflow.id, workflow.name])
      );

      const mappedPipelines: Pipeline[] = (
        runsData.workflow_runs || []
      ).map((run: GitHubRun) => {
        const createdAt = new Date(run.created_at);
        const updatedAt = new Date(run.updated_at);
        const startedAt = run.run_started_at
          ? new Date(run.run_started_at)
          : null;

        return {
          id: run.id,
          name:
            workflowMap.get(run.workflow_id) ||
            run.name ||
            "GitHub Actions workflow",
          branch: run.head_branch || "unknown",
          commit: run.head_sha?.slice(0, 7) || "—",
          status: mapStatus(run),
          duration: formatDuration(
            startedAt,
            run.status === "completed" ? updatedAt : new Date()
          ),
          time: formatRelativeTime(createdAt),
          url: run.html_url,
          createdAt,
          startedAt,
          updatedAt,
        };
      });

      setWorkflows(workflowList);
      setPipelines(mappedPipelines);
      setLastUpdated(new Date());
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to connect to ReleaseFlow API."
      );
    } finally {
      setLoading(false);
    }
  }, []);


const openRunDetails = async (run: Pipeline) => {
  setSelectedRun(run);
  setJobs([]);
  setJobsLoading(true);
  setJobsError(null);

  try {
    const response = await fetch(
      `${API_URL}/api/github/runs/${run.id}/jobs`,
      { cache: "no-store" }
    );

    if (!response.ok) {
      throw new Error(`Unable to load jobs (${response.status})`);
    }

    const data = await response.json();
    setJobs(data.jobs || []);
  } catch (err) {
    setJobsError(
      err instanceof Error ? err.message : "Unable to load pipeline details."
    );
  } finally {
    setJobsLoading(false);
  }
};


  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const filtered = useMemo(
    () =>
      pipelines.filter(
        (pipeline) => filter === "All" || pipeline.status === filter
      ),
    [pipelines, filter]
  );

  const successfulRuns = pipelines.filter(
    (pipeline) => pipeline.status === "Success"
  ).length;

  const failedRuns = pipelines.filter(
    (pipeline) => pipeline.status === "Failed"
  ).length;

  const runningRuns = pipelines.filter(
    (pipeline) => pipeline.status === "Running"
  ).length;

  const completedRuns = successfulRuns + failedRuns;

  const successRate =
    completedRuns > 0
      ? Math.round((successfulRuns / completedRuns) * 1000) / 10
      : 0;

  const completedDurations = pipelines
    .filter(
      (pipeline) =>
        pipeline.status === "Success" ||
        pipeline.status === "Failed"
    )
    .map((pipeline) => {
      if (!pipeline.startedAt) return null;

      return Math.max(
        0,
        Math.floor(
          (pipeline.updatedAt.getTime() -
            pipeline.startedAt.getTime()) /
            1000
        )
      );
    })
    .filter((duration): duration is number => duration !== null);

  const averageDuration =
    completedDurations.length > 0
      ? completedDurations.reduce((sum, duration) => sum + duration, 0) /
        completedDurations.length
      : null;

  const averageDurationLabel =
    averageDuration === null
      ? "—"
      : formatDuration(
          new Date(0),
          new Date(averageDuration * 1000)
        );

  const lastSevenDays = Array.from({ length: 7 }, (_, index) => {
  const date = new Date(0);
  date.setUTCFullYear(2026, 11, 14 - (6 - index));
  date.setUTCHours(0, 0, 0, 0);

  const dayRuns = pipelines.filter((pipeline) => {
    const runDate = new Date(pipeline.createdAt);
    return (
      runDate.getUTCFullYear() === date.getUTCFullYear() &&
      runDate.getUTCMonth() === date.getUTCMonth() &&
      runDate.getUTCDate() === date.getUTCDate()
    );
  });

  return {
    label: date.toLocaleDateString("en", {
      weekday: "short",
      timeZone: "UTC",
    }),
    success: dayRuns.filter((run) => run.status === "Success").length,
    failed: dayRuns.filter((run) => run.status === "Failed").length,
  };
  });

  const maxDailyRuns = Math.max(
    1,
    ...lastSevenDays.map((day) => day.success + day.failed)
  );

  const stats = [
    {
      label: "Recent runs",
      value: pipelines.length.toString(),
      detail: "Last 20 executions",
      icon: "↗",
    },
    {
      label: "Success rate",
      value: `${successRate}%`,
      detail: `${successfulRuns} successful runs`,
      icon: "✓",
    },
    {
      label: "Avg. duration",
      value: averageDurationLabel,
      detail: `${completedDurations.length} completed runs`,
      icon: "◷",
    },
    {
      label: "Failed runs",
      value: failedRuns.toString().padStart(2, "0"),
      detail: `${runningRuns} currently running`,
      icon: "!",
    },
  ];

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">R</div>
          <span>
            release<span className="brand-light">flow</span>
          </span>
        </div>

        <div className="workspace-label">WORKSPACE</div>
        <div className="workspace">
          <div className="workspace-avatar">F</div>
          <div>
            <strong>Fast API</strong>
            <small>Personal workspace</small>
          </div>
          <span className="chevron">⌄</span>
        </div>

        <div className="nav-label">PLATFORM</div>
        <nav>
          {navigation.map((item, index) => (
            <button
              key={item}
              onClick={() => setActive(item)}
              className={`nav-item ${active === item ? "active" : ""}`}
            >
              <span className="nav-icon">
                {["◫", "⇄", "⇧", "▧", "◎"][index]}
              </span>
              {item}
              {item === "Pipelines" && (
                <span className="nav-count">{workflows.length}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="nav-label tools-label">DEVELOPMENT</div>
        <button
          className="nav-item"
          onClick={() => setActive("Repositories")}
        >
          <span className="nav-icon">⌘</span> Repositories
        </button>
        <button className="nav-item" onClick={() => setActive("Settings")}>
          <span className="nav-icon">⚙</span> Settings
        </button>

        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-icon">?</div>
            <strong>Need help?</strong>
            <p>Explore the documentation to get started.</p>
            <button onClick={() => setActive("Documentation")}>
              View documentation ↗
            </button>
          </div>
          <div className="profile">
            <div className="profile-avatar">M</div>
            <div>
              <strong>Developer</strong>
              <small>Administrator</small>
            </div>
            <span className="chevron">•••</span>
          </div>
        </div>
      </aside>

      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumbs">
            <span>Workspace</span>
            <span className="crumb-separator">/</span>
            <strong>{active}</strong>
          </div>
          <div className="top-actions">
            <span className="connection">
              <i />
              {error ? "Connection error" : loading ? "Connecting..." : "GitHub connected"}
            </span>
            <button className="icon-button" aria-label="Notifications">
              ♧
            </button>
            <div className="top-avatar">M</div>
          </div>
        </header>

        <div className="content">
          <div className="page-heading">
            <div>
              <div className="eyebrow">MONITORING CENTER</div>
              <h1>{active}</h1>
              <p>
                Monitor your delivery workflows and deployment activity.
              </p>
            </div>
            <button
              className="primary-button"
              onClick={() => setActive("Pipelines")}
            >
              <span>＋</span> View pipelines
            </button>
          </div>

          <div className="project-banner">
            <div className="project-symbol">F</div>
            <div className="project-info">
              <strong>Fast_API</strong>
              <span>Mathyyss / Fast_API <b>·</b> GitHub repository</span>
            </div>
            <div className="branch-pill">
              <span>⑂</span> main
            </div>
            <div className="repo-status">
              <i /> {error ? "Disconnected" : loading ? "Checking..." : "Connected"}
            </div>
          </div>

          {error && (
            <div className="panel" style={{ padding: "20px", marginBottom: "24px" }}>
              <strong>Unable to load GitHub data</strong>
              <p>{error}</p>
              <button className="secondary-button" onClick={fetchData}>
                Retry
              </button>
            </div>
          )}

          <div className="section-heading">
            <div>
              <h2>Pipeline overview</h2>
              <p>
                {loading
                  ? "Loading GitHub Actions data..."
                  : "Based on your latest GitHub Actions executions."}
              </p>
            </div>
            <button className="period-button" onClick={fetchData}>
              ↻ Refresh
            </button>
          </div>

          <div className="stats-grid">
            {stats.map((stat) => (
              <article className="stat-card" key={stat.label}>
                <div className="stat-top">
                  <span>{stat.label}</span>
                  <span className="stat-icon">{stat.icon}</span>
                </div>
                <div className="stat-value">
                  {loading ? "—" : stat.value}
                </div>
                <div className="stat-detail">{stat.detail}</div>
              </article>
            ))}
          </div>

          <div className="middle-grid">
            <article className="panel activity-panel">
              <div className="panel-heading">
                <div>
                  <h2>Pipeline activity</h2>
                  <p>Successful and failed runs over the last 7 days.</p>
                </div>
                <span className="live-label">
                  <i /> LIVE
                </span>
              </div>

              <div className="chart">
                <div className="chart-y-labels">
                  <span>{maxDailyRuns}</span>
                  <span>{Math.ceil(maxDailyRuns * 0.75)}</span>
                  <span>{Math.ceil(maxDailyRuns * 0.5)}</span>
                  <span>{Math.ceil(maxDailyRuns * 0.25)}</span>
                  <span>0</span>
                </div>
                <div className="chart-main">
                  <div className="chart-grid">
                    {[0, 1, 2, 3, 4].map((n) => (
                      <div key={n} />
                    ))}
                  </div>
                  <div className="bars">
                    {lastSevenDays.map((day) => {
                      const successHeight =
                        (day.success / maxDailyRuns) * 100;
                      const failedHeight =
                        (day.failed / maxDailyRuns) * 100;

                      return (
                        <div className="bar-group" key={day.label}>
                          <div
                            className="bar success-bar"
                            title={`${day.success} successful`}
                            style={{ height: `${successHeight}%` }}
                          />
                          <div
                            className="bar failure-bar"
                            title={`${day.failed} failed`}
                            style={{ height: `${failedHeight}%` }}
                          />
                        </div>
                      );
                    })}
                  </div>
                  <div className="chart-x-labels">
                    {lastSevenDays.map((day) => (
                      <span key={day.label}>{day.label}</span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="chart-legend">
                <span>
                  <i className="legend-success" /> Successful
                </span>
                <span>
                  <i className="legend-failed" /> Failed
                </span>
              </div>
            </article>

            <article className="panel success-panel">
              <div className="panel-heading">
                <div>
                  <h2>Success rate</h2>
                  <p>Recent pipeline reliability</p>
                </div>
                <span className="muted-badge">Last 20 runs</span>
              </div>

              <div className="donut-wrap">
                <div
                  className="donut"
                  style={{
                    background: `conic-gradient(#27c98b ${successRate}%, #f06b75 ${successRate}% ${
                      completedRuns > 0 ? 100 : 0
                    }%, #293344 0)`,
                  }}
                >
                  <div>
                    <strong>{loading ? "—" : `${successRate}%`}</strong>
                    <span>Success rate</span>
                  </div>
                </div>
              </div>

              <div className="success-legend">
                <div>
                  <span>
                    <i className="legend-success" /> Successful runs
                  </span>
                  <strong>{loading ? "—" : successfulRuns}</strong>
                </div>
                <div>
                  <span>
                    <i className="legend-failed" /> Failed runs
                  </span>
                  <strong>{loading ? "—" : failedRuns}</strong>
                </div>
              </div>
            </article>
          </div>
          

{selectedRun && (
  <article className="panel" style={{ padding: "24px", marginBottom: "24px" }}>
    <div className="panel-heading">
      <div>
        <div className="eyebrow">PIPELINE DETAILS</div>
        <h2>{selectedRun.name}</h2>
        <p>
          {selectedRun.branch} · {selectedRun.commit} · {selectedRun.time}
        </p>
      </div>

      <div style={{ display: "flex", gap: "10px" }}>
        <a
          className="secondary-button"
          href={selectedRun.url}
          target="_blank"
          rel="noopener noreferrer"
        >
          Open on GitHub ↗
        </a>
        <button
          className="secondary-button"
          onClick={() => setSelectedRun(null)}
        >
          Close
        </button>
      </div>
    </div>

    {jobsLoading && <p>Loading jobs...</p>}

    {jobsError && (
      <p style={{ color: "#f06b75" }}>{jobsError}</p>
    )}

    {!jobsLoading && !jobsError && jobs.length === 0 && (
      <p>No jobs found for this execution.</p>
    )}

    {!jobsLoading && jobs.map((job) => (
      <div
        key={job.id}
        style={{
          border: "1px solid #293344",
          borderRadius: "10px",
          padding: "18px",
          marginTop: "16px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: "12px",
            flexWrap: "wrap",
          }}
        >
          <strong>{job.name}</strong>

          <span className={`status status-${
            job.conclusion === "success"
              ? "success"
              : job.status === "in_progress"
                ? "running"
                : job.conclusion
                  ? "failed"
                  : "pending"
          }`}>
            <i />
            {job.conclusion || job.status}
          </span>
        </div>

        <div style={{ marginTop: "18px" }}>
          {job.steps?.map((step) => (
            <div
              key={step.number}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "12px",
                padding: "12px 0",
                borderBottom: "1px solid #293344",
              }}
            >
              <div>
                <div style={{ fontSize: "13px" }}>
                  {step.number}. {step.name}
                </div>
                <small style={{ color: "#8995a8" }}>
                  {step.conclusion || step.status}
                </small>
              </div>

              <span style={{ fontSize: "12px", color: "#8995a8" }}>
                {step.started_at && step.completed_at
                  ? formatDuration(
                      new Date(step.started_at),
                      new Date(step.completed_at)
                    )
                  : "—"}
              </span>
            </div>
          ))}
        </div>
      </div>
    ))}
  </article>
)}

          <article className="panel pipelines-panel">
            <div className="panel-heading pipeline-heading">
              <div>
                <h2>Recent pipeline runs</h2>
                <p>Latest executions across your GitHub workflows.</p>
              </div>
              <button className="secondary-button" onClick={fetchData}>
                ↻ Refresh runs
              </button>
            </div>

            <div className="filters">
              {["All", "Success", "Running", "Failed", "Pending"].map(
                (item) => (
                  <button
                    key={item}
                    onClick={() => setFilter(item)}
                    className={filter === item ? "filter-active" : ""}
                  >
                    {item}
                  </button>
                )
              )}
            </div>

            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>PIPELINE</th>
                    <th>BRANCH</th>
                    <th>COMMIT</th>
                    <th>STATUS</th>
                    <th>DURATION</th>
                    <th>TRIGGERED</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="empty-row">
                        Loading GitHub Actions runs...
                      </td>
                    </tr>
                  ) : (
                    <>
                      {filtered.map((pipeline) => (
                        <tr key={pipeline.id}>
                          <td>
                            
                          <button
                            className="pipeline-name"
                            onClick={() => openRunDetails(pipeline)}
                            style={{
                              background: "none",
                              border: "none",
                              padding: 0,
                              cursor: "pointer",
                              font: "inherit",
                            }}
                          >
                            {pipeline.name} →
                          </button>

                          </td>
                          <td>
                            <span className="branch-cell">
                              ⑂ {pipeline.branch}
                            </span>
                          </td>
                          <td>
                            <code>{pipeline.commit}</code>
                          </td>
                          <td>
                            <span
                              className={`status status-${pipeline.status.toLowerCase()}`}
                            >
                              <i />
                              {pipeline.status}
                            </span>
                          </td>
                          <td>{pipeline.duration}</td>
                          <td className="time-cell">{pipeline.time}</td>
                        </tr>
                      ))}

                      {filtered.length === 0 && (
                        <tr>
                          <td colSpan={6} className="empty-row">
                            No pipeline runs found.
                          </td>
                        </tr>
                      )}
                    </>
                  )}
                </tbody>
              </table>
            </div>

            <div className="table-footer">
              Showing {loading ? "—" : filtered.length} of{" "}
              {loading ? "—" : pipelines.length} recent runs
              <span>
                {lastUpdated
                  ? `Updated ${formatRelativeTime(lastUpdated)}`
                  : "Waiting for data"}
              </span>
            </div>
          </article>

          <footer>
            ReleaseFlow <span>·</span> Deployment visibility for modern
            engineering teams <span className="footer-version">v0.1.0</span>
          </footer>
        </div>
      </section>
    </main>
  );
}
