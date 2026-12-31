/* StudyTrack 2.0 gamification. XP is durable and scoped to each account. */
(() => {
  const $ = id => document.getElementById(id);
  const STORE = "stGamificationV2";
  let profileKey = "guest";
  let data = fresh();
  let loaded = false;
  const dayKey = () => {
    const d = new Date();
    return [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-");
  };
  function fresh() {
    return { xp: 0, completedTaskIds: [], focusCompletions: 0, dailyActions: {}, unlocked: [] };
  }
  function load() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORE + ":" + profileKey) || "null");
      data = { ...fresh(), ...(parsed || {}) };
      if (!Array.isArray(data.completedTaskIds)) data.completedTaskIds = [];
      if (!Array.isArray(data.unlocked)) data.unlocked = [];
      if (!data.dailyActions || typeof data.dailyActions !== "object") data.dailyActions = {};
    } catch { data = fresh(); }
    loaded = true;
    render();
  }
  function save() {
    if (!loaded) return;
    localStorage.setItem(STORE + ":" + profileKey, JSON.stringify(data));
    render();
  }
  function levelInfo() {
    const level = Math.floor(data.xp / 100) + 1;
    return { level, progress: data.xp % 100, remaining: 100 - (data.xp % 100) };
  }
  function notify(message) {
    const el = $("toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(notify.timeout);
    notify.timeout = setTimeout(() => el.classList.remove("show"), 2800);
  }
  function award(points, reason) {
    data.xp += points;
    save();
    notify(reason + "  +" + points + " XP ✨");
  }
  function unlock(id, title) {
    if (data.unlocked.includes(id)) return;
    data.unlocked.push(id);
    save();
    notify("Achievement unlocked: " + title + " 🏆");
  }
  function registerDailyAction() {
    const day = dayKey();
    if (!data.dailyActions[day]) {
      data.dailyActions[day] = true;
      award(5, "Daily check-in!");
    }
  }
  function render() {
    if (!loaded) return;
    const info = levelInfo();
    if ($("xpCount")) $("xpCount").textContent = data.xp;
    if ($("levelLabel")) $("levelLabel").textContent = "Level " + info.level + " · " + info.remaining + " XP to next";
    if ($("gameLevel")) $("gameLevel").textContent = "Level " + info.level;
    if ($("gameXpBar")) $("gameXpBar").style.width = info.progress + "%";
    if ($("gameXpProgress")) $("gameXpProgress").textContent = info.progress + " / 100 XP";
    if ($("gameXpTotal")) $("gameXpTotal").textContent = data.xp + " total XP";

    const completed = data.completedTaskIds.length;
    const focus = data.focusCompletions;
    const streak = Number(localStorage.getItem("stStreak") || 0);
    if ($("questTasks")) $("questTasks").textContent = Math.min(completed,3) + " / 3";
    if ($("questFocus")) $("questFocus").textContent = Math.min(focus,1) + " / 1";
    if ($("questStreak")) $("questStreak").textContent = (streak > 0 ? "1" : "0") + " / 1";
    if ($("dailyQuestProgress")) $("dailyQuestProgress").textContent =
      (Math.min(completed,3) + (focus > 0 ? 1 : 0) + (streak > 0 ? 1 : 0)) + " / 5 milestones";

    const badges = [
      ["badgeFirst", completed >= 1, "First finish"],
      ["badgeFive", completed >= 5, "Five finished"],
      ["badgeFocus", focus >= 1, "Focus finisher"],
      ["badgeStreak", streak >= 3, "Three-day rhythm"],
      ["badgeTen", data.xp >= 100, "Century club"],
      ["badgeLevelFive", info.level >= 5, "Level five"]
    ];
    badges.forEach(([id, earned, name]) => {
      const el = $(id);
      if (!el) return;
      el.classList.toggle("unlocked", earned);
      el.setAttribute("aria-label", name + (earned ? ", unlocked" : ", locked"));
      if (earned) el.title = name + " unlocked!";
    });
    const count = badges.filter(b => b[1]).length;
    if ($("gameBadgeCount")) $("gameBadgeCount").textContent = count + " / " + badges.length + " unlocked";
  }

  window.renderStudyTrackGamification = render;
  window.addEventListener("studytrack:task-completed", event => {
    const id = event.detail?.taskId;
    if (!id || data.completedTaskIds.includes(String(id))) return;
    data.completedTaskIds.push(String(id));
    registerDailyAction();
    award(10, "Assignment completed!");
    if (data.completedTaskIds.length >= 1) unlock("first", "First finish");
    if (data.completedTaskIds.length >= 5) unlock("five", "Five finished");
  });
  window.addEventListener("studytrack:focus-completed", () => {
    data.focusCompletions += 1;
    registerDailyAction();
    award(25, "Focus session complete!");
    if (data.focusCompletions >= 1) unlock("focus", "Focus finisher");
  });

  async function init() {
    const client = window.supabaseClient;
    if (client) {
      try {
        const { data: sessionData } = await client.auth.getSession();
        profileKey = sessionData?.session?.user?.id || "guest";
        client.auth.onAuthStateChange((_event, session) => {
          profileKey = session?.user?.id || "guest";
          load();
        });
      } catch {}
    }
    load();
  }
  init();
})();
