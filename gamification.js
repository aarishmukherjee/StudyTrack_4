/* StudyTrack 2.0: encouraging, account-scoped gamification.
   XP is awarded for meaningful actions, never for repeatedly toggling a task. */
(() => {
  const $ = id => document.getElementById(id);
  const STORE = "stGamificationV1";
  let profileKey = "guest";
  let data = { xp: 0, completedIds: [], focusCompletions: 0, unlocked: [], lastAwardDay: "" };
  const today = () => new Date().toLocaleDateString("en-CA");

  function load() {
    try {
      data = { ...data, ...JSON.parse(localStorage.getItem(STORE + ":" + profileKey) || "{}") };
    } catch {}
    render();
  }
  function save() {
    localStorage.setItem(STORE + ":" + profileKey, JSON.stringify(data));
    render();
  }
  function levelInfo(xp) {
    const level = Math.floor(xp / 100) + 1;
    return { level, inLevel: xp % 100, next: 100 - (xp % 100) };
  }
  function award(points, reason) {
    data.xp += points;
    save();
    if (typeof window.toast === "function") window.toast(reason + "  +" + points + " XP ✨");
    else {
      const toast = $("toast");
      if (toast) { toast.textContent = reason + "  +" + points + " XP ✨"; toast.classList.add("show"); }
    }
  }
  function unlock(id, title) {
    if (data.unlocked.includes(id)) return;
    data.unlocked.push(id);
    save();
    if (typeof window.toast === "function") window.toast("Achievement unlocked: " + title + " 🏆");
  }
  function render() {
    const xp = data.xp;
    const info = levelInfo(xp);
    const xpEl = $("xpCount");
    const levelEl = $("levelLabel");
    if (xpEl) xpEl.textContent = xp;
    if (levelEl) levelEl.textContent = "Level " + info.level + " · " + info.next + " XP to next";
    const level = $("gameLevel");
    const bar = $("gameXpBar");
    const progress = $("gameXpProgress");
    const total = $("gameXpTotal");
    if (level) level.textContent = "Level " + info.level;
    if (bar) bar.style.width = info.inLevel + "%";
    if (progress) progress.textContent = info.inLevel + " / 100 XP";
    if (total) total.textContent = xp + " total XP";
    const completed = data.completedIds.length;
    const focus = data.focusCompletions;
    const streak = Number(localStorage.getItem("stStreak") || 0);
    const questTasks = $("questTasks");
    const questFocus = $("questFocus");
    const questStreak = $("questStreak");
    if (questTasks) questTasks.textContent = Math.min(completed, 3) + " / 3";
    if (questFocus) questFocus.textContent = Math.min(focus, 1) + " / 1";
    if (questStreak) questStreak.textContent = (streak >= 1 ? "1" : "0") + " / 1";
    const daily = $("dailyQuestProgress");
    if (daily) daily.textContent = (Math.min(completed,3) + (focus ? 1 : 0) + (streak ? 1 : 0)) + " / 5 milestones";
    const badges = [
      ["badgeFirst", completed >= 1, "First finish"],
      ["badgeFive", completed >= 5, "Five finished"],
      ["badgeFocus", focus >= 1, "Focus finisher"],
      ["badgeStreak", streak >= 3, "Three-day rhythm"],
      ["badgeTen", xp >= 100, "Century club"],
      ["badgeLevelFive", info.level >= 5, "Level five"]
    ];
    badges.forEach(([id, earned, name]) => {
      const el = $(id);
      if (!el) return;
      el.classList.toggle("unlocked", earned);
      el.setAttribute("aria-label", name + (earned ? ", unlocked" : ", locked"));
    });
    const count = badges.filter(b => b[1]).length;
    const badgeCount = $("gameBadgeCount");
    if (badgeCount) badgeCount.textContent = count + " / " + badges.length + " unlocked";
  }

  async function identifyProfile() {
    try {
      const client = window.supabaseClient;
      if (client) {
        const { data: { session } } = await client.auth.getSession();
        profileKey = session?.user?.id || "guest";
        client.auth.onAuthStateChange((_event, session) => {
          profileKey = session?.user?.id || "guest";
          load();
        });
      }
    } catch {}
    load();
  }

  document.addEventListener("change", event => {
    const checkbox = event.target;
    if (!checkbox.matches(".task-check") || !checkbox.checked) return;
    const task = checkbox.closest(".task");
    const title = task?.querySelector(".task-info strong")?.textContent?.trim() || "";
    const key = title + "|" + (task?.querySelector(".task-info small")?.textContent || "");
    if (data.completedIds.includes(key)) return;
    data.completedIds.push(key);
    award(10, "Assignment completed!");
    if (data.completedIds.length === 1) unlock("first", "First finish");
    if (data.completedIds.length >= 5) unlock("five", "Five finished");
  }, true);

  const status = $("timerStatus");
  if (status) {
    new MutationObserver(() => {
      if (!status.textContent.includes("Focus session complete")) return;
      const stamp = today() + "|" + Date.now();
      if (data.lastFocusStamp === stamp) return;
      data.lastFocusStamp = stamp;
      data.focusCompletions += 1;
      award(25, "Focus session complete!");
      if (data.focusCompletions === 1) unlock("focus", "Focus finisher");
    }).observe(status, { childList: true, characterData: true, subtree: true });
  }

  // Keep the dashboard's existing streak logic; reward the first active day once.
  const streakChip = $("streakCount");
  if (streakChip) new MutationObserver(() => {
    const day = today();
    if (Number(streakChip.textContent) > 0 && data.lastStreakReward !== day) {
      data.lastStreakReward = day;
      award(5, "Daily check-in!");
      if (Number(streakChip.textContent) >= 3) unlock("streak", "Three-day rhythm");
    }
  }).observe(streakChip, { childList: true, characterData: true, subtree: true });

  identifyProfile();
})();
