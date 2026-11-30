import { useLanguage } from "../context/LanguageContext";
import { useEffect, useMemo, useState } from "react";
import dayjs from "dayjs";
import { Link } from "react-router-dom";
import { TOOLS_CATALOG } from "../data/toolsCatalog";
import { getToolStepGroups } from "../data/toolNavigation";
import { API_ORIGIN, apiRequest } from "../api/client";
import { useAuth } from "../context/AuthContext";
import {
  buildToolProgressList,
  calculateMentorReviewProgress,
  calculateToolProgress,
  getToolForProjectType
} from "../utils/toolProgress";

const STATUS_LABELS = {
  draft: "Draft",
  submitted: "Submitted",
  needs_corrections: "Needs corrections",
  validated: "Validated"
};

function getTimestampValue(value) {
  if (!value) return 0;
  if (typeof value?.toDate === "function") return value.toDate().getTime();
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.valueOf() : 0;
}

function formatDateLabel(value) {
  const timestamp = getTimestampValue(value);
  return timestamp ? dayjs(timestamp).format("DD MMM YYYY") : "No recent update";
}

function averagePercent(values = []) {
  const validValues = values.filter((value) => Number.isFinite(value));
  if (validValues.length === 0) return 0;
  return Math.round(validValues.reduce((sum, value) => sum + value, 0) / validValues.length);
}

function formatProjectStatus(status) {
  return STATUS_LABELS[status] || "Draft";
}

function resolveMediaUrl(url) {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith("/")) return `${API_ORIGIN}${url}`;
  return url;
}

function getCorrectionStatus(review) {
  if (!review?.reviewedAt) return null;
  return review.correctionStatus || (review.corrected || review.verified ? "yes" : "no");
}

function getCorrectionLabel(review) {
  const status = getCorrectionStatus(review);
  if (status === "yes") return "Yes";
  if (status === "no") return "No";
  return "Pending";
}

function getVisibleProgressLabel(progress) {
  if (!progress) return "0% mentor reviewed";
  return `${progress.reviewedPercent || 0}% mentor reviewed`;
}

function getProjectTool(project) {
  return getToolForProjectType(project?.type);
}

function getProjectProgress(project) {
  const tool = getProjectTool(project);
  if (!tool) {
    return {
      toolKey: null,
      toolTitle: project?.title || "Project",
      percent: 0,
      answeredCount: 0,
      totalCount: 0,
      reviewedCount: 0,
      reviewedPercent: 0,
      status: "Not reviewed"
    };
  }

  const answerProgress = calculateToolProgress(tool, project.forms || {}, { projectType: project.type });
  const mentorReview = project?.mentorToolReviews?.[tool.key] || null;
  const reviewProgress = calculateMentorReviewProgress(tool, project.forms || {}, mentorReview, { projectType: project.type });

  return {
    toolKey: tool.key,
    toolTitle: tool.title,
    answerPercent: answerProgress.percent,
    answerStatus: answerProgress.status,
    answeredCount: answerProgress.answeredCount,
    totalCount: answerProgress.totalCount,
    reviewedCount: reviewProgress.reviewedCount,
    reviewedPercent: reviewProgress.percent,
    yesCount: reviewProgress.yesCount,
    noCount: reviewProgress.noCount,
    hasMentorCorrection: reviewProgress.reviewedCount > 0,
    percent: reviewProgress.percent,
    status: reviewProgress.status
  };
}

function getProjectLastOpen(project) {
  const tool = getProjectTool(project);
  if (tool && project?.toolActivity?.[tool.key]?.lastOpenedAt) {
    return project.toolActivity[tool.key].lastOpenedAt;
  }
  return project?.updatedAt || null;
}

function getLatestProject(projects = []) {
  return [...projects].sort((a, b) => getTimestampValue(b.updatedAt) - getTimestampValue(a.updatedAt))[0] || null;
}

export default function ToolsPage() {
  const { t } = useLanguage();
  const { token, profile, firebaseUser } = useAuth();
  const [projects, setProjects] = useState([]);
  const [groups, setGroups] = useState([]);
  const [mentorRequests, setMentorRequests] = useState([]);
  const [error, setError] = useState("");
  const [mentorMessage, setMentorMessage] = useState("");
  const [activeToolKey, setActiveToolKey] = useState(TOOLS_CATALOG[0]?.key || null);
  const [selectedEntrepreneurId, setSelectedEntrepreneurId] = useState(null);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const [deletionReason, setDeletionReason] = useState("");
  const [lessonTitle, setLessonTitle] = useState("");
  const [lessonDescription, setLessonDescription] = useState("");
  const [lessonFile, setLessonFile] = useState(null);

  async function loadData() {
    if (!token) return;

    try {
      setError("");

      if (profile?.role === "mentor") {
        const [projectsRes, groupsRes, requestsRes] = await Promise.all([
          apiRequest("/projects/my", { token }),
          apiRequest("/groups/my", { token }),
          apiRequest("/projects/deletion-requests/my", { token })
        ]);

        setProjects(projectsRes.projects || []);
        setGroups(groupsRes.groups || []);
        setMentorRequests(requestsRes.requests || []);
        return;
      }

      if (profile?.role === "entrepreneur") {
        const [projectsRes, groupsRes] = await Promise.all([
          apiRequest("/projects/my", { token }),
          apiRequest("/groups/my", { token })
        ]);
        setProjects(projectsRes.projects || []);
        setGroups(groupsRes.groups || []);
      } else {
        setProjects([]);
        setGroups([]);
      }

      setMentorRequests([]);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadData();
  }, [token, profile?.role]);

  const progressMap = useMemo(() => {
    return buildToolProgressList({
      uid: firebaseUser?.uid,
      projects: profile?.role === "entrepreneur" ? projects : []
    }).reduce((acc, item) => {
      acc[item.toolKey] = item;
      return acc;
    }, {});
  }, [firebaseUser?.uid, profile?.role, projects]);

  const toolBrowser = useMemo(() => {
    return TOOLS_CATALOG.map((tool) => ({
      tool,
      steps: getToolStepGroups(tool),
      progress: progressMap[tool.key] || {
        percent: 0,
        reviewedPercent: 0,
        reviewedCount: 0,
        hasMentorCorrection: false,
        answeredCount: 0,
        totalCount: tool.questions.length,
        status: "Not reviewed"
      }
    }));
  }, [progressMap]);

  useEffect(() => {
    if (!toolBrowser.some(({ tool }) => tool.key === activeToolKey)) {
      setActiveToolKey(toolBrowser[0]?.tool.key || null);
    }
  }, [activeToolKey, toolBrowser]);

  const activeToolEntry = useMemo(() => {
    return toolBrowser.find(({ tool }) => tool.key === activeToolKey) || toolBrowser[0] || null;
  }, [activeToolKey, toolBrowser]);

  const toolStats = useMemo(() => {
    const started = toolBrowser.filter(({ progress }) => progress.percent > 0).length;
    const completed = toolBrowser.filter(({ progress }) => progress.percent >= 100).length;
    const totalAnswers = toolBrowser.reduce((sum, { progress }) => sum + progress.answeredCount, 0);

    return {
      total: toolBrowser.length,
      started,
      completed,
      totalAnswers
    };
  }, [toolBrowser]);

  const mentorEntrepreneurs = useMemo(() => {
    if (profile?.role !== "mentor") return [];

    const summaryMap = new Map();

    groups.forEach((group) => {
      (group.members || []).forEach((member) => {
        if (!member.userId) return;
        const existing = summaryMap.get(member.userId) || {
          id: member.userId,
          name: member.user?.name || "Entrepreneur",
          email: member.user?.email || "",
          projects: [],
          groupMemberships: []
        };

        if (!existing.groupMemberships.some((item) => item.id === group.id)) {
          existing.groupMemberships.push({
            id: group.id,
            title: group.title
          });
        }

        if (!existing.name && member.user?.name) existing.name = member.user.name;
        if (!existing.email && member.user?.email) existing.email = member.user.email;
        summaryMap.set(member.userId, existing);
      });
    });

    projects.forEach((project) => {
      if (!project.entrepreneurId) return;
      const existing = summaryMap.get(project.entrepreneurId) || {
        id: project.entrepreneurId,
        name: project.entrepreneurName || project.entrepreneurProfile?.name || "Entrepreneur",
        email: project.entrepreneurEmail || project.entrepreneurProfile?.email || "",
        projects: [],
        groupMemberships: []
      };

      existing.name = existing.name || project.entrepreneurName || project.entrepreneurProfile?.name || "Entrepreneur";
      existing.email = existing.email || project.entrepreneurEmail || project.entrepreneurProfile?.email || "";
      existing.projects.push(project);
      summaryMap.set(project.entrepreneurId, existing);
    });

    return [...summaryMap.values()]
      .map((entry) => {
        const projectSummaries = entry.projects.map((project) => {
          const progress = getProjectProgress(project);
          const tool = getProjectTool(project);

          return {
            project,
            progress,
            review: tool ? project.mentorToolReviews?.[tool.key] || null : null
          };
        });
        const latestProject = getLatestProject(entry.projects);
        const latestProjectTool = getProjectTool(latestProject);

        return {
          ...entry,
          projectSummaries,
          avgProgress: averagePercent(projectSummaries.map((item) => item.progress.percent)),
          feedbackCount: entry.projects.reduce((sum, project) => sum + (project.feedback || []).length, 0),
          validatedCount: entry.projects.filter((project) => project.status === "validated").length,
          needsCorrectionsCount: entry.projects.filter((project) => project.status === "needs_corrections").length,
          latestProject,
          latestProjectTool,
          latestReview: latestProjectTool ? latestProject?.mentorToolReviews?.[latestProjectTool.key] || null : null
        };
      })
      .sort((a, b) => {
        const latestDiff = getTimestampValue(b.latestProject?.updatedAt) - getTimestampValue(a.latestProject?.updatedAt);
        if (latestDiff !== 0) return latestDiff;
        return b.avgProgress - a.avgProgress;
      });
  }, [groups, profile?.role, projects]);

  const mentorGroupSummaries = useMemo(() => {
    if (profile?.role !== "mentor") return [];

    const entrepreneurMap = new Map(mentorEntrepreneurs.map((item) => [item.id, item]));

    return groups
      .map((group) => {
        const members = (group.members || []).map((member) => ({
          id: member.userId,
          name: member.user?.name || "Entrepreneur",
          email: member.user?.email || "",
          joinedAt: member.joinedAt
        }));
        const relatedEntrepreneurs = members
          .map((member) => entrepreneurMap.get(member.id))
          .filter(Boolean);
        const memberProjects = relatedEntrepreneurs.flatMap((entrepreneur) => entrepreneur.projects);
        const latestActivity = getLatestProject(memberProjects)?.updatedAt
          || [...members].sort((a, b) => getTimestampValue(b.joinedAt) - getTimestampValue(a.joinedAt))[0]?.joinedAt
          || null;

        return {
          ...group,
          members,
          memberCount: group.memberCount || members.length,
          relatedEntrepreneurs,
          projectCount: memberProjects.length,
          activeMembers: relatedEntrepreneurs.filter((entrepreneur) => entrepreneur.avgProgress > 0).length,
          avgProgress: averagePercent(relatedEntrepreneurs.map((entrepreneur) => entrepreneur.avgProgress)),
          validatedProjects: memberProjects.filter((project) => project.status === "validated").length,
          latestActivity
        };
      })
      .sort((a, b) => getTimestampValue(b.latestActivity) - getTimestampValue(a.latestActivity));
  }, [groups, mentorEntrepreneurs, profile?.role]);

  const mentorStats = useMemo(() => {
    if (profile?.role !== "mentor") return null;

    return {
      entrepreneurCount: mentorEntrepreneurs.length,
      groupCount: mentorGroupSummaries.length,
      averageProgress: averagePercent(mentorEntrepreneurs.map((item) => item.avgProgress)),
      needsCorrectionsCount: projects.filter((project) => project.status === "needs_corrections").length
    };
  }, [mentorEntrepreneurs, mentorGroupSummaries.length, profile?.role, projects]);

  const mentorRequestsByEntrepreneur = useMemo(() => {
    return mentorRequests.reduce((acc, request) => {
      const current = acc[request.entrepreneurId];
      if (!current || getTimestampValue(request.updatedAt || request.createdAt) > getTimestampValue(current.updatedAt || current.createdAt)) {
        acc[request.entrepreneurId] = request;
      }
      return acc;
    }, {});
  }, [mentorRequests]);

  const mentorProjectRows = useMemo(() => {
    return mentorEntrepreneurs.flatMap((entrepreneur) => {
      if (!entrepreneur.projects.length) {
        return [{
          key: `${entrepreneur.id}-no-project`,
          entrepreneur,
          project: null,
          progress: { percent: 0, answeredCount: 0, totalCount: 0 },
          review: null,
          lastOpen: null
        }];
      }

      return entrepreneur.projects
        .map((project) => {
          const tool = getProjectTool(project);
          return {
            key: `${entrepreneur.id}-${project.id}`,
            entrepreneur,
            project,
            progress: getProjectProgress(project),
            review: tool ? project.mentorToolReviews?.[tool.key] || null : null,
            lastOpen: getProjectLastOpen(project)
          };
        })
        .sort((left, right) => getTimestampValue(right.lastOpen || right.project?.updatedAt) - getTimestampValue(left.lastOpen || left.project?.updatedAt));
    });
  }, [mentorEntrepreneurs]);

  const selectedEntrepreneur = useMemo(() => {
    return mentorEntrepreneurs.find((entrepreneur) => entrepreneur.id === selectedEntrepreneurId) || mentorEntrepreneurs[0] || null;
  }, [mentorEntrepreneurs, selectedEntrepreneurId]);

  const selectedGroup = useMemo(() => {
    return groups.find((group) => group.id === selectedGroupId) || groups[0] || null;
  }, [groups, selectedGroupId]);

  const selectedProject = useMemo(() => {
    if (!selectedEntrepreneur) return null;
    return selectedEntrepreneur.projects.find((project) => project.id === selectedProjectId)
      || selectedEntrepreneur.latestProject
      || selectedEntrepreneur.projects[0]
      || null;
  }, [selectedEntrepreneur, selectedProjectId]);

  const selectedProjectTool = useMemo(() => getProjectTool(selectedProject), [selectedProject]);
  const selectedProjectProgress = useMemo(() => (selectedProject ? getProjectProgress(selectedProject) : null), [selectedProject]);
  const selectedProjectReview = useMemo(() => {
    if (!selectedProject || !selectedProjectTool) return null;
    return selectedProject.mentorToolReviews?.[selectedProjectTool.key] || null;
  }, [selectedProject, selectedProjectTool]);
  const selectedDeletionRequest = selectedEntrepreneur ? mentorRequestsByEntrepreneur[selectedEntrepreneur.id] || null : null;

  useEffect(() => {
    if (!mentorEntrepreneurs.length) {
      setSelectedEntrepreneurId(null);
      return;
    }

    if (!selectedEntrepreneurId || !mentorEntrepreneurs.some((item) => item.id === selectedEntrepreneurId)) {
      setSelectedEntrepreneurId(mentorEntrepreneurs[0].id);
    }
  }, [mentorEntrepreneurs, selectedEntrepreneurId]);

  useEffect(() => {
    if (!selectedEntrepreneur) {
      setSelectedProjectId("");
      return;
    }

    if (selectedProjectId && selectedEntrepreneur.projects.some((project) => project.id === selectedProjectId)) {
      return;
    }

    const nextProject = selectedEntrepreneur.latestProject || selectedEntrepreneur.projects[0] || null;
    setSelectedProjectId(nextProject?.id || "");
  }, [selectedEntrepreneur, selectedProjectId]);

  useEffect(() => {
    if (!groups.length) {
      setSelectedGroupId("");
      return;
    }

    if (!selectedGroupId || !groups.some((group) => group.id === selectedGroupId)) {
      setSelectedGroupId(groups[0].id);
    }
  }, [groups, selectedGroupId]);

  useEffect(() => {
    setDeletionReason("");
    setLessonTitle("");
    setLessonDescription("");
    setLessonFile(null);
  }, [selectedProject?.id, selectedProjectReview?.reviewedAt]);

  async function submitDeletionRequest(event) {
    event.preventDefault();
    if (!selectedEntrepreneur) return;

    try {
      await apiRequest(`/projects/entrepreneurs/${selectedEntrepreneur.id}/delete-request`, {
        method: "POST",
        token,
        body: { reason: deletionReason }
      });
      setMentorMessage("Deletion request sent to admin for approval.");
      await loadData();
    } catch (err) {
      setMentorMessage(err.message || "Failed to send deletion request.");
    }
  }

  async function uploadPrivateLesson(event) {
    event.preventDefault();
    if (!selectedGroup || !lessonFile) return;

    try {
      const formData = new FormData();
      formData.append("title", lessonTitle);
      formData.append("description", lessonDescription);
      formData.append("file", lessonFile);

      await apiRequest(`/groups/${selectedGroup.id}/lessons/upload`, {
        method: "POST",
        token,
        body: formData,
        formData: true
      });

      setLessonTitle("");
      setLessonDescription("");
      setLessonFile(null);
      setMentorMessage("Private screen record uploaded for the whole group.");
      await loadData();
    } catch (err) {
      setMentorMessage(err.message || "Failed to upload lesson.");
    }
  }

  if (profile?.role === "mentor") {
    return (
      <div className="content-stack">
        <section className="card page-hero mentor-tools-hero">
          <div className="hero-kicker">{t("Mentor workspace")}</div>
          <h2>{t("Mentor")}</h2>
          <p>{t("Track real project activity, verify answers, upload private screen records to groups, and request deletions for admin approval.")}</p>
          {error ? <p className="error">{error}</p> : null}
          {mentorMessage ? <p className="info">{mentorMessage}</p> : null}
        </section>

        <section className="mentor-tools-stats">
          <article className="card mentor-stat-card">
            <span>{t("Related entrepreneurs")}</span>
            <strong>{mentorStats?.entrepreneurCount || 0}</strong>
            <p>{t("Entrepreneurs linked through projects or groups.")}</p>
          </article>
          <article className="card mentor-stat-card">
            <span>{t("Active groups")}</span>
            <strong>{mentorStats?.groupCount || 0}</strong>
            <p>{t("Groups currently managed in your workspace.")}</p>
          </article>
          <article className="card mentor-stat-card">
            <span>{t("Average mentor review")}</span>
            <strong>{mentorStats?.averageProgress || 0}{t("%")}</strong>
            <p>{t("Average Yes/No review completion across related entrepreneurs.")}</p>
          </article>
          <article className="card mentor-stat-card">
            <span>{t("Need corrections")}</span>
            <strong>{mentorStats?.needsCorrectionsCount || 0}</strong>
            <p>{t("Projects waiting for entrepreneur updates.")}</p>
          </article>
        </section>

        <section className="card">
          <div className="mentor-section-head">
            <div>
              <h3>{t("Entrepreneurs table")}</h3>
              <p>{t("Name, project, etape, status, mentor review, last open, and edit options in one table.")}</p>
            </div>
          </div>

          {mentorProjectRows.length === 0 ? (
            <p>{t("No related entrepreneurs yet.")}</p>
          ) : (
            <div className="table-wrap mentor-table-wrap">
              <table className="mentor-entrepreneur-table">
                <thead>
                  <tr>
                    <th>{t("Name")}</th>
                    <th>{t("Project")}</th>
                    <th>{t("Etape")}</th>
                    <th>{t("Status")}</th>
                    <th>{t("Mentor review")}</th>
                    <th>{t("Last open")}</th>
                    <th>{t("Edit option")}</th>
                  </tr>
                </thead>
                <tbody>
                  {mentorProjectRows.map((row) => {
                    const latestRequest = mentorRequestsByEntrepreneur[row.entrepreneur.id];
                    const correctionStatus = getCorrectionStatus(row.review);

                    return (
                      <tr
                        key={row.key}
                        className={correctionStatus ? `mentor-table-row mentor-table-row-${correctionStatus}` : "mentor-table-row"}
                      >
                        <td>
                          <strong>{row.entrepreneur.name}</strong>
                          <p>{row.entrepreneur.email || row.entrepreneur.id}</p>
                        </td>
                        <td>{row.project?.title || "No project yet"}</td>
                        <td>{row.project?.stage || "-"}</td>
                        <td>
                          <span className={`status-pill ${row.project?.status || "draft"}`}>
                            {formatProjectStatus(row.project?.status)}
                          </span>
                        </td>
                        <td>
                          <strong>{row.progress.percent}{t("%")}</strong>
                          <p>{row.progress.reviewedCount}{t("/")}{row.progress.totalCount}{" "}{t("answers checked")}</p>
                          {correctionStatus ? (
                            <span className={`correction-badge correction-badge-${correctionStatus}`}>
                              {t(getCorrectionLabel(row.review))}
                            </span>
                          ) : null}
                        </td>
                        <td>{formatDateLabel(row.lastOpen)}</td>
                        <td>
                          <div className="mentor-table-actions">
                            <button
                              className="btn"
                              type="button"
                              onClick={() => {
                                setSelectedEntrepreneurId(row.entrepreneur.id);
                                setSelectedProjectId(row.project?.id || "");
                              }}
                            >{t("Edit")}</button>
                            {latestRequest ? (
                              <span className={`status-pill status-pill-${latestRequest.status}`}>
                                {latestRequest.status}
                              </span>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {selectedEntrepreneur ? (
          <section className="card mentor-editor-card">
            <div className="mentor-card-head">
              <div>
                <h3>{t("Edit entrepreneur")}</h3>
                <p>{selectedEntrepreneur.name}{" "}{t("-")}{" "}{selectedEntrepreneur.email || selectedEntrepreneur.id}</p>
              </div>
              {selectedDeletionRequest ? (
                <span className={`status-pill status-pill-${selectedDeletionRequest.status}`}>{t("Delete request:")}{" "}{selectedDeletionRequest.status}
                </span>
              ) : null}
            </div>

            {selectedEntrepreneur.projects.length > 1 ? (
              <div className="form-stack">
                <label htmlFor="mentor-project-select"><strong>{t("Select project")}</strong></label>
                <select
                  id="mentor-project-select"
                  value={selectedProjectId}
                  onChange={(event) => setSelectedProjectId(event.target.value)}
                >
                  {selectedEntrepreneur.projects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.title}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            {selectedProject ? (
              <>
                <div className="mentor-meta-grid">
                  <div>
                    <span>{t("Project")}</span>
                    <strong>{selectedProject.title}</strong>
                  </div>
                  <div>
                    <span>{t("Tool")}</span>
                    <strong>{selectedProjectTool?.title || "No linked tool"}</strong>
                  </div>
                  <div>
                    <span>{t("Status")}</span>
                    <strong>{formatProjectStatus(selectedProject.status)}</strong>
                  </div>
                  <div>
                    <span>{t("Mentor review")}</span>
                    <strong>{selectedProjectProgress?.percent || 0}{t("%")}</strong>
                    <small>{selectedProjectProgress?.reviewedCount || 0}{t("/")}{selectedProjectProgress?.totalCount || 0}{" "}{t("answers checked")}</small>
                  </div>
                </div>

                <div className="mentor-editor-grid mentor-editor-grid-two">
                  <article className="mentor-editor-panel">
                    <div className="mentor-card-head">
                      <div>
                        <h3>{t("Verify answers")}</h3>
                        <p>{t("Open the tool, see the entrepreneur answers, and mark every answer Yes or No.")}</p>
                      </div>
                      {getCorrectionStatus(selectedProjectReview) ? (
                        <span className={`correction-badge correction-badge-${getCorrectionStatus(selectedProjectReview)}`}>
                          {t(getCorrectionLabel(selectedProjectReview))}
                        </span>
                      ) : null}
                    </div>

                    {selectedProjectTool ? (
                      <>
                        <Link className="btn primary" to={`/app/tools/${selectedProjectTool.key}?projectId=${selectedProject.id}`}>{t("Open and correct")}</Link>
                        <p className="mentor-empty-note">{t("You will see the entrepreneur answers and mark each answer Yes or No inside the tool page.")}</p>
                      </>
                    ) : (
                      <p className="mentor-empty-note">{t("This project is not linked to a tool review page yet.")}</p>
                    )}
                  </article>
                </div>
              </>
            ) : (
              <p className="mentor-empty-note">{t("This entrepreneur does not have a project yet.")}</p>
            )}

            <div className="mentor-editor-grid mentor-editor-grid-single">
              <article className="mentor-editor-panel">
                <div className="mentor-card-head">
                  <div>
                    <h3>{t("Delete entrepreneur")}</h3>
                    <p>{t("Write why this entrepreneur should be deleted. Admin approval is required.")}</p>
                  </div>
                </div>

                <form className="form-stack" onSubmit={submitDeletionRequest}>
                  <textarea
                    rows="4"
                    placeholder={t("Explain why you are requesting the deletion")}
                    value={deletionReason}
                    onChange={(event) => setDeletionReason(event.target.value)}
                    required
                  />
                  <button className="btn" type="submit">{t("Send delete request")}</button>
                </form>

                {selectedDeletionRequest?.reason ? (
                  <p className="mentor-update-note">{t("Latest request:")}{" "}{selectedDeletionRequest.reason}
                  </p>
                ) : null}
              </article>
            </div>
          </section>
        ) : null}

        <section className="card mentor-editor-card">
          <div className="mentor-card-head">
            <div>
              <h3>{t("Private screen records by group")}</h3>
              <p>{t("Upload one lesson once and every registered entrepreneur in that group can access it.")}</p>
            </div>
          </div>

          {selectedGroup ? (
            <>
              {groups.length > 1 ? (
                <div className="form-stack">
                  <label htmlFor="mentor-group-select"><strong>{t("Select group")}</strong></label>
                  <select
                    id="mentor-group-select"
                    value={selectedGroupId}
                    onChange={(event) => setSelectedGroupId(event.target.value)}
                  >
                    {groups.map((group) => (
                      <option key={group.id} value={group.id}>
                        {group.title}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              <div className="mentor-editor-grid mentor-editor-grid-two">
                <article className="mentor-editor-panel">
                  <div className="mentor-card-head">
                    <div>
                      <h3>{selectedGroup.title}</h3>
                      <p>{selectedGroup.memberCount || 0}{" "}{t("registered entrepreneurs")}</p>
                    </div>
                    <span className="mentor-group-badge">{(selectedGroup.lessons || []).length}{" "}{t("lessons")}</span>
                  </div>

                  <form className="form-stack" onSubmit={uploadPrivateLesson}>
                    <input
                      placeholder={t("Screen record title")}
                      value={lessonTitle}
                      onChange={(event) => setLessonTitle(event.target.value)}
                      required
                    />
                    <textarea
                      rows="3"
                      placeholder={t("What should entrepreneurs learn from this screen record?")}
                      value={lessonDescription}
                      onChange={(event) => setLessonDescription(event.target.value)}
                    />
                    <input
                      type="file"
                      onChange={(event) => setLessonFile(event.target.files?.[0] || null)}
                      required
                    />
                    <button className="btn primary" type="submit">{t("Upload to group")}</button>
                  </form>
                </article>

                <article className="mentor-editor-panel">
                  <div className="mentor-card-head">
                    <div>
                      <h3>{t("Registered entrepreneurs")}</h3>
                      <p>{t("These members will see the uploaded screen records.")}</p>
                    </div>
                  </div>
                  {selectedGroup.members?.length ? (
                    <div className="mentor-chip-row">
                      {selectedGroup.members.map((member) => (
                        <span key={`${selectedGroup.id}-${member.userId}`} className="mentor-chip">
                          {member.user?.name || member.userId}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="mentor-empty-note">{t("No entrepreneurs registered in this group yet.")}</p>
                  )}

                  {(selectedGroup.lessons || []).length ? (
                    <div className="mentor-project-list">
                      {(selectedGroup.lessons || []).map((lesson, index) => (
                        <div key={`${selectedGroup.id}-lesson-${index}`} className="mentor-project-item">
                          <div className="mentor-project-head">
                            <strong>{lesson.title}</strong>
                            <span>{formatDateLabel(lesson.uploadedAt)}</span>
                          </div>
                          {lesson.content ? <p>{lesson.content}</p> : null}
                          <p>{lesson.videoUrl ? "Video lesson" : "Document lesson"}</p>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </article>
              </div>
            </>
          ) : (
            <p className="mentor-empty-note">{t("Create a group first to upload private screen records.")}</p>
          )}
        </section>

        <section className="card">
          <div className="mentor-section-head">
            <div>
              <h3>{t("Group improvements")}</h3>
              <p>{t("Follow member activity and the overall progress inside each mentor group.")}</p>
            </div>
          </div>

          {mentorGroupSummaries.length === 0 ? (
            <p>{t("No groups created yet.")}</p>
          ) : (
            <div className="mentor-group-grid">
              {mentorGroupSummaries.map((group) => (
                <article key={group.id} className="mentor-group-card">
                  <div className="mentor-card-head">
                    <div>
                      <h3>{group.title}</h3>
                      <p>{t("Code:")}{" "}{group.code}</p>
                    </div>
                    <span className="mentor-group-badge">{group.avgProgress}{t("%")}</span>
                  </div>

                  <div className="progress-track" aria-hidden="true">
                    <div className="progress-fill" style={{ width: `${group.avgProgress}%` }}></div>
                  </div>

                  <div className="mentor-meta-grid">
                    <div>
                      <span>{t("Members")}</span>
                      <strong>{group.memberCount}</strong>
                    </div>
                    <div>
                      <span>{t("Reviewed")}</span>
                      <strong>{group.activeMembers}</strong>
                    </div>
                    <div>
                      <span>{t("Projects")}</span>
                      <strong>{group.projectCount}</strong>
                    </div>
                    <div>
                      <span>{t("Lessons")}</span>
                      <strong>{(group.lessons || []).length}</strong>
                    </div>
                  </div>

                  {group.members.length > 0 ? (
                    <div className="mentor-chip-row">
                      {group.members.map((member) => (
                        <span key={`${group.id}-${member.id}`} className="mentor-chip">
                          {member.name}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="mentor-empty-note">{t("No members joined this group yet.")}</p>
                  )}

                  <p className="mentor-update-note">{t("Latest activity:")}{" "}{formatDateLabel(group.latestActivity)}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="content-stack">
      <section className="card page-hero tools-page-hero">
        <div className="tools-page-hero-head">
          <div>
            <div className="hero-kicker">{t("Toolkit center")}</div>
            <h2>{t("Tools")}</h2>
            <p>{t("Browse every toolkit, jump into a step quickly, and keep your current progress visible.")}</p>
          </div>
          <Link className="btn primary" to={activeToolEntry ? `/app/tools/${activeToolEntry.tool.key}` : "/app/tools"}>{t("Continue current tool")}</Link>
        </div>
        <div className="tools-page-stats">
          <article className="tools-page-stat">
            <span>{t("Available tools")}</span>
            <strong>{toolStats.total}</strong>
          </article>
          <article className="tools-page-stat">
            <span>{t("Reviewed")}</span>
            <strong>{toolStats.started}</strong>
          </article>
          <article className="tools-page-stat">
            <span>{t("Fully checked")}</span>
            <strong>{toolStats.completed}</strong>
          </article>
          <article className="tools-page-stat">
            <span>{t("Total answers")}</span>
            <strong>{toolStats.totalAnswers}</strong>
          </article>
        </div>
        {error ? <p className="error">{error}</p> : null}
      </section>

      {groups.length ? (
        <section className="card">
          <div className="mentor-section-head">
            <div>
              <h3>{t("Mentor uploads")}</h3>
              <p>{t("Documents and videos shared by your mentor groups.")}</p>
            </div>
          </div>
          <div className="grid-2">
            {groups.map((item) => {
              const group = item.group || item;
              const lessons = group.lessons || [];

              return (
                <article key={group.id} className="tile">
                  <h3>{group.title}</h3>
                  {lessons.length === 0 ? <p>{t("No uploads yet.")}</p> : null}
                  {lessons.map((lesson, index) => (
                    <div key={`${group.id}-upload-${index}`} className="module">
                      <p><strong>{lesson.title}</strong></p>
                      {lesson.content ? <p>{lesson.content}</p> : null}
                      {lesson.videoUrl ? (
                        <>
                          <video className="mentor-private-video" controls src={resolveMediaUrl(lesson.videoUrl)}></video>
                          <a href={resolveMediaUrl(lesson.videoUrl)} target="_blank" rel="noreferrer">{t("Open video")}</a>
                        </>
                      ) : null}
                      {lesson.documentUrl ? (
                        <a href={resolveMediaUrl(lesson.documentUrl)} target="_blank" rel="noreferrer">{t("Open document")}</a>
                      ) : null}
                    </div>
                  ))}
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      {activeToolEntry ? (
        <section className="tools-browser-shell tools-browser-shell-refined">
          <aside className="card tools-browser-sidebar">
            <div className="tools-browser-sidebar-head">
              <h3>{t("Tools list")}</h3>
              <p>{t("Switch toolkits from here, then use the workspace panel to jump to a step.")}</p>
            </div>

            <div className="tools-browser-rail">
              {toolBrowser.map(({ tool, progress }) => (
                <button
                  key={tool.key}
                  type="button"
                  className={`tool-rail-item ${activeToolEntry.tool.key === tool.key ? "active" : ""}`}
                  onClick={() => setActiveToolKey(tool.key)}
                >
                  <div className="tool-rail-copy">
                    <strong>{t(tool.title)}</strong>
                    <span>{progress.status}</span>
                  </div>
                  <span className="tool-rail-percent">{getVisibleProgressLabel(progress)}</span>
                  {progress.hasMentorCorrection ? (
                    <span className={`correction-badge correction-badge-${getCorrectionStatus(progress.mentorReview)}`}>
                      {t(getCorrectionLabel(progress.mentorReview))}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          </aside>

          <section className="tools-browser-main">
            <div className="card tools-browser-spotlight">
              <div className="tools-browser-main-head">
                <div>
                  <span className="tools-browser-eyebrow">{t("Active toolkit")}</span>
                  <h3>{t(activeToolEntry.tool.title)}</h3>
                  <p>{t(activeToolEntry.tool.description)}</p>
                </div>
                <Link className="btn primary" to={`/app/tools/${activeToolEntry.tool.key}`}>{t("Open tool")}</Link>
              </div>

              <div className="tool-browser-main-meta">
                <span className="tool-percent-chip">
                  {activeToolEntry.progress.hasMentorCorrection
                    ? `${activeToolEntry.progress.reviewedPercent}% after mentor correction`
                    : "0% mentor reviewed"}
                </span>
                {activeToolEntry.progress.hasMentorCorrection ? (
                  <span className={`correction-badge correction-badge-${getCorrectionStatus(activeToolEntry.progress.mentorReview)}`}>
                    {t(getCorrectionLabel(activeToolEntry.progress.mentorReview))}
                  </span>
                ) : null}
                <span className="tool-browser-status">
                  {activeToolEntry.progress.reviewedCount}{t("/")}{activeToolEntry.progress.totalCount}{" "}{t("answers checked")}</span>
                <span className="tool-browser-status">
                  {activeToolEntry.progress.answeredCount}{t("/")}{activeToolEntry.progress.totalCount}{" "}{t("answers filled")}</span>
                <span className="tool-browser-status">
                  {activeToolEntry.steps.length}{" "}{t("workflow steps")}</span>
              </div>

              <div className="progress-track" aria-hidden="true">
                <div
                  className="progress-fill"
                  style={{ width: `${activeToolEntry.progress.hasMentorCorrection ? activeToolEntry.progress.reviewedPercent : 0}%` }}
                ></div>
              </div>
            </div>

            <div className="card tools-browser-quick-jump">
              <div>
                <h3>{t("Quick jump")}</h3>
                <p>{t("Open a specific page inside the current toolkit.")}</p>
              </div>
              <div className="tools-browser-chip-row">
                {activeToolEntry.steps.map((step) => (
                  <Link
                    key={step.id}
                    className="tools-browser-chip"
                    to={`/app/tools/${activeToolEntry.tool.key}?section=${step.items[0]?.sectionIndex || 0}`}
                  >
                    <span className="tools-browser-chip-count">{t(step.label)}</span>
                    <strong className="tools-browser-chip-title">{t(step.title)}</strong>
                  </Link>
                ))}
              </div>
            </div>

            <div className="tool-browser-step-list tool-browser-step-list-compact tools-browser-step-grid">
              {activeToolEntry.steps.map((step) => (
                <article key={step.id} className="tool-browser-step-card tool-browser-step-card-refined">
                  <div className="tool-browser-step-card-head">
                    <div>
                      <span className="tools-browser-step-number">{t(step.label)}</span>
                      <strong>{t(step.title)}</strong>
                    </div>
                    <span className="tool-browser-step-meta">{step.items.length}{" "}{t("pages")}</span>
                  </div>

                  <p className="tools-browser-step-copy">
                    {step.items.length === 1
                      ? "A focused stage with one page to complete."
                      : `A guided stage with ${step.items.length} pages to work through.`}
                  </p>

                  <Link
                    className="tools-browser-step-cta"
                    to={`/app/tools/${activeToolEntry.tool.key}?section=${step.items[0]?.sectionIndex || 0}`}
                  >{t("Open first page")}</Link>

                  <div className="tool-browser-page-list">
                    {step.items.map((item) => (
                      <Link
                        key={item.id}
                        className="tool-browser-page-link"
                        to={`/app/tools/${activeToolEntry.tool.key}?section=${item.sectionIndex}`}
                      >
                        {t(item.title)}
                      </Link>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          </section>
        </section>
      ) : null}
    </div>
  );
}
