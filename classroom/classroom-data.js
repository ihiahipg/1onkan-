(() => {
  const config = window.PILOT_DATA_CONFIG || {};
  const projectUrl = typeof config.projectUrl === "string" ? config.projectUrl.replace(/\/$/, "") : "";
  const publishableKey = typeof config.publishableKey === "string" ? config.publishableKey.trim() : "";
  const enabled = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(projectUrl) &&
    (publishableKey.startsWith("sb_publishable_") || publishableKey.startsWith("eyJ"));
  const endpoint = enabled ? `${projectUrl}/functions/v1/classroom-data` : "";
  const OUTBOX_KEY = "pitchTrainerClassroomOutboxV1";
  const FINISH_OUTBOX_KEY = "pitchTrainerClassroomFinishOutboxV1";
  const PARTICIPANT_CODE_KEY = "pitchTrainerClassroomParticipantCodeV1";
  const BASELINE_CACHE_PREFIX = "pitchTrainerClassroomBaselineV4-";
  let enrollmentPage = false;
  let retryTimer = null;
  let retryInProgress = false;

  function getSavedParticipantCode() {
    try {
      return localStorage.getItem(PARTICIPANT_CODE_KEY) || "";
    } catch {
      return "";
    }
  }

  function saveParticipantCode(code) {
    try {
      localStorage.setItem(PARTICIPANT_CODE_KEY, code);
      return true;
    } catch {
      return false;
    }
  }

  function clearSavedParticipantCode() {
    try {
      localStorage.removeItem(PARTICIPANT_CODE_KEY);
      return true;
    } catch {
      return false;
    }
  }

  function setStatus(message, isError = false) {
    const node = document.querySelector("#pilotDataStatus");
    if (!node) return;
    node.textContent = message;
    node.classList.toggle("error", isError);
    const panel = document.querySelector("#pilotEntry");
    if (panel && (enrollmentPage || isError)) panel.hidden = false;
    else if (panel && !enrollmentPage && getSavedParticipantCode() && document.documentElement.dataset.mode !== "training") panel.hidden = true;
    const hasPending = readOutbox().length > 0 || readFinishOutbox().length > 0;
    const retry = document.querySelector("#retryPilotUpload");
    if (retry && enabled) retry.hidden = !hasPending;
  }

  function readOutbox() {
    try {
      const value = JSON.parse(localStorage.getItem(OUTBOX_KEY) || "[]");
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  }

  function writeOutbox(value) {
    try {
      localStorage.setItem(OUTBOX_KEY, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  function readFinishOutbox() {
    try {
      const value = JSON.parse(localStorage.getItem(FINISH_OUTBOX_KEY) || "[]");
      return Array.isArray(value) ? value.filter((id) => typeof id === "string") : [];
    } catch {
      return [];
    }
  }

  function writeFinishOutbox(value) {
    try {
      localStorage.setItem(FINISH_OUTBOX_KEY, JSON.stringify([...new Set(value)]));
      return true;
    } catch {
      return false;
    }
  }

  function scheduleAutomaticRetry(delay = 12000) {
    if (retryTimer) clearTimeout(retryTimer);
    if (!enabled || !getSavedParticipantCode() ||
        (!readOutbox().length && !readFinishOutbox().length)) return;
    retryTimer = setTimeout(() => { void retryPendingAutomatically(); }, delay);
  }

  async function retryPendingAutomatically() {
    if (retryInProgress || !enabled) return;
    const code = getSavedParticipantCode();
    if (!code || (!readOutbox().length && !readFinishOutbox().length)) return;
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = null;
    if (navigator.onLine === false) {
      scheduleAutomaticRetry(30000);
      return;
    }
    retryInProgress = true;
    try {
      const remaining = await flushOutbox(code);
      if (remaining === 0) await flushPendingFinishes(code);
    } finally {
      retryInProgress = false;
      scheduleAutomaticRetry(15000);
    }
  }

  function queueFinish(sessionId) {
    const pending = readFinishOutbox();
    if (!pending.includes(sessionId)) pending.push(sessionId);
    return writeFinishOutbox(pending);
  }

  async function flushPendingFinishes(code) {
    const remaining = [];
    for (const sessionId of readFinishOutbox()) {
      if (readOutbox().some((item) => item.sessionId === sessionId)) {
        remaining.push(sessionId);
        continue;
      }
      try {
        await post({ action: "finish_session", participantCode: code, sessionId });
      } catch {
        remaining.push(sessionId);
      }
    }
    writeFinishOutbox(remaining);
    return remaining.length;
  }

  async function post(body) {
    let response;
    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 15000);
      try {
        response = await fetch(endpoint, {
        signal: controller.signal,
        method: "POST",
        headers: { apikey: publishableKey, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        });
      } finally { window.clearTimeout(timeout); }
    } catch (cause) {
      const message = location.protocol === "file:"
        ? "HTMLファイルを直接開いているため、ブラウザーがSupabase接続を止めました。GitHub PagesのURLか http://localhost:5500/classroom/pretest/ を開いてください。"
        : "Supabaseに接続できませんでした。通信環境、Project URL、Edge Functionの状態を確認してください。";
      const error = new Error(message);
      error.cause = cause;
      throw error;
    }
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(result.error || `HTTP ${response.status}`);
      error.status = response.status;
      error.serverResult = result;
      throw error;
    }
    return result;
  }

  function groupPagePath(group) {
    const normalized = String(group || "").toUpperCase();
    if (!["A", "B", "C", "D"].includes(normalized)) return "";
    const parts = location.pathname.split("/");
    const classroomIndex = parts.lastIndexOf("classroom");
    if (classroomIndex < 0 || !parts[classroomIndex + 1]) return "";
    parts[classroomIndex + 1] = normalized.toLowerCase();
    if (/^[a-d]$/i.test(parts[classroomIndex + 2] || "")) {
      parts[classroomIndex + 2] = normalized;
    }
    const pathname = parts.join("/");
    return `${pathname}${location.search}${location.hash}`;
  }

  function redirectToAssignedGroup(group, code) {
    if (code && !saveParticipantCode(code)) {
      setStatus("参加コードをこの端末に保存できませんでした。ブラウザーの保存設定を確認してください。", true);
      return false;
    }
    const target = groupPagePath(group);
    if (!target) return false;
    const currentPath = `${location.pathname}${location.search}${location.hash}`;
    if (target === currentPath) return false;
    location.replace(target);
    return true;
  }

  async function resolveSavedTrainingGroup(pageGroup) {
    const code = getSavedParticipantCode();
    if (!code || !enabled) return;
    const panel = document.querySelector("#pilotEntry");
    const input = document.querySelector("#participantCode");
    const codeLabel = panel?.querySelector('label[for="participantCode"]');
    const mainButton = document.querySelector("#mainButton");
    if (mainButton) mainButton.disabled = true;
    try {
      const result = await post({ action: "resolve_group", participantCode: code });
      const assignedGroup = String(result.assignedGroup || "").toUpperCase();
      if (!["A", "B", "C", "D"].includes(assignedGroup)) throw new Error("assignment_lookup_failed");
      if (assignedGroup !== String(pageGroup || "").toUpperCase()) {
        setStatus(`保存された参加コードは${assignedGroup}群です。練習ページを切り替えています。`);
        if (redirectToAssignedGroup(assignedGroup)) return;
        throw new Error("group_route_failed");
      }
      if (mainButton) mainButton.disabled = false;
      setStatus(`${assignedGroup}群の参加コードを確認しました。練習を開始できます。`);
    } catch (error) {
      const reason = error.serverResult?.error || error.message;
      if (reason === "invalid_participant_code") {
        clearSavedParticipantCode();
        if (input) input.value = "";
        if (input) input.hidden = false;
        if (codeLabel) codeLabel.hidden = false;
        if (panel) panel.hidden = false;
        if (mainButton) mainButton.disabled = false;
        setStatus("保存された参加コードを確認できません。下の欄から参加コードを入力してください。", true);
        return;
      }
      if (panel) panel.hidden = false;
      if (input) input.hidden = true;
      if (codeLabel) codeLabel.hidden = true;
      if (reason === "group_not_assigned") {
        setStatus("この参加コードの群割付はまだ完了していません。先生の案内を待ってください。", true);
      } else {
        setStatus("保存された参加コードの群を確認できませんでした。通信を確認してページを再読み込みしてください。", true);
      }
    } finally {
      if (mainButton) mainButton.disabled = false;
    }
  }

  async function sendTrial(code, queued) {
    return post({
      action: "submit_trial",
      participantCode: code,
      sessionId: queued.sessionId,
      questionNumber: queued.questionNumber,
      trial: queued.trial,
    });
  }

  async function flushOutbox(code) {
    const pending = readOutbox();
    if (!pending.length) return 0;
    const remaining = [];
    for (const item of pending) {
      try {
        await sendTrial(code, item);
      } catch {
        remaining.push(...pending.slice(pending.indexOf(item)));
        break;
      }
    }
    if (!writeOutbox(remaining)) {
      setStatus("未送信データを端末に保存できませんでした。画面を閉じずに先生へ知らせてください。", true);
      return pending.length;
    }
    return remaining.length;
  }

  async function baselineCacheKey(code) {
    const normalized = code.toUpperCase().replace(/[\s-]/g, "");
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(normalized));
    const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
    return `${BASELINE_CACHE_PREFIX}${hex}`;
  }

  async function cacheBaseline(code, baseline) {
    if (!baseline) return;
    try { localStorage.setItem(await baselineCacheKey(code), JSON.stringify(baseline)); } catch {}
  }

  async function restoreBaselineForm(code) {
    if (!code) return;
    try {
      const raw = localStorage.getItem(await baselineCacheKey(code));
      if (!raw) return;
      const baseline = JSON.parse(raw);
      const ids = {
        musicExperienceDuration: "musicExperienceDuration",
        primaryInstrument: "primaryInstrument",
        musicClubExperience: "musicClubExperience",
        absolutePitchSelfReport: "absolutePitchSelfReport",
        otherPitchAppExperience: "otherPitchAppExperience",
        relativePitchRating: "relativePitchRating",
        "knowledgeQuiz.q1": "knowledgeQ1",
        "knowledgeQuiz.q2": "knowledgeQ2",
        "knowledgeQuiz.q3": "knowledgeQ3",
        "knowledgeQuiz.q4": "knowledgeQ4",
        "knowledgeQuiz.q5": "knowledgeQ5",
      };
      for (const [key, id] of Object.entries(ids)) {
        const input = document.getElementById(id);
        const value = key.startsWith("knowledgeQuiz.")
          ? baseline.knowledgeQuiz?.[key.split(".")[1]]
          : baseline[key];
        if (input && value !== null && value !== undefined) input.value = String(value);
      }
      const legend = document.querySelector("#experienceSurvey legend");
      if (legend) legend.textContent = "事前アンケート（この端末に入力済み）";
      const survey = document.querySelector("#experienceSurvey");
      if (survey) survey.disabled = true;
    } catch {}
  }

  async function startSession({ code, mode, pageGroup, sessionId, appVersion, baseline, headphoneType }) {
    // Previous uploads must not hold the next practice start hostage.
    const pendingCount = readOutbox().length;
    if (pendingCount || readFinishOutbox().length) scheduleAutomaticRetry(1000);
    const result = await post({
      action: "start_session",
      participantCode: code,
      mode,
      pageGroup,
      sessionId,
      appVersion,
      responseMethod: mode === "pretest" ? "release-v1" : "confirm-v1",
      baseline,
      headphoneType,
    });
    if (mode === "pretest" && baseline) await cacheBaseline(code, baseline);
    if (pendingCount) {
      setStatus(`${pendingCount}件の前回データを通信復帰後に自動送信します。`, true);
      scheduleAutomaticRetry();
    }
    else setStatus("参加コードを確認しました。回答と音の動きは送信されます。");
    return { ...result, pendingCount };
  }

  async function submitTrial({ code, sessionId, questionNumber, trial }) {
    const item = { sessionId, questionNumber, trial };
    try {
      await sendTrial(code, item);
      const pendingCount = readOutbox().length;
      setStatus(pendingCount ? "前の回答を自動送信中です。" : "この問題のデータを送信しました。", pendingCount > 0);
      if (pendingCount) scheduleAutomaticRetry();
    } catch (error) {
      if (!error.status || error.status >= 500) {
        const pending = readOutbox();
        if (!pending.some((entry) => entry.sessionId === sessionId && entry.questionNumber === questionNumber)) {
          pending.push(item);
        }
        if (writeOutbox(pending)) {
          setStatus("通信が不安定なため、回答を端末に一時保存しました。接続が戻ると自動送信します。", true);
          scheduleAutomaticRetry(5000);
        } else {
          setStatus("送信と端末保存に失敗しました。画面を閉じずに先生へ知らせてください。", true);
        }
      } else {
        setStatus(`データを受け付けられませんでした（${error.message}）。先生へ知らせてください。`, true);
      }
    }
  }

  async function finishSession({ code, sessionId }) {
    try {
      const pendingCount = await flushOutbox(code);
      if (pendingCount > 0) {
        queueFinish(sessionId);
        setStatus("回答を端末に一時保存しました。通信が戻ると自動送信します。", true);
        scheduleAutomaticRetry(5000);
        return;
      }
      await post({ action: "finish_session", participantCode: code, sessionId });
      writeFinishOutbox(readFinishOutbox().filter((id) => id !== sessionId));
      setStatus("回答データを送信しました。");
    } catch (error) {
      const reason = error.serverResult?.error;
      if (reason === "assessment_requires_answers") {
        setStatus("スキップした問題があるため、このテストは完了扱いになっていません。もう一度開始して全問に回答してください。", true);
      } else if (reason === "pretest_limit_reached" || reason === "posttest_already_submitted") {
        setStatus("このテストは別の画面ですでに完了しています。先生へ知らせてください。", true);
      } else {
        queueFinish(sessionId);
        setStatus("回答を端末に一時保存しました。通信が戻ると自動送信します。", true);
        scheduleAutomaticRetry(5000);
      }
    }
  }

  function installCodeRecovery(panel) {
    const details = document.createElement("details");
    details.className = "code-recovery";
    const summary = document.createElement("summary");
    summary.textContent = "参加コードを入力・変更する";
    const label = document.createElement("label");
    label.textContent = "先生から受け取った参加コード";
    const input = document.createElement("input");
    input.type = "password";
    input.autocomplete = "off";
    input.autocapitalize = "characters";
    input.placeholder = "ABCD-EFGH-JKLM-NPQR";
    label.append(input);
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "コードを確認して保存";
    details.append(summary, label, button);
    panel.append(details);
    details.open = !getSavedParticipantCode();
    button.addEventListener("click", async () => {
      const code = input.value.trim().toUpperCase().replace(/[\s-]/g, "");
      if (!code) return setStatus("参加コードを入力してください。", true);
      button.disabled = true;
      try {
        const result = await post({ action: "resolve_group", participantCode: code });
        const group = String(result.assignedGroup || "").toUpperCase();
        if (!["A", "B", "C", "D"].includes(group)) throw new Error("group_not_assigned");
        if (!saveParticipantCode(code)) throw new Error("storage_unavailable");
        input.value = "";
        if (document.documentElement.dataset.mode === "training") {
          if (redirectToAssignedGroup(group)) return;
          await resolveSavedTrainingGroup(group);
        } else {
          setStatus("参加コードを保存しました。事後テストを開始できます。");
        }
        details.open = false;
      } catch (error) {
        const reason = error.serverResult?.error || error.message;
        setStatus(reason === "invalid_participant_code"
          ? "参加コードを確認できません。先生と一緒に入力を確認してください。"
          : reason === "group_not_assigned"
            ? "群割付がまだ完了していません。先生に確認してください。"
            : "コードを保存できませんでした。通信とブラウザーの保存設定を確認してください。", true);
      } finally {
        button.disabled = false;
      }
    });
  }

  function initialize({ entryMode = "saved" } = {}) {
    const panel = document.querySelector("#pilotEntry");
    if (!panel) return;
    const experience = document.querySelector("#experienceSurvey");
    const isEnrollmentPage = entryMode === "pretest";
    enrollmentPage = isEnrollmentPage;
    if (experience) experience.hidden = !isEnrollmentPage;
    if (!enabled) {
      panel.hidden = false;
      setStatus("授業用Supabaseの接続設定が未完了です。先生に授業用サイトの設定を確認してください。", true);
      return;
    }
    const input = document.querySelector("#participantCode");
    const savedCode = getSavedParticipantCode();
    if (!isEnrollmentPage && document.documentElement.dataset.mode === "training") installCodeRecovery(panel);
    if (input && savedCode) input.value = savedCode;
    const hasPending = readOutbox().length > 0 || readFinishOutbox().length > 0;
    panel.hidden = !isEnrollmentPage && Boolean(savedCode) && document.documentElement.dataset.mode !== "training";
    if (isEnrollmentPage && savedCode) void restoreBaselineForm(savedCode);
    setStatus(isEnrollmentPage
      ? "参加コードと音楽経験を確認して、事前テストを開始してください。"
      : savedCode
        ? "この端末に保存された参加コードで開始できます。"
        : "参加コードがこの端末にありません。下の欄に先生から受け取ったコードを入力してください。");
    const retry = document.querySelector("#retryPilotUpload");
    if (retry) retry.hidden = readOutbox().length === 0 && readFinishOutbox().length === 0;
    retry?.addEventListener("click", async () => {
      const code = getSavedParticipantCode() || input?.value.trim();
      if (!code) return setStatus("参加コードを入力してください。", true);
      retry.disabled = true;
      const count = await flushOutbox(code);
      const finishCount = count === 0 ? await flushPendingFinishes(code) : readFinishOutbox().length;
      retry.disabled = false;
      retry.hidden = count === 0 && finishCount === 0;
      setStatus(count
        ? `未送信データが${count}件あります。通信が戻ったら再度送信してください。`
        : (finishCount ? "回答データは送信済みです。終了記録を再送できませんでした。もう一度お試しください。" : "未送信データを送信しました。"), count > 0 || finishCount > 0);
      if (count === 0 && finishCount === 0 && !enrollmentPage && panel) panel.hidden = true;
    });
    if (!isEnrollmentPage && document.documentElement.dataset.mode === "training" && savedCode) {
      void resolveSavedTrainingGroup(document.documentElement.dataset.group);
    }
    if (!isEnrollmentPage && savedCode && hasPending) void retryPendingAutomatically();
  }

  function showCodeFallback() {
    const panel = document.querySelector("#pilotEntry");
    if (!panel) return;
    panel.hidden = false;
    setStatus("参加コードを確認できません。事前テストページでコードを再入力してください。", true);
  }

  window.addEventListener("online", () => { void retryPendingAutomatically(); });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void retryPendingAutomatically();
  });

  window.PilotStudyData = {
    enabled,
    initialize,
    setStatus,
    getSavedParticipantCode,
    saveParticipantCode,
    redirectToAssignedGroup,
    startSession,
    showCodeFallback,
    submitTrial,
    finishSession,
  };
})();
