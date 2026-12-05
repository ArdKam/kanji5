import { formatNumber, t, type Language } from "./i18n";
import type { Snapshot } from "./engine";
import "./daily-flow.css";

type FlowActions = {
  onStartLearning: () => void;
  onStartPractice: () => void;
};

export function TodayHome({
  snapshot,
  language,
  busy = false,
  onStartLearning,
  onStartPractice,
}: {
  snapshot: Snapshot;
  language: Language;
  busy?: boolean;
} & FlowActions) {
  const dueCount = Math.max(0, Number(snapshot.dailySummary?.dueCount) || 0);
  const availableNewCount = snapshot.dailySummary?.availableNewCount == null
    ? null
    : Math.max(0, Number(snapshot.dailySummary.availableNewCount) || 0);
  const completed = Math.max(0, Number(snapshot.dailyGoal?.completed) || 0);
  const target = Math.max(1, Number(snapshot.dailyGoal?.target) || 1);
  const goalProgress = Math.max(0, Math.min(100, Math.round(
    Number.isFinite(Number(snapshot.dailyGoal?.progress))
      ? Number(snapshot.dailyGoal?.progress) * 100
      : completed / target * 100,
  )));
  const hasActiveWork = Boolean(
    snapshot.session?.status === "active" &&
    (snapshot.session.resumed === true || Number(snapshot.session.completionFraction) > 0),
  );
  const recommendation = hasActiveWork ? "resume" : dueCount > 0 || availableNewCount === null || availableNewCount > 0 ? "learning" : "practice";
  const primaryTitle = recommendation === "resume"
    ? t("todayResumeTitle", language)
    : recommendation === "learning"
      ? t("todayStartLearningTitle", language)
      : t("todayStartPracticeTitle", language);
  const primaryHint = recommendation === "resume"
    ? t("todayResumeHint", language)
    : recommendation === "learning"
      ? t("todayStartLearningHint", language)
      : t("todayStartPracticeHint", language);
  const resumePractice = hasActiveWork && snapshot.session?.experience === "practice";
  const primaryLabel = recommendation === "resume"
    ? t("todayPrimaryResume", language)
    : recommendation === "learning"
      ? t("todayPrimaryLearning", language)
      : t("todayPrimaryPractice", language);

  return (
    <section className="today-home" aria-labelledby="today-home-title" data-testid="today-home">
      <header className="today-home-header">
        <p className="eyebrow">{t("todayEyebrow", language)}</p>
        <h2 id="today-home-title">{t("todayTitle", language)}</h2>
        <p>{t("todayIntro", language)}</p>
      </header>

      <section className="surface card today-home-next" aria-labelledby="today-home-next-title">
        <div className="today-home-next-copy">
          <p className="eyebrow red">{t("todayEyebrow", language)}</p>
          <h3 id="today-home-next-title">{primaryTitle}</h3>
          <p>{primaryHint}</p>
        </div>
        <button
          className="button primary today-home-primary"
          type="button"
          data-testid="today-home-primary"
          disabled={busy}
          onClick={recommendation === "practice" || resumePractice ? onStartPractice : onStartLearning}
        >
          {primaryLabel}
        </button>
      </section>

      <section className="today-home-workload" aria-label={t("dailySummary", language)}>
        <div className="today-home-metric">
          <strong>{formatNumber(dueCount, language)}</strong>
          <span>{t("todayReviews", language)}</span>
        </div>
        <div className="today-home-metric">
          <strong data-testid="today-available-new-count">{availableNewCount === null ? "—" : formatNumber(availableNewCount, language)}</strong>
          <span>{t("todayAvailableNewKanji", language)}</span>
        </div>
      </section>

      <p className="today-home-workload-note">{t("todayWorkloadNote", language)}</p>

      <section className="surface today-home-goal" aria-labelledby="today-home-goal-title">
        <div className="today-home-goal-heading">
          <span id="today-home-goal-title">{t("dailyGoal", language)}</span>
          <strong>{formatNumber(completed, language)} / {formatNumber(target, language)}</strong>
        </div>
        <div
          className="today-home-goal-track"
          role="progressbar"
          aria-label={t("dailyGoal", language)}
          aria-valuemin={0}
          aria-valuemax={target}
          aria-valuenow={Math.min(completed, target)}
        >
          <span style={{ width: goalProgress + "%" }} />
        </div>
      </section>

      {recommendation !== "practice" && !resumePractice ? (
        <div className="today-home-secondary">
          <button className="button secondary" type="button" disabled={busy} onClick={onStartPractice}>
            {t("sessionContinuePractice", language)}
          </button>
        </div>
      ) : null}
    </section>
  );
}

export function SessionCompletion({
  snapshot,
  language,
  busy = false,
  onContinueLearning,
  onStartPractice,
  onDone,
}: {
  snapshot: Snapshot;
  language: Language;
  busy?: boolean;
  onContinueLearning: () => void;
  onStartPractice: () => void;
  onDone: () => void;
}) {
  const attempts = Math.max(0, Number(snapshot.sessionSummary?.attempts) || 0);
  const recallAttempts = Math.max(0, Number(snapshot.sessionSummary?.recallAttempts) || 0);
  const reviews = Math.max(0, Number(snapshot.sessionSummary?.reviews) || 0);
  const correct = Math.max(0, Math.min(attempts, Number(snapshot.sessionSummary?.correct) || 0));
  const accuracyValue = snapshot.sessionSummary?.accuracy;
  const hasRecallAccuracy = attempts > 0 && typeof accuracyValue === "number" && Number.isFinite(accuracyValue);
  const accuracy = hasRecallAccuracy ? Math.max(0, Math.min(100, Math.round(accuracyValue * 100))) : 0;
  const dueCount = Math.max(0, Number(snapshot.dailySummary?.dueCount) || 0);
  const availableNewCount = snapshot.dailySummary?.availableNewCount == null
    ? null
    : Math.max(0, Number(snapshot.dailySummary.availableNewCount) || 0);
  const learningAvailable = dueCount > 0 || availableNewCount === null || availableNewCount > 0;

  return (
    <section className="surface card session-completion" aria-labelledby="session-completion-title" data-testid="session-completion">
      <header className="session-completion-header">
        <p className="eyebrow red">{t("sessionCompleteEyebrow", language)}</p>
        <h2 id="session-completion-title">{t("sessionCompleteTitle", language)}</h2>
        <p>{t("sessionCompleteHint", language)}</p>
      </header>

      <div className="session-completion-results" aria-label={t("sessionSummary", language)}>
        {reviews > 0 ? (
          <div className="session-completion-result">
            <strong data-testid="session-completion-reviews">{formatNumber(reviews, language)}</strong>
            <span>{t("sessionReviews", language)}</span>
          </div>
        ) : null}
        {attempts > 0 ? (
          <>
            <div className="session-completion-result">
              <strong data-testid="session-completion-correct">{formatNumber(correct, language)} / {formatNumber(attempts, language)}</strong>
              <span>{t("sessionCorrect", language)}</span>
            </div>
            {hasRecallAccuracy ? (
              <div className="session-completion-result">
                <strong>{formatNumber(accuracy, language)}{language === "en" ? "%" : "٪"}</strong>
                <span>{t("sessionAccuracy", language)}</span>
              </div>
            ) : null}
          </>
        ) : recallAttempts > 0 ? (
          <div className="session-completion-result">
            <strong>{formatNumber(recallAttempts, language)}</strong>
            <span>{t("sessionRecallAttempts", language)}</span>
          </div>
        ) : null}
      </div>

      <div className="session-completion-actions">
        {learningAvailable ? (
          <button className="button primary" type="button" disabled={busy} onClick={onContinueLearning}>
            {t("sessionContinueLearning", language)}
          </button>
        ) : (
          <button className="button primary" type="button" disabled={busy} onClick={onStartPractice}>
            {t("sessionContinuePractice", language)}
          </button>
        )}
        {learningAvailable ? (
          <button className="button secondary" type="button" disabled={busy} onClick={onStartPractice}>
            {t("sessionContinuePractice", language)}
          </button>
        ) : null}
        <button className="button secondary session-completion-stop" type="button" disabled={busy} onClick={onDone}>
          {t("sessionStopForNow", language)}
        </button>
      </div>
    </section>
  );
}
