import { GBM_PAGES, ecoCards, buildQs } from "../data/gbmQuestions";
import { useLanguage } from "../context/LanguageContext";
import { useEffect, useMemo, useRef, useState } from "react";
import dayjs from "dayjs";
import { jsPDF } from "jspdf";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { apiRequest } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { GBM_NAVIGATION_SECTIONS, getToolStepGroups } from "../data/toolNavigation";
import { getToolByKey } from "../data/toolsCatalog";
import { getToolSections } from "../data/toolSections";
import {
  calculateReviewProgressForQuestionIds,
  calculateToolProgress,
  getToolProjectType,
  resolveAnswersForTool,
  saveLocalToolAnswers
} from "../utils/toolProgress";

const GBM_KEY = "green-business-model";
const EMPTY_ANSWER = "(not answered yet)";
const AI_COACH_STARTER = {
  role: "assistant",
  text: "Hi, I am your AI business coach. Ask me how to answer this step, or use the quick buttons for a focused prompt."
};

function getGbmInstructionTitle(pageNumber) {
  return GBM_NAVIGATION_SECTIONS[pageNumber - 1]?.title || null;
}

function hasAnswer(value) {
  if (value == null) return false;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "number") return Number.isFinite(value);
  return String(value).trim().length > 0;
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

function formatAnswerPreview(value) {
  if (!hasAnswer(value)) return EMPTY_ANSWER;
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export default function ToolQuestionnairePage() {
  const { t } = useLanguage();
  const { toolKey } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { token, profile, firebaseUser } = useAuth();
  const tool = getToolByKey(toolKey);
  const reviewProjectId = searchParams.get("projectId");
  const [projects, setProjects] = useState([]);
  const [answers, setAnswers] = useState({});
  const [source, setSource] = useState("local");
  const [projectId, setProjectId] = useState(null);
  const [message, setMessage] = useState("");
  const [cards, setCards] = useState(1);
  const [stages, setStages] = useState(1);
  const [stakeholderRows, setStakeholderRows] = useState(1);
  const [vpRows, setVpRows] = useState(1);
  const [openSidebarStepId, setOpenSidebarStepId] = useState(null);
  const [showReviewNotice, setShowReviewNotice] = useState(true);
  const [answerReviews, setAnswerReviews] = useState({});
  const [aiChatInput, setAiChatInput] = useState("");
  const [aiChatMessages, setAiChatMessages] = useState([AI_COACH_STARTER]);
  const [aiCoachLoading, setAiCoachLoading] = useState(false);
  const lastSyncedAnswersRef = useRef("");
  const activeProject = useMemo(() => projects.find((project) => project.id === projectId) || null, [projectId, projects]);
  const isGbm = tool?.key === GBM_KEY && activeProject?.type !== "BMC";
  const isReviewMode = profile?.role !== "entrepreneur" && Boolean(reviewProjectId);

  useEffect(() => {
    async function load() {
      if (!tool) return;
      if (profile?.role === "entrepreneur" && token) {
        try {
          const res = await apiRequest("/projects/my", { token });
          const list = res.projects || [];
          setProjects(list);
          const resolved = resolveAnswersForTool({ uid: firebaseUser?.uid, toolKey, projects: list });
          setAnswers(resolved.answers);
          setSource(resolved.source);
          setProjectId(resolved.project?.id || null);
          lastSyncedAnswersRef.current = JSON.stringify(resolved.answers || {});
          return;
        } catch (err) {
          setMessage(err.message);
        }
      }

      if (token && isReviewMode) {
        try {
          const res = await apiRequest(`/projects/${reviewProjectId}`, { token });
          const reviewProject = res.project;
          const resolved = resolveAnswersForTool({ uid: firebaseUser?.uid, toolKey, projects: [reviewProject] });
          setProjects([reviewProject]);
          setAnswers(resolved.answers);
          setSource("mentor-review");
          setProjectId(reviewProject.id);
          lastSyncedAnswersRef.current = JSON.stringify(resolved.answers || {});
          return;
        } catch (err) {
          setMessage(err.message);
        }
      }

      const resolved = resolveAnswersForTool({ uid: firebaseUser?.uid, toolKey, projects: [] });
      setAnswers(resolved.answers);
      setSource("local");
      setProjectId(null);
      lastSyncedAnswersRef.current = JSON.stringify(resolved.answers || {});
    }
    load();
  }, [firebaseUser?.uid, isReviewMode, profile?.role, reviewProjectId, token, tool, toolKey]);

  useEffect(() => {
    setMessage("");
    setShowReviewNotice(true);
  }, [reviewProjectId, toolKey]);

  useEffect(() => {
    if (!isGbm) return;
    setCards(Math.max(1, Number(answers.__cards || 1)));
    setStages(Math.max(1, Number(answers.__stages || 1)));
    setStakeholderRows(Math.max(1, Number(answers.__stakeholderRows || 1)));
    setVpRows(Math.max(1, Number(answers.__vpRows || 1)));
  }, [answers, isGbm]);

  const questionMap = useMemo(() => new Map((tool?.questions || []).map((question) => [question.id, question])), [tool]);
  const toolSections = useMemo(() => {
    if (!tool) return [];
    if (isGbm) {
      return GBM_PAGES.map((pageDef) => ({
        id: `gbm-${pageDef.n}`,
        title: getGbmInstructionTitle(pageDef.n) || pageDef.display || pageDef.title,
        description: (pageDef.copy || [])[0] || "Complete this step before moving to the next one.",
        questionIds: buildQs(pageDef, cards, stages, stakeholderRows, vpRows).map((question) => question.id)
      }));
    }
    return getToolSections(tool);
  }, [tool, isGbm, cards, stages, stakeholderRows, vpRows]);
  const requestedSectionIndex = Number.parseInt(searchParams.get("section") || "0", 10);
  const p = Number.isInteger(requestedSectionIndex)
    && requestedSectionIndex >= 0
    && requestedSectionIndex < toolSections.length
    ? requestedSectionIndex
    : 0;
  const page = isGbm ? GBM_PAGES[p] : null;
  const pageQs = isGbm ? buildQs(page, cards, stages, stakeholderRows, vpRows) : [];
  const allGbmQs = useMemo(() => GBM_PAGES.flatMap((pageDef) => buildQs(pageDef, cards, stages, stakeholderRows, vpRows)), [cards, stages, stakeholderRows, vpRows]);

  const progress = useMemo(() => {
    if (!tool) return { answeredCount: 0, totalCount: 0, percent: 0, status: "Not started" };
    if (!isGbm) return calculateToolProgress(tool, answers, { projectType: activeProject?.type });
    const totalCount = allGbmQs.length;
    const answeredCount = allGbmQs.reduce((count, question) => count + (hasAnswer(answers[question.id]) ? 1 : 0), 0);

    let status = "Not started";
    if (answeredCount > 0 && answeredCount < totalCount) status = "In progress";
    if (totalCount > 0 && answeredCount === totalCount) status = "Completed";

    return {
      totalCount,
      answeredCount,
      percent: totalCount ? Math.round((answeredCount / totalCount) * 100) : 0,
      status
    };
  }, [activeProject?.type, allGbmQs, answers, isGbm, tool]);

  const currentToolReview = activeProject?.mentorToolReviews?.[tool?.key] || null;
  const visibleAnswerReviews = isReviewMode ? answerReviews : (currentToolReview?.answerReviews || {});

  const sectionSummaries = useMemo(() => {
    return toolSections.map((section, index) => {
      const questionIds = isGbm ? section.questionIds : section.questionIds.filter((questionId) => questionMap.has(questionId));
      const totalCount = questionIds.length;
      const answeredCount = questionIds.reduce((count, questionId) => count + (hasAnswer(answers[questionId]) ? 1 : 0), 0);
      const sectionReviewProgress = calculateReviewProgressForQuestionIds(questionIds, visibleAnswerReviews);

      return {
        ...section,
        index,
        questionIds,
        totalCount,
        answeredCount,
        reviewedCount: sectionReviewProgress.reviewedCount,
        yesCount: sectionReviewProgress.yesCount,
        noCount: sectionReviewProgress.noCount,
        isComplete: totalCount === 0 || answeredCount === totalCount,
        isReviewed: totalCount === 0 || sectionReviewProgress.reviewedCount === totalCount
      };
    });
  }, [answers, isGbm, questionMap, toolSections, visibleAnswerReviews]);

  const allReviewQuestionIds = useMemo(() => (
    sectionSummaries.flatMap((section) => section.questionIds)
  ), [sectionSummaries]);

  const reviewProgress = useMemo(() => (
    calculateReviewProgressForQuestionIds(allReviewQuestionIds, visibleAnswerReviews)
  ), [allReviewQuestionIds, visibleAnswerReviews]);

  const stepGroups = useMemo(() => {
    if (!tool) return [];

    const sectionMap = new Map(sectionSummaries.map((section) => [section.id, section]));

    return getToolStepGroups(tool)
      .map((group) => {
        const items = group.items
          .map((item) => sectionMap.get(item.id) || sectionSummaries[item.sectionIndex] || null)
          .filter(Boolean)
          .sort((left, right) => left.index - right.index);

        const totalCount = items.reduce((count, item) => count + item.totalCount, 0);
        const answeredCount = items.reduce((count, item) => count + item.answeredCount, 0);
        const reviewedCount = items.reduce((count, item) => count + item.reviewedCount, 0);

        return {
          ...group,
          items,
          totalCount,
          answeredCount,
          reviewedCount,
          isComplete: items.length > 0 && items.every((item) => item.isComplete),
          isReviewed: items.length > 0 && items.every((item) => item.isReviewed),
          hasCurrent: items.some((item) => item.index === p)
        };
      })
      .filter((group) => group.items.length > 0);
  }, [p, sectionSummaries, tool]);

  const currentSection = sectionSummaries[p] || null;
  const currentStepGroup = stepGroups.find((group) => group.hasCurrent) || stepGroups[0] || null;
  const currentReviewQuestions = useMemo(() => {
    if (!currentSection) return [];
    if (isGbm) return pageQs;

    return currentSection.questionIds
      .map((questionId) => questionMap.get(questionId))
      .filter(Boolean)
      .map((question) => ({
        id: question.id,
        label: question.label
      }));
  }, [currentSection, isGbm, pageQs, questionMap]);
  const currentAiQuestions = useMemo(() => {
    if (!currentSection) return [];
    if (isGbm) return pageQs;
    return currentSection.questionIds
      .map((questionId) => questionMap.get(questionId))
      .filter(Boolean)
      .map((question) => ({
        id: question.id,
        label: question.label,
        description: question.description || ""
      }));
  }, [currentSection, isGbm, pageQs, questionMap]);
  const currentCorrectionStatus = getCorrectionStatus(currentToolReview);
  const canNext = isReviewMode || (currentSection ? currentSection.isComplete : false);

  useEffect(() => {
    setAiChatMessages([AI_COACH_STARTER]);
    setAiChatInput("");
  }, [p, toolKey]);

  useEffect(() => {
    if (!isReviewMode) return;
    setAnswerReviews(currentToolReview?.answerReviews || {});
  }, [currentToolReview?.answerReviews, currentToolReview?.reviewedAt, isReviewMode]);

  useEffect(() => {
    if (!currentStepGroup?.id) return;
    setOpenSidebarStepId(currentStepGroup.id);
  }, [currentStepGroup?.id]);

  useEffect(() => {
    if (!token || profile?.role !== "entrepreneur" || !projectId || !tool?.key) return;

    apiRequest(`/projects/${projectId}/tool-activity`, {
      method: "POST",
      token,
      body: {
        toolKey: tool.key,
        sectionIndex: p
      }
    }).catch(() => {});
  }, [p, profile?.role, projectId, token, tool?.key]);

  if (!tool) {
    return (
      <section className="card">
        <h2>{t("Tool not found")}</h2>
        <Link to="/app/tools" className="btn">{t("Back to tools")}</Link>
      </section>
    );
  }

  const setA = (id, v) => setAnswers((x) => ({ ...x, [id]: v }));
  const goToSection = (nextIndex) => {
    if (toolSections.length === 0) return;

    const safeIndex = Math.max(0, Math.min(nextIndex, toolSections.length - 1));
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("section", String(safeIndex));
    setSearchParams(nextParams, { replace: true });
  };
  const toggleSidebarStep = (stepId) => {
    setOpenSidebarStepId((current) => (current === stepId ? null : stepId));
  };
  const persisted = isGbm
    ? { ...answers, __cards: cards, __stages: stages, __stakeholderRows: stakeholderRows, __vpRows: vpRows }
    : answers;
  const persistedSignature = useMemo(() => JSON.stringify(persisted), [persisted]);

  useEffect(() => {
    if (profile?.role !== "entrepreneur" || !token || !projectId || !tool) return;
    if (persistedSignature === lastSyncedAnswersRef.current) return;

    const timeoutId = window.setTimeout(async () => {
      try {
        const current = projects.find((x) => x.id === projectId);
        await apiRequest(`/projects/${projectId}/forms`, {
          method: "PUT",
          token,
          body: { forms: { ...(current?.forms || {}), ...persisted }, submit: false }
        });
        await apiRequest(`/projects/${projectId}/tool-activity`, {
          method: "POST",
          token,
          body: {
            toolKey: tool.key,
            sectionIndex: p,
            answeredCount: progress.answeredCount,
            totalCount: progress.totalCount
          }
        });

        lastSyncedAnswersRef.current = persistedSignature;
        setSource("project");
        setProjects((prev) => prev.map((project) => (
          project.id === projectId
            ? {
              ...project,
              forms: { ...(project.forms || {}), ...persisted },
              toolActivity: {
                ...(project.toolActivity || {}),
                [tool.key]: {
                  ...(project.toolActivity?.[tool.key] || {}),
                  lastOpenedAt: new Date().toISOString(),
                  lastSectionIndex: p,
                  answeredCount: progress.answeredCount,
                  totalCount: progress.totalCount
                }
              }
            }
            : project
        )));
      } catch {
        // Keep manual save as a fallback when background syncing fails.
      }
    }, 900);

    return () => window.clearTimeout(timeoutId);
  }, [
    p,
    persisted,
    persistedSignature,
    profile?.role,
    progress.answeredCount,
    progress.totalCount,
    projectId,
    projects,
    token,
    tool
  ]);

  async function saveAnswers() {
    try {
      const projectType = getToolProjectType(tool.key);
      if (profile?.role === "entrepreneur" && token && projectType && projectId) {
        const current = projects.find((x) => x.id === projectId);
        await apiRequest(`/projects/${projectId}/forms`, {
          method: "PUT",
          token,
          body: { forms: { ...(current?.forms || {}), ...persisted }, submit: false }
        });
        await apiRequest(`/projects/${projectId}/tool-activity`, {
          method: "POST",
          token,
          body: {
            toolKey: tool.key,
            sectionIndex: p,
            answeredCount: progress.answeredCount,
            totalCount: progress.totalCount
          }
        });
        lastSyncedAnswersRef.current = persistedSignature;
        setSource("project");
        setMessage("Saved to your project workspace.");
        return;
      }
      saveLocalToolAnswers(firebaseUser?.uid, tool.key, persisted);
      setSource("local");
      setMessage(projectType ? "Saved locally. Create the matching project in Dashboard to sync." : "Saved locally.");
    } catch (err) {
      setMessage(err.message || "Failed to save answers.");
    }
  }

  function setAnswerReviewStatus(questionId, status) {
    setAnswerReviews((current) => ({
      ...current,
      [questionId]: {
        ...(current[questionId] || {}),
        status
      }
    }));
  }

  function setAnswerReviewComment(questionId, comment) {
    setAnswerReviews((current) => ({
      ...current,
      [questionId]: {
        ...(current[questionId] || {}),
        comment
      }
    }));
  }

  function markCurrentSectionYes() {
    setAnswerReviews((current) => {
      const next = { ...current };
      currentReviewQuestions.forEach((question) => {
        next[question.id] = {
          ...(next[question.id] || {}),
          status: "yes",
          comment: next[question.id]?.comment || ""
        };
      });
      return next;
    });
  }

  async function submitMentorCorrection(event) {
    event.preventDefault();
    if (!isReviewMode || !projectId || !tool?.key) return;

    const sectionAnswerReviews = currentReviewQuestions.reduce((acc, question) => {
      const review = answerReviews[question.id] || {};
      if (review.status) {
        acc[question.id] = {
          status: review.status,
          comment: review.comment || ""
        };
      }
      return acc;
    }, {});
    const missingStatus = currentReviewQuestions.find((question) => !sectionAnswerReviews[question.id]?.status);
    const missingNoComment = currentReviewQuestions.find((question) => (
      sectionAnswerReviews[question.id]?.status === "no" && !String(sectionAnswerReviews[question.id]?.comment || "").trim()
    ));

    if (missingStatus) {
      setMessage(`Choose Yes or No for "${missingStatus.label}" before saving.`);
      return;
    }

    if (missingNoComment) {
      setMessage(`Add a short "why no" comment for "${missingNoComment.label}".`);
      return;
    }

    const mergedReviews = {
      ...(currentToolReview?.answerReviews || {}),
      ...sectionAnswerReviews
    };
    const nextReviewProgress = calculateReviewProgressForQuestionIds(allReviewQuestionIds, mergedReviews);
    const hasNo = Object.values(mergedReviews).some((review) => review?.status === "no");

    try {
      const res = await apiRequest(`/projects/${projectId}/tool-review`, {
        method: "POST",
        token,
        body: {
          toolKey: tool.key,
          corrected: !hasNo,
          verified: !hasNo,
          answerReviews: sectionAnswerReviews,
          progressPercent: nextReviewProgress.percent,
          reviewedCount: nextReviewProgress.reviewedCount,
          answeredCount: progress.answeredCount,
          totalCount: progress.totalCount
        }
      });

      setProjects((prev) => prev.map((project) => (
        project.id === projectId ? res.project : project
      )));
      setMessage(hasNo ? "Section corrections saved. The entrepreneur can see your No comments." : "Section corrections saved: all marked Yes.");
      setShowReviewNotice(true);
    } catch (err) {
      setMessage(err.message || "Failed to save correction.");
    }
  }

  function downloadGbmJson() {
    const blob = new Blob([
      JSON.stringify({ toolKey: tool.key, title: tool.title, generatedAt: new Date().toISOString(), answers: persisted }, null, 2)
    ], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `GBM-${dayjs().format("YYYY-MM-DD")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function downloadAnswersPdf() {
    if (!tool) return;
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 48;
    const contentWidth = pageWidth - margin * 2;
    const lineHeight = 14;
    let y = margin;

    const safeValue = (value) => {
      const text = value === undefined || value === null ? "" : String(value).trim();
      return text.length ? text : EMPTY_ANSWER;
    };

    const ensureSpace = (height) => {
      if (y + height > pageHeight - margin) {
        doc.addPage();
        y = margin;
      }
    };

    const addLines = (lines, { bold = false, size = 11, color = [31, 41, 55], spacing = 6 } = {}) => {
      doc.setFont("helvetica", bold ? "bold" : "normal");
      doc.setFontSize(size);
      doc.setTextColor(color[0], color[1], color[2]);
      ensureSpace(lines.length * lineHeight + spacing);
      doc.text(lines, margin, y);
      y += lines.length * lineHeight + spacing;
    };

    const addParagraph = (text, options) => {
      if (!text) return;
      const lines = doc.splitTextToSize(text, contentWidth);
      addLines(lines, options);
    };

    const addQuestion = ({ label, value, description }) => {
      const labelLines = doc.splitTextToSize(t(label), contentWidth);
      const valueLines = doc.splitTextToSize(safeValue(value), contentWidth);
      const descLines = description ? doc.splitTextToSize(t(description), contentWidth) : [];
      const height = (labelLines.length + valueLines.length + descLines.length) * lineHeight + 14;
      ensureSpace(height);
      addLines(labelLines, { bold: true, size: 12, spacing: 4 });
      if (description) {
        addLines(descLines, { size: 9, color: [100, 116, 139], spacing: 6 });
      }
      addLines(valueLines, { size: 11, spacing: 10 });
    };

    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, pageWidth, 84, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(20);
    doc.text(t(tool.title), margin, 40);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text(`Generated ${dayjs().format("YYYY-MM-DD HH:mm")}`, margin, 62);

    y = 104;
    addParagraph(`Answers completed: ${progress.percent}% (${progress.answeredCount}/${progress.totalCount} answered)`, { size: 10, color: [71, 85, 105] });
    if (tool.description) {
      addParagraph(t(tool.description), { size: 10, color: [71, 85, 105] });
    }

    const sections = isGbm
      ? GBM_PAGES.map((pageDef) => ({
          title: getGbmInstructionTitle(pageDef.n) || pageDef.display || `${pageDef.n}. ${pageDef.title}`,
          items: buildQs(
            pageDef,
            Math.max(1, Number(answers.__cards || cards || 1)),
            Math.max(1, Number(answers.__stages || stages || 1)),
            Math.max(1, Number(answers.__stakeholderRows || stakeholderRows || 1)),
            Math.max(1, Number(answers.__vpRows || vpRows || 1))
          ).map((question) => ({
            label: question.label,
            value: persisted[question.id]
          }))
        }))
      : sectionSummaries
          .filter((section) => section.questionIds.length > 0)
          .map((section) => ({
            title: section.title,
            items: section.questionIds.map((questionId) => {
              const question = questionMap.get(questionId);
              return {
                label: question?.label || questionId,
                description: question?.description,
                value: persisted[questionId]
              };
            })
          }));

    sections.forEach((section) => {
      ensureSpace(32);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.setTextColor(15, 23, 42);
      doc.text(t(section.title), margin, y);
      y += 10;
      doc.setDrawColor(203, 213, 225);
      doc.line(margin, y, pageWidth - margin, y);
      y += 16;

      (section.items || []).forEach((item) => addQuestion(item));
    });

    const safeTitle = tool.title.replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "");
    doc.save(`${safeTitle || tool.key}-${dayjs().format("YYYY-MM-DD")}.pdf`);
  }

  function renderMentorAnswerCorrections() {
    if (!isReviewMode) return null;

    return (
      <div className="answer-correction-list">
        <div className="answer-correction-list-head">
          <div>
            <h4>{t("Answers in this step")}</h4>
            <p>{currentSection?.reviewedCount || 0}{t("/")}{currentSection?.totalCount || 0}{" "}{t("checked here. If you choose No, add a short note so the entrepreneur knows what to fix.")}</p>
          </div>
          {currentReviewQuestions.length ? (
            <button type="button" className="btn" onClick={markCurrentSectionYes}>{t("Mark all yes")}</button>
          ) : null}
        </div>

        <div className="answer-review-meter" aria-label={t("Mentor review progress for this tool")}>
          <div>
            <strong>{reviewProgress.percent}{t("% mentor reviewed")}</strong>
            <span>{reviewProgress.reviewedCount}{t("/")}{reviewProgress.totalCount}{" "}{t("answers checked")}</span>
          </div>
          <div className="progress-track" aria-hidden="true">
            <div className="progress-fill" style={{ width: `${reviewProgress.percent}%` }}></div>
          </div>
        </div>

        {currentReviewQuestions.length === 0 ? (
          <p className="mentor-empty-note">{t("This step has no answers to correct.")}</p>
        ) : (
          currentReviewQuestions.map((question) => {
            const review = answerReviews[question.id] || {};
            const answerText = formatAnswerPreview(answers[question.id]);

            return (
              <article key={`correction-${question.id}`} className="answer-correction-item">
                <div>
                  <strong>{t(question.label)}</strong>
                  <p>{answerText}</p>
                </div>
                <div className="answer-correction-controls">
                  <div className="correction-choice-row" role="group" aria-label={`Correction result for ${question.label}`}>
                    <button
                      type="button"
                      className={`correction-choice correction-choice-yes ${review.status === "yes" ? "active" : ""}`}
                      onClick={() => setAnswerReviewStatus(question.id, "yes")}
                    >{t("Yes")}</button>
                    <button
                      type="button"
                      className={`correction-choice correction-choice-no ${review.status === "no" ? "active" : ""}`}
                      onClick={() => setAnswerReviewStatus(question.id, "no")}
                    >{t("No")}</button>
                  </div>
                  {review.status === "no" ? (
                    <textarea
                      rows="2"
                      placeholder={t("Why no? What should be improved?")}
                      value={review.comment || ""}
                      onChange={(event) => setAnswerReviewComment(question.id, event.target.value)}
                    />
                  ) : null}
                </div>
              </article>
            );
          })
        )}
      </div>
    );
  }

  function renderEntrepreneurAnswerCorrections() {
    if (isReviewMode || !currentToolReview?.answerReviews) return null;
    const visibleReviews = currentReviewQuestions
      .map((question) => ({
        ...question,
        review: currentToolReview.answerReviews[question.id]
      }))
      .filter((question) => question.review?.status);

    if (visibleReviews.length === 0) return null;

    return (
      <div className="answer-review-results">
        <div className="answer-correction-list-head">
          <div>
            <h4>{t("Mentor notes for this step")}</h4>
            <p>{t("Check the result for each answer before continuing.")}</p>
          </div>
        </div>
        {visibleReviews.map((question) => (
          <article key={`answer-result-${question.id}`} className="answer-review-result-item">
            <div>
              <strong>{t(question.label)}</strong>
              {question.review.status === "no" && question.review.comment ? (
                <p>{t("Why no:")}{" "}{question.review.comment}</p>
              ) : null}
            </div>
            <span className={`correction-badge correction-badge-${question.review.status}`}>
              {question.review.status === "yes" ? "Yes" : "No"}
            </span>
          </article>
        ))}
      </div>
    );
  }

  function renderStandardInput(q) {
    if (q.inputType === "select") {
      return (
        <select id={q.id} value={answers[q.id] || ""} onChange={(e) => setA(q.id, e.target.value)}>
          <option value="">{t("Select an option")}</option>
          {(q.options || []).map((opt) => <option key={opt} value={opt}>{t(opt)}</option>)}
        </select>
      );
    }
    if (q.inputType === "text") {
      return <input id={q.id} type="text" value={answers[q.id] || ""} onChange={(e) => setA(q.id, e.target.value)} />;
    }
    return <textarea id={q.id} rows="3" value={answers[q.id] || ""} onChange={(e) => setA(q.id, e.target.value)} />;
  }

  async function askAiCoach(prompt) {
    const cleanPrompt = String(prompt || "").trim();
    if (!cleanPrompt || aiCoachLoading) return;

    const history = aiChatMessages
      .filter((item) => !(item.role === "assistant" && item.text === AI_COACH_STARTER.text))
      .map(({ role, text }) => ({ role, text }));

    setAiChatMessages((current) => [...current, { role: "user", text: cleanPrompt }]);
    setAiChatInput("");
    setAiCoachLoading(true);

    try {
      const res = await apiRequest("/ai/coach", {
        method: "POST",
        token,
        body: {
          message: cleanPrompt,
          toolKey,
          toolTitle: tool.title,
          sectionTitle: currentSection?.title || tool.title,
          questions: currentAiQuestions,
          answers,
          history
        }
      });

      setAiChatMessages((current) => [...current, { role: "assistant", text: res.reply }]);
    } catch (error) {
      setAiChatMessages((current) => [
        ...current,
        { role: "assistant", text: `Sorry, I could not reach the AI coach right now. ${error.message}` }
      ]);
    } finally {
      setAiCoachLoading(false);
    }
  }

  function submitAiCoach(event) {
    event.preventDefault();
    askAiCoach(aiChatInput);
  }

  function renderAiCoachPanel() {
    if (isReviewMode) return null;

    const openQuestions = currentAiQuestions.filter((question) => !hasAnswer(answers[question.id]));

    return (
      <div className="entrepreneur-ai-chat">
        <div className="entrepreneur-ai-head">
          <div>
            <div className="hero-kicker">{t("AI chatbot")}</div>
            <h3>{t("Entrepreneur question coach")}</h3>
            <p>{t("Get help shaping clear answers for this step.")}</p>
          </div>
          <div className="ai-chat-avatar" aria-hidden="true">{t("AI")}</div>
        </div>

        <div className="ai-chat-context">
          <strong>{t(currentSection?.title || tool.title)}</strong>
          <span>{openQuestions.length ? `${openQuestions.length} ${t("questions still need an answer")}` : t("All questions in this step are filled")}</span>
        </div>

        <div className="ai-chat-messages" aria-live="polite">
          {aiChatMessages.map((item, index) => (
            <div key={`${item.role}-${index}`} className={`ai-chat-bubble ${item.role}`}>
              {item === AI_COACH_STARTER ? t(item.text) : item.text}
            </div>
          ))}
          {aiCoachLoading ? <div className="ai-chat-bubble assistant loading">{t("Thinking...")}</div> : null}
        </div>

        <div className="ai-chat-quick">
          <button type="button" className="btn" disabled={aiCoachLoading} onClick={() => askAiCoach("What should I answer next?")}>{t("Help me answer")}</button>
          <button type="button" className="btn" disabled={aiCoachLoading} onClick={() => askAiCoach("Draft an example answer")}>{t("Draft example")}</button>
          <button type="button" className="btn" disabled={aiCoachLoading} onClick={() => askAiCoach("How can I improve this answer?")}>{t("Improve answer")}</button>
        </div>

        <form className="ai-chat-form" onSubmit={submitAiCoach}>
          <input
            value={aiChatInput}
            onChange={(event) => setAiChatInput(event.target.value)}
            placeholder={t("Ask the AI coach about this question")}
            disabled={aiCoachLoading}
          />
          <button className="btn primary" type="submit" disabled={aiCoachLoading}>
            {t(aiCoachLoading ? "Thinking..." : "Ask AI")}
          </button>
        </form>
      </div>
    );
  }

  function renderSectionIntro(title, description, helperText) {
    const details = [description, helperText].filter((text, index, arr) => text && arr.indexOf(text) === index);

    return (
      <div className="question-card">
        <div className="hero-kicker">{t(isGbm ? "Current step" : "Current section")}</div>
        <h3>{t(title || currentSection?.title || "Section")}</h3>
        {details.map((text) => (
          <p key={text} className="question-description">{t(text)}</p>
        ))}
      </div>
    );
  }

  function renderGenericSection() {
    const sectionQuestions = currentSection
      ? currentSection.questionIds.map((questionId) => questionMap.get(questionId)).filter(Boolean)
      : tool.questions || [];

    return (
      <>
        {renderSectionIntro(
          currentSection?.title || tool.title,
          currentSection?.description || tool.description,
          sectionQuestions.length
            ? "Answer each question in this section before moving to the next one."
            : "This section is informational. Use Next when you're ready to continue."
        )}
        {sectionQuestions.map((question) => (
          <div key={question.id} className="question-card">
            <label htmlFor={question.id}><strong>{t(question.label)}</strong></label>
            {question.description ? <p className="question-description">{t(question.description)}</p> : null}
            {renderStandardInput(question)}
          </div>
        ))}
      </>
    );
  }

  function renderGbmStandardBlocks() {
    return (
      <>
        {(page.plus || []).length ? (
          <div className="question-card">
            <label><strong>{t("Previous answers")}</strong></label>
            {page.plus.map((k) => <p key={k} className="question-description">{answers[k] || t(EMPTY_ANSWER)}</p>)}
          </div>
        ) : null}
        {(page.star || []).map(([label, key]) => (
          <div key={key} className="question-card">
            <label><strong>{t(label)}</strong></label>
            <p className="question-description">{answers[key] || t(EMPTY_ANSWER)}</p>
          </div>
        ))}
        {(page.domains || []).map((d) => (
          <div key={d.t} className="question-card">
            <label><strong>{t(d.t)}</strong></label>
            {(d.q || []).map(([id, label]) => (
              <div key={id} className="question-card">
                <label htmlFor={id}><strong>{t(label)}</strong></label>
                <textarea id={id} rows="3" value={answers[id] || ""} onChange={(e) => setA(id, e.target.value)} />
              </div>
            ))}
          </div>
        ))}
        {(page.q || []).map(([id, label]) => (
          <div key={id} className="question-card">
            <label htmlFor={id}><strong>{t(label)}</strong></label>
            <textarea id={id} rows="3" value={answers[id] || ""} onChange={(e) => setA(id, e.target.value)} />
          </div>
        ))}
      </>
    );
  }

  function renderPage8StakeholderMap() {
    return (
      <div className="gbc-block">
        <div className="gbc-actions">
          <button type="button" className="btn" onClick={() => setStakeholderRows((x) => x + 1)}>{t("Add Row")}</button>
          <button type="button" className="btn" onClick={() => setStakeholderRows((x) => Math.max(1, x - 1))}>{t("Remove Row")}</button>
        </div>
        <div className="gbc-table">
          <div className="gbc-table-head">{t("Stakeholder")}</div>
          <div className="gbc-table-head">{t("Effects of")}</div>
          <div className="gbc-table-head">{t("Actions")}</div>
          {Array.from({ length: stakeholderRows }).map((_, i) => (
            <div key={i} className="gbc-row">
              <div className="gbc-cell">
                <input
                  value={answers[`stake_${i + 1}_name`] || ""}
                  onChange={(e) => setA(`stake_${i + 1}_name`, e.target.value)}
                  placeholder={t(`Stakeholder ${i + 1}`)}
                />
              </div>
              <div className="gbc-cell gbc-ranges">
                <label>{t("Stakeholder on business:")}{" "}{answers[`stake_${i + 1}_business`] || "0"}</label>
                <input type="range" min="-5" max="5" value={answers[`stake_${i + 1}_business`] || "0"} onChange={(e) => setA(`stake_${i + 1}_business`, e.target.value)} />
                <label>{t("Business on stakeholder:")}{" "}{answers[`stake_${i + 1}_stakeholder`] || "0"}</label>
                <input type="range" min="-5" max="5" value={answers[`stake_${i + 1}_stakeholder`] || "0"} onChange={(e) => setA(`stake_${i + 1}_stakeholder`, e.target.value)} />
              </div>
              <div className="gbc-cell">
                <button type="button" className="btn" onClick={() => {
                  if (stakeholderRows === 1) return;
                  setStakeholderRows((x) => Math.max(1, x - 1));
                }}>{t("Delete Row")}</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  function renderPage9Customers() {
    return (
      <div className="gbc-block">
        <div className="gbc-segment-map">
          <div className="gbc-axis-x">{t("Effects of STK on the business")}</div>
          <div className="gbc-axis-y">{t("Effects of the business on the STK")}</div>
          {Array.from({ length: cards }).map((_, i) => {
            const x = answers[`cust_${i + 1}_gains`] ? Math.min(95, 5 + (answers[`cust_${i + 1}_gains`].length % 90)) : 50;
            const y = answers[`cust_${i + 1}_pains`] ? Math.min(95, 5 + (answers[`cust_${i + 1}_pains`].length % 90)) : 50;
            return <span key={i} className="gbc-dot" style={{ left: `${x}%`, top: `${100 - y}%` }} title={t(`Customer ${i + 1}`)} />;
          })}
        </div>

        <div className="gbc-actions">
          <button type="button" className="btn" onClick={() => setCards((x) => x + 1)}>{t("Add Card")}</button>
          <button type="button" className="btn" onClick={() => setCards((x) => Math.max(1, x - 1))}>{t("Remove Card")}</button>
        </div>

        {Array.from({ length: cards }).map((_, i) => (
          <div key={i} className="gbc-customer-card">
            <h3>{t("Discovery Card")}{" "}{i + 1}</h3>
            <div className="gbc-grid-2">
              <div>
                <label>{t("Segment")}</label>
                <input value={answers[`cust_${i + 1}_segment`] || ""} onChange={(e) => setA(`cust_${i + 1}_segment`, e.target.value)} />
              </div>
              <div>
                <label>{t("Who?")}</label>
                <input value={answers[`cust_${i + 1}_generic`] || ""} onChange={(e) => setA(`cust_${i + 1}_generic`, e.target.value)} />
              </div>
            </div>
            <label>{t("Pains")}</label>
            <textarea rows="3" value={answers[`cust_${i + 1}_pains`] || ""} onChange={(e) => setA(`cust_${i + 1}_pains`, e.target.value)} />
            <label>{t("Gains")}</label>
            <textarea rows="3" value={answers[`cust_${i + 1}_gains`] || ""} onChange={(e) => setA(`cust_${i + 1}_gains`, e.target.value)} />
            <label>{t("Functions/jobs to cover")}</label>
            <textarea rows="3" value={answers[`cust_${i + 1}_jobs`] || ""} onChange={(e) => setA(`cust_${i + 1}_jobs`, e.target.value)} />
          </div>
        ))}
      </div>
    );
  }

  function renderPage10Canvas() {
    return (
      <div className="gbc-block">
        <div className="gbc-actions">
          <button type="button" className="btn" onClick={() => setVpRows((x) => x + 1)}>{t("Add Value Proposition")}</button>
          <button type="button" className="btn" onClick={() => setVpRows((x) => Math.max(1, x - 1))}>{t("Delete Value Proposition")}</button>
        </div>

        {Array.from({ length: vpRows }).map((_, i) => (
          <div className="gbc-grid-3" key={i}>
            <div className="question-card">
              <label>{t("Value proposition")}</label>
              <textarea rows="3" value={answers[`vp_row_${i + 1}_prop`] || ""} onChange={(e) => setA(`vp_row_${i + 1}_prop`, e.target.value)} />
            </div>
            <div className="question-card">
              <label>{t("Customer segment")}</label>
              <input value={answers[`vp_row_${i + 1}_segment`] || ""} onChange={(e) => setA(`vp_row_${i + 1}_segment`, e.target.value)} />
            </div>
            <div className="question-card">
              <label>{t("Actions")}</label>
              <button type="button" className="btn" onClick={() => setVpRows((x) => Math.max(1, x - 1))}>{t("Delete Row")}</button>
            </div>
          </div>
        ))}

        <div className="gbc-canvas">
          <h3>{t("Canvas V2.0")}</h3>
          <h4>{t("Outline of the business idea")}</h4>
          <div className="gbc-grid-2">
            <div className="tile"><strong>{t("Name")}</strong><p>{answers.canvas_name || "-"}</p></div>
            <div className="tile"><strong>{t("Company")}</strong><p>{answers.canvas_company || "-"}</p></div>
          </div>
          <div className="gbc-grid-3">
            <div className="tile"><strong>{t("Mission")}</strong><p>{answers.mission || "-"}</p></div>
            <div className="tile"><strong>{t("Vision")}</strong><p>{answers.vision || "-"}</p></div>
            <div className="tile"><strong>{t("Objectives")}</strong><p>{answers.env_obj || "-"}</p><p>{answers.social_obj || "-"}</p><p>{answers.cust_obj || "-"}</p><p>{answers.team_obj || "-"}</p></div>
          </div>

          <h4>{t("Business Canvas")}</h4>
          <div className="gbc-grid-5">
            <div className="tile"><strong>{t("Key stakeholders")}</strong><p>{answers.stakeholders || "-"}</p></div>
            <div className="tile"><strong>{t("Key activities & resources")}</strong><p>{answers.s15_summary || "-"}</p></div>
            <div className="tile"><strong>{t("Value proposition")}</strong><p>{answers.canvas_value || answers.vp_env || "-"}</p></div>
            <div className="tile"><strong>{t("Customer relationships & channels")}</strong><p>{answers.stage_1_touch || "-"}</p></div>
            <div className="tile"><strong>{t("Customer segments")}</strong><p>{answers.cust_1_segment || "-"}</p></div>
          </div>
          <div className="gbc-grid-2">
            <div className="tile"><strong>{t("Cost structure")}</strong><p>{answers.canvas_cost || answers.s16_cost || "-"}</p></div>
            <div className="tile"><strong>{t("Revenue streams")}</strong><p>{answers.canvas_revenue || answers.s17_rev || "-"}</p></div>
          </div>

          <h4>{t("The added value of the project")}</h4>
          <div className="gbc-grid-2">
            <div className="tile"><strong>{t("Environment")}</strong><p>{answers.vp_env || "-"}</p></div>
            <div className="tile"><strong>{t("Society")}</strong><p>{answers.vp_social || "-"}</p></div>
            <div className="tile"><strong>{t("Economy")}</strong><p>{answers.vp_economic || "-"}</p></div>
            <div className="tile"><strong>{t("Innovation")}</strong><p>{answers.vp_innovation || "-"}</p></div>
          </div>
        </div>

        {(page.domains || []).map((d) => (
          <div key={d.t} className="question-card">
            <label><strong>{t(d.t)}</strong></label>
            {(d.q || []).map(([id, label]) => (
              <div key={id} className="question-card">
                <label htmlFor={id}><strong>{t(label)}</strong></label>
                <textarea id={id} rows="3" value={answers[id] || ""} onChange={(e) => setA(id, e.target.value)} />
              </div>
            ))}
          </div>
        ))}
      </div>
    );
  }

  function renderPage14Journey() {
    return (
      <div className="gbc-block">
        <div className="gbc-actions">
          <button type="button" className="btn" onClick={() => setStages((x) => x + 1)}>{t("Add Stage")}</button>
          <button type="button" className="btn" onClick={() => setStages((x) => Math.max(1, x - 1))}>{t("Remove Stage")}</button>
        </div>

        {Array.from({ length: stages }).map((_, i) => (
          <div key={i} className="gbc-stage-card">
            <h3>{t("Stage")}{" "}{i + 1}</h3>
            <div className="gbc-grid-2">
              <div>
                <label>{t("Order stage")}</label>
                <select value={answers[`stage_${i + 1}_order`] || ""} onChange={(e) => setA(`stage_${i + 1}_order`, e.target.value)}>
                  <option value="">{t("Select")}</option>
                  <option value="PRE">{t("PRE")}</option>
                  <option value="DURING">{t("DURING")}</option>
                  <option value="POST">{t("POST")}</option>
                </select>
              </div>
              <div>
                <label>{t("Customer segment")}</label>
                <input value={answers[`stage_${i + 1}_segment`] || ""} onChange={(e) => setA(`stage_${i + 1}_segment`, e.target.value)} />
              </div>
            </div>
            <div className="gbc-grid-2">
              <div>
                <label>{t("Stage")}{" "}</label>
                <textarea rows="3" value={answers[`stage_${i + 1}_stage`] || ""} onChange={(e) => setA(`stage_${i + 1}_stage`, e.target.value)} />
              </div>
              <div>
                <label>{t("Emotions")}</label>
                <textarea rows="3" value={answers[`stage_${i + 1}_emotion`] || ""} onChange={(e) => setA(`stage_${i + 1}_emotion`, e.target.value)} />
              </div>
              <div>
                <label>{t("Needs & thoughts")}</label>
                <textarea rows="3" value={answers[`stage_${i + 1}_thoughts`] || ""} onChange={(e) => setA(`stage_${i + 1}_thoughts`, e.target.value)} />
              </div>
              <div>
                <label>{t("Touch points & channels")}</label>
                <textarea rows="3" value={answers[`stage_${i + 1}_touch`] || ""} onChange={(e) => setA(`stage_${i + 1}_touch`, e.target.value)} />
              </div>
            </div>
            <label>{t("How to provide a unique experience?")}</label>
            <textarea rows="3" value={answers[`stage_${i + 1}_ux`] || ""} onChange={(e) => setA(`stage_${i + 1}_ux`, e.target.value)} />
            <label>{t("What do we need to provide?")}</label>
            <textarea rows="3" value={answers[`stage_${i + 1}_need`] || ""} onChange={(e) => setA(`stage_${i + 1}_need`, e.target.value)} />
          </div>
        ))}
      </div>
    );
  }

  function renderPage15ActivitiesResources() {
    return (
      <div className="gbc-block">
        <div className="gbc-grid-2">
          <div className="question-card">
            <h3>{t("Key activities")}</h3>
            <label>{t("Problem solving")}</label>
            <textarea rows="3" value={answers.act_problem || ""} onChange={(e) => setA("act_problem", e.target.value)} />
            <label>{t("Production")}</label>
            <textarea rows="3" value={answers.act_production || ""} onChange={(e) => setA("act_production", e.target.value)} />
            <label>{t("Platform/network/sales")}</label>
            <textarea rows="3" value={answers.act_platform || ""} onChange={(e) => setA("act_platform", e.target.value)} />
            <label>{t("Supply chain management")}</label>
            <textarea rows="3" value={answers.act_supply || ""} onChange={(e) => setA("act_supply", e.target.value)} />
          </div>
          <div className="question-card">
            <h3>{t("Key resources")}</h3>
            <label>{t("Human capital")}</label>
            <textarea rows="3" value={answers.res_human || ""} onChange={(e) => setA("res_human", e.target.value)} />
            <label>{t("Physical capital")}</label>
            <textarea rows="3" value={answers.res_physical || ""} onChange={(e) => setA("res_physical", e.target.value)} />
            <label>{t("Intellectual and digital capital")}</label>
            <textarea rows="3" value={answers.res_intel || ""} onChange={(e) => setA("res_intel", e.target.value)} />
            <label>{t("Financial capital")}</label>
            <textarea rows="3" value={answers.res_fin || ""} onChange={(e) => setA("res_fin", e.target.value)} />
          </div>
        </div>
      </div>
    );
  }

  function renderPage16Eco() {
    return (
      <div className="gbc-block">
        <div className="question-card">
          <h3>{t("Producto-Service or Service selection")}</h3>
          <label className="gbc-radio"><input type="radio" name="ecoType" checked={(answers.eco_type || "product-service") === "product-service"} onChange={() => setA("eco_type", "product-service")} />{" "}{t("Product-Service")}</label>
          <label className="gbc-radio"><input type="radio" name="ecoType" checked={answers.eco_type === "service-only"} onChange={() => setA("eco_type", "service-only")} />{" "}{t("Service Only")}</label>
        </div>
        <div className="gbc-eco-grid">
          {ecoCards.map(([id, label]) => (
            <div key={id} className={`gbc-eco-item ${hasAnswer(answers[id]) ? "active" : ""}`}>
              <strong>{t(label)}</strong>
              <textarea rows="2" value={answers[id] || ""} onChange={(e) => setA(id, e.target.value)} />
            </div>
          ))}
        </div>
        <div className="question-card">
          <label>{t("Ecodesign result")}</label>
          <textarea rows="4" value={answers.eco_result || ""} onChange={(e) => setA("eco_result", e.target.value)} />
        </div>
      </div>
    );
  }

  function renderGbmPage() {
    const pageLabel = currentSection?.title || getGbmInstructionTitle(page.n) || page.display || `${page.n}. ${page.title}`;
    return (
      <>
        {renderSectionIntro(pageLabel, currentSection?.description, "Complete this step before moving to the next one.")}
        {(page.copy || []).length ? (
          <div className="question-card">
            {page.copy.map((text, idx) => (
              <p key={`${page.n}-copy-${idx}`} className="question-description">{t(text)}</p>
            ))}
          </div>
        ) : null}
        {page.n === 8 ? renderPage8StakeholderMap() : null}
        {page.n === 9 ? renderPage9Customers() : null}
        {page.n === 10 ? renderPage10Canvas() : null}
        {page.n === 14 ? renderPage14Journey() : null}
        {page.n === 15 ? renderPage15ActivitiesResources() : null}
        {page.n === 16 ? renderPage16Eco() : null}
        {[8, 9, 10, 14, 15, 16].includes(page.n) ? null : renderGbmStandardBlocks()}
      </>
    );
  }

  function getNavigationStatus(item) {
    if (!item || item.totalCount === 0) return "Overview";
    const isDone = isReviewMode ? item.isReviewed : item.isComplete;
    if (isDone) return isReviewMode ? "Reviewed" : "Done";
    const count = isReviewMode ? item.reviewedCount : item.answeredCount;
    return `${count}/${item.totalCount}`;
  }

  function isNavigationDone(item) {
    return isReviewMode ? item?.isReviewed : item?.isComplete;
  }

  return (
    <div className="tool-layout">
      <aside className="card tool-sidebar">
        <div className="tool-sidebar-head">
          <div className="hero-kicker">{t("Tool navigation")}</div>
          <h3>{t(tool.title)}</h3>
          <p className="subtitle">
            {reviewProgress.percent}{t("% mentor reviewed")}</p>
        </div>

        <div className="tool-sidebar-list">
          {stepGroups.map((group) => {
            const isGroupOpen = openSidebarStepId === group.id;

            return (
              <div key={group.id} className={`tool-step-group ${isGroupOpen ? "open" : ""}`}>
                <button
                  type="button"
                  className={`tool-step-group-btn ${group.hasCurrent ? "active" : ""} ${isNavigationDone(group) ? "complete" : ""}`}
                  onClick={() => toggleSidebarStep(group.id)}
                  aria-expanded={isGroupOpen}
                >
                  <div className="tool-step-top">
                    <span className="tool-step-index">{t(group.label)}</span>
                    <span className={`tool-step-status ${isNavigationDone(group) ? "complete" : "pending"}`}>
                      {t(getNavigationStatus(group))}
                    </span>
                  </div>
                  <strong className="tool-step-heading">{t(group.title)}</strong>
                  <span className="tool-step-meta">
                    {group.totalCount === 0 ? t("Overview") : `${group.items.length} ${t("sections")}`}
                  </span>
                </button>

                {isGroupOpen ? (
                  <div className="tool-step-group-list">
                    {group.items.map((section) => (
                      <button
                        key={section.id}
                        type="button"
                        className={`tool-step-btn tool-step-child ${section.index === p ? "active" : ""} ${isNavigationDone(section) ? "complete" : ""}`}
                        onClick={() => goToSection(section.index)}
                      >
                        <strong>{t(section.title)}</strong>
                        <span className="tool-step-meta">
                          {t(getNavigationStatus(section))}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </aside>

      <div className="tool-body">
        <section className="card">
          <h2>{t(tool.title)}</h2>
          <p>{t(isReviewMode ? "Review this work the same way the entrepreneur sees it, then save your correction below." : tool.description)}</p>
          <p className="tool-progress">{t("Mentor review progress:")}{" "}<strong>{reviewProgress.percent}{t("%")}</strong>
            {" "}{t("(")}{reviewProgress.reviewedCount}{t("/")}{reviewProgress.totalCount}{" "}{t("checked)")}</p>
          <div className="progress-track tool-review-progress-track" aria-hidden="true">
            <div className="progress-fill" style={{ width: `${reviewProgress.percent}%` }}></div>
          </div>
          {currentSection ? <p className="subtitle">{t("Step")}{" "}{p + 1}{t("/")}{sectionSummaries.length}{t(":")}{" "}{t(currentSection.title)}</p> : null}
          <p className="subtitle">{t("Answer completion:")}{" "}{progress.answeredCount}{t("/")}{progress.totalCount}{" "}{t("filled (")}{progress.percent}{t("%)")}</p>
          <p className="subtitle">{t("Review status:")}{" "}{reviewProgress.status}</p>
          <p className="subtitle">{t("Data source:")}{" "}{source === "project" ? "Project workspace" : source === "mentor-review" ? "Mentor review view" : "Local draft"}
          </p>
          {currentCorrectionStatus ? (
            <p className="subtitle tool-verified-note">{t("Mentor correction on")}{" "}{dayjs(currentToolReview.reviewedAt).format("DD MMM YYYY")}{t(":")}{" "}{" "}
              <span className={`correction-badge correction-badge-${currentCorrectionStatus}`}>
                {t(getCorrectionLabel(currentToolReview))}
              </span>
            </p>
          ) : null}
          {message ? <p className="info tool-info">{message}</p> : null}
        </section>

        <section className="card form-stack">
          {isReviewMode ? (
            <form className="mentor-correction-panel" onSubmit={submitMentorCorrection}>
              <div className="mentor-correction-panel-head">
                <div>
                  <div className="hero-kicker">{t("Mentor correction")}</div>
                  <h3>{t("Mark the answers")}</h3>
                  <p>{t("Correct the answers in this step. The entrepreneur will see each Yes or No next to the matching answer.")}</p>
                </div>
                {currentCorrectionStatus ? (
                  <span className={`correction-badge correction-badge-${currentCorrectionStatus}`}>
                    {t(getCorrectionLabel(currentToolReview))}
                  </span>
                ) : null}
              </div>

              {renderMentorAnswerCorrections()}

              <div className="mentor-correction-actions">
                <button className="btn primary" type="submit">{t("Save correction")}</button>
                <Link to="/app/tools" className="btn">{t("Back to mentor workspace")}</Link>
              </div>
            </form>
          ) : null}

          {currentToolReview && showReviewNotice ? (
            <div className="mentor-review-popup visible">
              <div className="mentor-review-popup-head">
                <div>
                  <strong>{t("Mentor comment")}</strong>
                  <span>{t(getCorrectionLabel(currentToolReview))}</span>
                </div>
                <button type="button" className="btn" onClick={() => setShowReviewNotice(false)}>{t("Close")}</button>
              </div>
              <p>
                {currentToolReview.comment || currentToolReview.recommendation || "Your mentor reviewed this tool. Check the answer notes for details."}
              </p>
            </div>
          ) : null}

          {renderEntrepreneurAnswerCorrections()}

          {renderAiCoachPanel()}

          <fieldset disabled={isReviewMode} className="tool-form-fieldset">
            {isGbm ? renderGbmPage() : renderGenericSection()}
          </fieldset>

          <div className="tool-footer">
            <div className="inline">
              {p > 0 ? <button type="button" className="btn" onClick={() => goToSection(p - 1)}>{t("Previous")}</button> : null}
              {p < sectionSummaries.length - 1 ? <button type="button" className="btn primary" onClick={() => goToSection(p + 1)} disabled={!canNext}>{t("Next")}</button> : null}
            </div>
            {!canNext && currentSection && currentSection.totalCount > 0 ? (
              <p className="question-description">{t("Fill all questions in this section to unlock the next step.")}</p>
            ) : null}
            <div className="inline">
              {!isReviewMode ? <button className="btn primary" onClick={saveAnswers}>{t("Save answers")}</button> : null}
              <button className="btn" onClick={downloadAnswersPdf}>{t("Download PDF")}</button>
              {tool.key === GBM_KEY ? <button className="btn" onClick={downloadGbmJson}>{t("Download GBM JSON")}</button> : null}
              <Link to="/app/tools" className="btn">{t("Back to tools")}</Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

