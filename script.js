/* ==========================================
   STUDY TRACK
   Add your Supabase details below.
========================================== */

const SUPABASE_URL = "https://nvdjyvqibbqlnlzhkzxp.supabase.co";
const SUPABASE_KEY = "sb_publishable_Vx_w0wUn2OU7L1fx6zBwxw_OZuZXryV";

const supabaseReady =
  SUPABASE_URL.startsWith("https://") &&
  !SUPABASE_URL.includes("YOUR_") &&
  !SUPABASE_KEY.includes("YOUR_");

const supabaseClient = supabaseReady
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
  : null;
window.supabaseClient = supabaseClient;

const $ = id => document.getElementById(id);

let currentUser = null;
let assignments = [];
let activeFilter = "active";
let authMode = "signin";
let selectedMinutes = Math.min(180, Math.max(1, Number(localStorage.getItem("stFocusDuration")) || 25));
let selectedMode = "focus";
let timerSeconds = selectedMinutes * 60;
let timerInterval = null;
let focusSessions = Number(localStorage.getItem("stFocusSessions") || 0);
let toastTimeout;
let editingTaskId = null;

const quotes = [
  // Original quotes already in StudyTrack.
  ["You don't have to be perfect. You just have to begin.", "A little reminder"],
  ["Great things are done by a series of small things brought together.", "Vincent van Gogh"],
  ["Believe you can and you're halfway there.", "Theodore Roosevelt"],
  ["It always seems impossible until it's done.", "Nelson Mandela"],
  ["Success is the sum of small efforts repeated day in and day out.", "Robert Collier"],
  ["The secret of getting ahead is getting started.", "Mark Twain"],
  ["You are capable of more than you know.", "A little reminder"],
  ["Start where you are. Use what you have. Do what you can.", "Arthur Ashe"],
  ["It does not matter how slowly you go as long as you do not stop.", "Confucius"],

  // Personal quotes supplied by Aarish.
  ["Don't chase success. Chase excellence and success will chase you.", "Aarish Mukherjee"],
  ["Be someone your younger self would look up to.", "Amay Bhardwaj"],
  ["You miss 100% of the shots you don't take.", "Michael Jordan"],

  // Film quote.
  ["It ain't about how hard you hit. It's about how hard you can get hit and keep moving forward.", "Rocky Balboa, Rocky Balboa"],
  ["I'm gonna make him an offer he can't refuse.", "The Godfather"],

  // Real athlete quotes.
  ["Everything negative, pressure, challenges, is all an opportunity for me to rise.", "Kobe Bryant"],
  ["A champion is defined not by their wins but by how they can recover when they fall.", "Serena Williams"],
  ["Be the hardest working person you can be. That's how you separate yourself from the competition.", "Stephen Curry"],
  ["You have to be able to accept failure to get better.", "LeBron James"],
  ["Obstacles don't have to stop you. If you run into a wall, don't turn around and give up. Figure out how to climb it, go through it, or work around it.", "Michael Jordan"]
];

function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => el.classList.remove("show"), 2800);
}

function localKey() {
  return currentUser ? `stAssignments_${currentUser.id}` : "stAssignments_guest";
}

function readLocalAssignments() {
  try {
    return JSON.parse(localStorage.getItem(localKey()) || "[]");
  } catch {
    return [];
  }
}

function writeLocalAssignments() {
  localStorage.setItem(localKey(), JSON.stringify(assignments));
}

function makeId() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function todayString() {
  const d = new Date();
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function daysUntilDue(value) {
  if (!value) return Infinity;
  const today = Date.parse(todayString() + "T00:00:00");
  const due = Date.parse(value + "T00:00:00");
  return Math.round((due - today) / 86400000);
}

function isDueSoon(value) {
  const days = daysUntilDue(value);
  return days >= 0 && days <= 3;
}

function dateLabel(value) {
  if (!value) return "No due date";
  const date = new Date(`${value}T12:00:00`);
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function safeText(value) {
  return String(value ?? "");
}

/* ---------- Assignments and cloud sync ---------- */

async function loadAssignments() {
  if (!currentUser || !supabaseClient) {
    assignments = readLocalAssignments();
    assignments.forEach(task => { if (!task.completed && isDueSoon(task.due)) task.priority = "High"; });
    writeLocalAssignments();
    renderAssignments();
    return;
  }

  const { data, error } = await supabaseClient
    .from("assignments")
    .select("*")
    .eq("user_id", currentUser.id)
    .order("created_at", { ascending: false });

  if (error) {
    console.error(error);
    toast("Couldn't load cloud assignments. Showing this browser's saved list.");
    assignments = readLocalAssignments();
  } else {
    assignments = (data || []).map(row => ({
      id: row.id,
      title: row.title,
      subject: row.subject,
      due: row.due_date,
      priority: row.priority,
      completed: row.completed,
      createdAt: row.created_at
    }));
  }
  assignments.forEach(task => { if (!task.completed && isDueSoon(task.due)) task.priority = "High"; });
  const urgent = assignments.filter(task => !task.completed && isDueSoon(task.due) && task.priority === "High");
  if (currentUser && urgent.length) {
    await Promise.all(urgent.map(task => supabaseClient.from("assignments").update({ priority: "High" }).eq("id", task.id).eq("user_id", currentUser.id)));
  }
  renderAssignments();
}

async function saveTask(task) {
  if (!task.completed && isDueSoon(task.due)) task.priority = "High";
  if (!currentUser || !supabaseClient) {
    const index = assignments.findIndex(item => item.id === task.id);
    if (index >= 0) assignments[index] = task;
    else assignments.unshift(task);
    writeLocalAssignments();
    renderAssignments();
    return true;
  }

  const record = {
    id: task.id,
    user_id: currentUser.id,
    title: task.title,
    subject: task.subject,
    due_date: task.due,
    priority: task.priority,
    completed: task.completed
  };

  const { error } = await supabaseClient.from("assignments").upsert(record);
  if (error) {
    console.error(error);
    toast("Couldn't save that assignment. Please try again.");
    return false;
  }
  await loadAssignments();
  return true;
}

async function deleteTask(taskId) {
  if (!confirm("Delete this assignment?")) return;

  if (currentUser && supabaseClient) {
    const { error } = await supabaseClient
      .from("assignments")
      .delete()
      .eq("id", taskId)
      .eq("user_id", currentUser.id);

    if (error) {
      console.error(error);
      toast("Couldn't delete that assignment.");
      return;
    }
  } else {
    assignments = assignments.filter(task => task.id !== taskId);
    writeLocalAssignments();
  }

  assignments = assignments.filter(task => task.id !== taskId);
  renderAssignments();
  toast("Assignment deleted.");
}

function priorityRank(priority) {
  return priority === "High" ? 0 : priority === "Normal" ? 1 : 2;
}

function renderAssignments() {
  const list = $("taskList");
  list.replaceChildren();

  let visible = assignments.filter(task => {
    if (activeFilter === "active") return !task.completed;
    if (activeFilter === "completed") return task.completed;
    return true;
  });

  const sort = $("sortSelect").value;
  visible.sort((a, b) => {
    if (sort === "priority") return priorityRank(a.priority) - priorityRank(b.priority);
    if (sort === "newest") return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    return String(a.due || "").localeCompare(String(b.due || ""));
  });

  if (!visible.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    const symbol = document.createElement("span");
    symbol.textContent = "✦";
    const heading = document.createElement("strong");
    heading.textContent = activeFilter === "completed"
      ? "No completed assignments yet."
      : activeFilter === "active"
        ? "You're all caught up!"
        : "Your workspace is clear!";
    const description = document.createElement("p");
    description.textContent = "Add an assignment to get started.";
    empty.append(symbol, heading, description);
    list.append(empty);
  }

  visible.forEach(task => {
    const item = document.createElement("div");
    item.className = `task${task.completed ? " completed" : ""}`;

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "task-check";
    checkbox.checked = Boolean(task.completed);
    checkbox.setAttribute("aria-label", `Complete ${task.title}`);
    checkbox.addEventListener("change", () => toggleTask(task.id, checkbox.checked));

    const info = document.createElement("div");
    info.className = "task-info";
    const title = document.createElement("strong");
    title.textContent = task.title;
    const details = document.createElement("small");
    const isOverdue = !task.completed && Boolean(task.due) && task.due < todayString();
    details.textContent = isOverdue
      ? `${task.subject} · Was due ${dateLabel(task.due)}`
      : `${task.subject} · Due ${dateLabel(task.due)}`;
    info.append(title, details);

    if (isOverdue) {
      const overdue = document.createElement("span");
      overdue.className = "overdue-badge";
      overdue.textContent = "OVERDUE";
      overdue.setAttribute("aria-label", "This assignment is overdue");
      item.classList.add("overdue-task");
      item.append(checkbox, info, overdue);
    }

    const priority = document.createElement("span");
    priority.className = `priority ${task.priority}`;
    priority.textContent = task.priority;

    const actions = document.createElement("div");
    actions.className = "task-actions";

    const edit = document.createElement("button");
    edit.className = "task-action";
    edit.type = "button";
    edit.textContent = "✎";
    edit.title = "Edit assignment";
    edit.setAttribute("aria-label", `Edit ${task.title}`);
    edit.addEventListener("click", () => editTask(task.id));

    const remove = document.createElement("button");
    remove.className = "task-action";
    remove.type = "button";
    remove.textContent = "×";
    remove.title = "Delete assignment";
    remove.setAttribute("aria-label", `Delete ${task.title}`);
    remove.addEventListener("click", () => deleteTask(task.id));

    actions.append(edit, remove);
    if (item.classList.contains("overdue-task")) {
      item.append(priority, actions);
    } else {
      item.append(checkbox, info, priority, actions);
    }
    list.append(item);
  });

  updateStats();
}

async function toggleTask(id, completed) {
  const task = assignments.find(item => item.id === id);
  if (!task) return;

  const wasCompleted = task.completed;
  task.completed = completed;

  if (!currentUser || !supabaseClient) {
    writeLocalAssignments();
  } else {
    const { error } = await supabaseClient
      .from("assignments")
      .update({ completed })
      .eq("id", id)
      .eq("user_id", currentUser.id);

    if (error) {
      task.completed = wasCompleted;
      toast("Couldn't update assignment.");
      renderAssignments();
      return;
    }
  }

  if (!wasCompleted && completed) {
    window.dispatchEvent(new CustomEvent("studytrack:task-completed", { detail: { taskId: id } }));
    activeFilter = "completed";
    toast("Assignment completed! +10 XP ⭐");
  } else if (wasCompleted && !completed) {
    activeFilter = "active";
  }
  document.querySelectorAll(".filter-tab").forEach(tab => {
    tab.classList.toggle("active", tab.dataset.filter === activeFilter);
  });
  renderAssignments();
}

function editTask(id) {
  const task = assignments.find(item => item.id === id);
  if (!task) return;

  const newTitle = prompt("Edit assignment name:", task.title);
  if (newTitle === null) return;
  const trimmed = newTitle.trim();
  if (!trimmed) return toast("Assignment name can't be empty.");

  task.title = trimmed;
  saveTask(task);
  toast("Assignment updated.");
}

$("assignmentForm").addEventListener("submit", async event => {
  event.preventDefault();

  const title = $("taskInput").value.trim();
  if (!title) return;

  const task = {
    id: makeId(),
    title,
    subject: $("subjectInput").value,
    due: $("dueInput").value,
    priority: isDueSoon($("dueInput").value) ? "High" : $("priorityInput").value,
    completed: false,
    createdAt: new Date().toISOString()
  };

  const button = $("assignmentForm").querySelector("button[type='submit']");
  button.disabled = true;
  const success = await saveTask(task);
  button.disabled = false;

  if (success) {
    $("assignmentForm").reset();
    toast("Assignment added!");
  }
});

document.querySelectorAll(".filter-tab").forEach(button => {
  button.addEventListener("click", () => {
    activeFilter = button.dataset.filter;
    document.querySelectorAll(".filter-tab").forEach(tab => {
      tab.classList.toggle("active", tab === button);
    });
    renderAssignments();
  });
});
$("sortSelect").addEventListener("change", renderAssignments);

/* ---------- Stats, XP and achievements ---------- */

function completedCount() {
  return assignments.filter(task => task.completed).length;
}

function getStreak() {
  return Number(localStorage.getItem("stStreak") || 0);
}

function setStreak() {
  const today = todayString();
  const last = localStorage.getItem("stLastActive");
  if (last === today) return;

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const y = new Date(yesterday.getTime() - yesterday.getTimezoneOffset() * 60000)
    .toISOString().slice(0, 10);

  const next = last === y ? getStreak() + 1 : 1;
  localStorage.setItem("stStreak", String(next));
  localStorage.setItem("stLastActive", today);
}

function updateStats() {
  const total = assignments.length;
  const done = completedCount();
  const today = todayString();
  const soon = assignments.filter(task => {
    if (task.completed || !task.due) return false;
    const diff = (new Date(`${task.due}T00:00:00`) - new Date(`${today}T00:00:00`)) / 86400000;
    return diff >= 0 && diff <= 3;
  }).length;
  const percent = total ? Math.round(done / total * 100) : 0;
  const xp = done * 10 + focusSessions * 25;
  const level = Math.floor(xp / 100) + 1;

  $("totalCount").textContent = total;
  $("doneCount").textContent = done;
  $("dueCount").textContent = soon;
  $("taskCount").textContent = `${total} task${total === 1 ? "" : "s"}`;
  $("progressPercent").textContent = `${percent}%`;
  $("progressBar").style.width = `${percent}%`;
  $("progressCaption").textContent = total === 0
    ? "Every task is a fresh start."
    : done === total
      ? "Amazing! Everything is complete."
      : `${done} of ${total} assignments completed. Keep going!`;
  $("xpCount").textContent = xp;
  $("levelLabel").textContent = `Level ${level} learner`;
  $("streakCount").textContent = getStreak();

  updateAchievements(done);
  if (typeof window.renderStudyTrackGamification === "function") window.renderStudyTrackGamification();
}

function updateAchievements(done) {
  const unlocked = [
    ["achievementFirst", done >= 1],
    ["achievementFive", done >= 5],
    ["achievementFocus", focusSessions >= 1],
    ["achievementStreak", getStreak() >= 3]
  ];

  let count = 0;
  unlocked.forEach(([id, yes]) => {
    $(id).classList.toggle("unlocked", yes);
    if (yes) count++;
  });
  $("achievementCount").textContent = `${count} / 4 unlocked`;
}

/* ---------- Focus timer ---------- */

function showTimer() {
  const mins = Math.floor(timerSeconds / 60);
  const secs = timerSeconds % 60;
  $("timerDisplay").textContent =
    `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  document.title = timerInterval
    ? `${$("timerDisplay").textContent} · Study Track`
    : "Study Track | Your space to make progress";
}

function stopTimer() {
  clearInterval(timerInterval);
  timerInterval = null;
  $("startTimer").textContent = selectedMode === "focus" ? "Start studying" : "Start break";
  showTimer();
}

function selectTimer(minutes, mode = "focus") {
  stopTimer();
  selectedMinutes = Math.min(180, Math.max(1, Number(minutes) || 1));
  selectedMode = mode;
  timerSeconds = selectedMinutes * 60;

  if (mode === "focus") {
    $("focusDuration").value = selectedMinutes;
    localStorage.setItem("stFocusDuration", String(selectedMinutes));
  }

  document.querySelectorAll(".timer-mode").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.mode === mode &&
      (mode !== "focus" || Number(button.dataset.minutes) === 25 && selectedMinutes === 25)
    );
  });
  $("timerStatus").textContent = mode === "focus" ? "Ready when you are." : "Take a moment to recharge.";
  $("startTimer").textContent = mode === "focus" ? "Start studying" : "Start break";
  showTimer();
}

document.querySelectorAll(".timer-mode").forEach(button => {
  button.addEventListener("click", () => {
    const mode = button.dataset.mode || (Number(button.dataset.minutes) === 25 ? "focus" : "break");
    selectTimer(Number(button.dataset.minutes), mode);
  });
});

$("focusDuration").value = selectedMinutes;
$("focusDuration").addEventListener("change", event => {
  const value = Number(event.target.value);
  if (!Number.isInteger(value) || value < 1 || value > 180) {
    event.target.value = selectedMinutes;
    toast("Choose a focus time from 1 to 180 minutes.");
    return;
  }
  selectTimer(value, "focus");
});

$("startTimer").addEventListener("click", () => {
  if (timerInterval) {
    stopTimer();
    $("timerStatus").textContent = "Paused. Take your time.";
    return;
  }

  $("startTimer").textContent = "Pause";
  $("timerStatus").textContent = "Study session in progress. Keep going!";
  timerInterval = setInterval(() => {
    timerSeconds--;
    showTimer();

    if (timerSeconds <= 0) {
      stopTimer();
      if (selectedMode === "focus") {
        focusSessions++;
        localStorage.setItem("stFocusSessions", String(focusSessions));
        window.dispatchEvent(new CustomEvent("studytrack:focus-completed"));
        setStreak();
        updateStats();
        toast("Focus session complete! +25 XP 🎉");
        $("timerStatus").textContent = "Focus session complete. Take a break!";
      } else {
        toast("Break finished. Ready for another round?");
        $("timerStatus").textContent = "Break finished. Ready when you are.";
      }
      timerSeconds = selectedMinutes * 60;
      showTimer();
    }
  }, 1000);
});

$("resetTimer").addEventListener("click", () => {
  stopTimer();
  timerSeconds = selectedMinutes * 60;
  $("timerStatus").textContent = "Timer reset.";
  showTimer();
});

/* ---------- Quotes ---------- */

function newQuote() {
  const quote = quotes[Math.floor(Math.random() * quotes.length)];
  $("quoteText").textContent = `"${quote[0]}"`;
  $("quoteAuthor").textContent = quote[1];
}
$("newQuote").addEventListener("click", newQuote);

/* ---------- Theme and uploaded background ---------- */

const themeColors = {
  cloud: "#f4f7fc",
  ocean: "#dceeff",
  cherry: "#ffe0e0",
  sakura: "#ffe5ef",
  mint: "#ddf5e9",
  peach: "#ffe8d6",
  lemon: "#fff5cc",
  sky: "#ddf7fa",
  midnight: "#20283b",
  plum: "#302744"
};

function applyTheme(name, customColor) {
  const color = customColor || themeColors[name] || themeColors.cloud;
  document.body.dataset.theme = name;
  document.documentElement.style.setProperty("--bg", color);
  localStorage.setItem("stTheme", name);
  if (customColor) localStorage.setItem("stCustomColor", customColor);
  else localStorage.removeItem("stCustomColor");

  document.querySelectorAll(".theme-choice").forEach(button => {
    button.classList.toggle("active", button.dataset.theme === name);
  });
}

document.querySelectorAll(".theme-choice").forEach(button => {
  button.addEventListener("click", () => {
    applyTheme(button.dataset.theme);
    removeUploadedBackground(false);
  });
});

$("customColor").addEventListener("input", event => {
  applyTheme("custom", event.target.value);
  removeUploadedBackground(false);
});

function restoreTheme() {
  const saved = localStorage.getItem("stTheme") || "cloud";
  const custom = localStorage.getItem("stCustomColor");
  if (saved === "custom" && custom) {
    $("customColor").value = custom;
    applyTheme("custom", custom);
  } else {
    applyTheme(saved);
  }
}
restoreTheme();

/* Store the selected image in IndexedDB, so larger images do not fill localStorage. */
const DB_NAME = "StudyTrackBackgrounds";
const DB_STORE = "images";

function openBackgroundDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(DB_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function saveBackground(blob) {
  const db = await openBackgroundDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, "readwrite");
    tx.objectStore(DB_STORE).put(blob, "background");
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

async function getBackground() {
  const db = await openBackgroundDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, "readonly");
    const request = tx.objectStore(DB_STORE).get("background");
    request.onsuccess = () => { db.close(); resolve(request.result || null); };
    request.onerror = () => { db.close(); reject(request.error); };
  });
}

async function deleteBackground() {
  const db = await openBackgroundDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, "readwrite");
    tx.objectStore(DB_STORE).delete("background");
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

let backgroundUrl = null;

async function restoreBackground() {
  try {
    const blob = await getBackground();
    if (blob) setBackgroundImage(blob);
  } catch (error) {
    console.warn("Background could not be restored", error);
  }
}

function setBackgroundImage(blob) {
  if (backgroundUrl) URL.revokeObjectURL(backgroundUrl);
  backgroundUrl = URL.createObjectURL(blob);
  document.body.style.backgroundImage = `linear-gradient(#ffffff38,#ffffff38),url("${backgroundUrl}")`;
  document.body.classList.add("has-background");
}

async function removeUploadedBackground(clearStore = true) {
  if (backgroundUrl) URL.revokeObjectURL(backgroundUrl);
  backgroundUrl = null;
  document.body.style.backgroundImage = "";
  document.body.classList.remove("has-background");
  if (clearStore) {
    try { await deleteBackground(); } catch (error) { console.warn(error); }
  }
}

$("backgroundInput").addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;

  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    toast("Please choose a JPG, PNG, or WebP image.");
    event.target.value = "";
    return;
  }
  if (file.size > 8 * 1024 * 1024) {
    toast("That image is too large. Choose one under 8 MB.");
    event.target.value = "";
    return;
  }

  try {
    await saveBackground(file);
    setBackgroundImage(file);
    toast("Your background is ready! ✨");
  } catch (error) {
    console.error(error);
    toast("Couldn't save that background in this browser.");
  }
  event.target.value = "";
});

$("removeBackground").addEventListener("click", async () => {
  await removeUploadedBackground(true);
  toast("Uploaded background removed.");
});

/* ---------- Authentication ---------- */

function dismissIntro() {
  $("introScreen").classList.add("hidden");
  document.querySelector(".app-shell").classList.remove("intro-locked");
}

$("introGuest").addEventListener("click", dismissIntro);
$("introSignIn").addEventListener("click", () => { dismissIntro(); showAuth("signin"); });
$("introSignUp").addEventListener("click", () => { dismissIntro(); showAuth("signup"); });

function showAuth(mode = "signin") {
  if (!supabaseClient) {
    toast("Add your Supabase project URL and public key in script.js first.");
    return;
  }
  setAuthMode(mode);
  $("authModal").classList.remove("hidden");
  $("authEmail").focus();
}

function closeAuth() {
  $("authModal").classList.add("hidden");
  $("authMessage").textContent = "";
  $("authForm").reset();
}

function setAuthMode(mode) {
  authMode = mode;
  const signup = mode === "signup";
  $("authTitle").textContent = signup ? "Create your account." : "Welcome back.";
  $("authDescription").textContent = signup
    ? "Your free study space is waiting."
    : "Sign in to continue your progress.";
  $("authSubmit").textContent = signup ? "Create free account" : "Sign in";
  $("authNameLabel").classList.toggle("hidden", !signup);
  $("authName").classList.toggle("hidden", !signup);
  $("authName").required = signup;
  $("authPassword").autocomplete = signup ? "new-password" : "current-password";
  $("forgotPassword").classList.toggle("hidden", signup);
  document.querySelectorAll(".auth-tab").forEach(button => {
    button.classList.toggle("active", button.dataset.authMode === mode);
  });
  $("authMessage").textContent = "";
  $("authMessage").classList.remove("success");
}

document.querySelectorAll(".auth-tab").forEach(button => {
  button.addEventListener("click", () => setAuthMode(button.dataset.authMode));
});
$("topAuthButton").addEventListener("click", () => {
  if (currentUser) signOut();
  else showAuth("signin");
});
$("accountButton").addEventListener("click", () => {
  if (currentUser) signOut();
  else showAuth("signin");
});
$("closeAuth").addEventListener("click", closeAuth);
$("authModal").addEventListener("click", event => {
  if (event.target === $("authModal")) closeAuth();
});

$("authForm").addEventListener("submit", async event => {
  event.preventDefault();
  if (!supabaseClient) return;

  const email = $("authEmail").value.trim();
  const password = $("authPassword").value;
  const name = $("authName").value.trim();
  const button = $("authSubmit");

  button.disabled = true;
  button.textContent = "Please wait...";
  $("authMessage").textContent = "";
  $("authMessage").classList.remove("success");

  try {
    if (authMode === "signup") {
      const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: {
          data: { display_name: name },
          // Return confirmation links to the exact page currently hosting StudyTrack.
          emailRedirectTo: window.location.origin + window.location.pathname
        }
      });
      if (error) throw error;

      if (data.session) {
        await handleSignedIn(data.user);
        closeAuth();
        toast("Account created. Welcome to Study Track!");
      } else {
        $("authMessage").classList.add("success");
        $("authMessage").textContent = "Account created! Check your email to confirm, then sign in.";
      }
    } else {
      const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
      if (error) throw error;
      await handleSignedIn(data.user);
      closeAuth();
      toast("Welcome back!");
    }
  } catch (error) {
    $("authMessage").textContent = error.message || "Something went wrong. Please try again.";
  } finally {
    button.disabled = false;
    button.textContent = authMode === "signup" ? "Create free account" : "Sign in";
  }
});

$("forgotPassword").addEventListener("click", async () => {
  if (!supabaseClient) return;
  const email = $("authEmail").value.trim();
  if (!email) {
    $("authMessage").textContent = "Enter your email address first.";
    return;
  }

  const redirectTo = `${window.location.origin}${window.location.pathname}`;
  const { error } = await supabaseClient.auth.resetPasswordForEmail(email, { redirectTo });
  $("authMessage").textContent = error
    ? error.message
    : "If an account exists for that email, a password reset link will be sent.";
  $("authMessage").classList.toggle("success", !error);
});

async function handleSignedIn(user) {
  currentUser = user;
  const name = user.user_metadata?.display_name || user.email?.split("@")[0] || "Student";
  $("greeting").textContent = `Welcome back, ${name}! ✦`;
  $("accountName").textContent = name;
  $("accountStatus").textContent = "Signed in";
  $("accountAvatar").textContent = name.slice(0, 1).toUpperCase();
  $("topAuthButton").textContent = "Sign out";
  await loadAssignments();
}

async function signOut() {
  if (!supabaseClient || !currentUser) return;
  const { error } = await supabaseClient.auth.signOut();
  if (error) return toast(error.message);

  currentUser = null;
  $("greeting").textContent = "Make today count. ✦";
  $("accountName").textContent = "Guest student";
  $("accountStatus").textContent = "Your study space";
  $("accountAvatar").textContent = "S";
  $("topAuthButton").textContent = "Sign in / Sign up";
  await loadAssignments();
  toast("Signed out. Your guest list is still on this device.");
}

async function initializeAuth() {
  if (!supabaseClient) {
    $("accountStatus").textContent = "Guest mode";
    $("topAuthButton").textContent = "Sign in / Sign up";
    return;
  }

  const { data: { session } } = await supabaseClient.auth.getSession();
  if (session?.user) {
    $("introGuest").textContent = "Continue to dashboard";
    await handleSignedIn(session.user);
  }

  supabaseClient.auth.onAuthStateChange((_event, session) => {
    if (session?.user && (!currentUser || currentUser.id !== session.user.id)) {
      handleSignedIn(session.user);
    } else if (!session && currentUser) {
      currentUser = null;
      $("accountName").textContent = "Guest student";
      $("accountStatus").textContent = "Guest mode";
      $("accountAvatar").textContent = "S";
      $("topAuthButton").textContent = "Sign in / Sign up";
      loadAssignments();
    }
  });
}

/* ---------- Startup ---------- */

$("todayDate").textContent = new Date().toLocaleDateString(undefined, {
  weekday: "long", month: "long", day: "numeric"
});
$("year").textContent = new Date().getFullYear();

setStreak();
newQuote();
renderAssignments();
showTimer();
restoreBackground();
initializeAuth();
