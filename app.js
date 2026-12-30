"use strict";

const screen = document.querySelector("#screen");
const key = "df-training-diary-v1";
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const colors = ["#55b6fd", "#32d6ba", "#9683ff", "#f087ab", "#ffae6c"];
const legacyRoutines = [
  ["Gambe A", [["Pressa 45°",3,"8–10",120],["Leg extension gamba singola",2,"10–15",90],["Leg curl seduto",2,"10–12",90],["Calf machine",3,"10–15",90],["Adductor machine",2,"12–15",75]]],
  ["Upper A", [["Panca piana con manubri",3,"6–8",120],["T-bar con supporto",3,"8–10",120],["Trazioni libere",2,"8–10",120],["Alzate laterali",2,"10–15",90],["Katana extension",2,"8–12",90],["Hammer curl",2,"8–12",90]]],
  ["Gambe B", [["SLDL con manubri",3,"6–10",120],["Hip thrust",3,"8–12",120],["Leg curl",3,"10–12",90],["Abductor machine",2,"12–15",75],["Leg extension monopodica",2,"12–15",90]]],
  ["Upper B", [["Incline chest press",3,"6–10",120],["Trazioni",3,"8–10",120],["Peck back al contrario",2,"10–15",90],["Croci ai cavi",2,"10–12",90],["Preacher curl EZ + push down",2,"8–12",60]]],
  ["Gambe C", [["Squat libero",3,"10–12",120],["Leg curl in piedi",2,"10–12",90],["Leg extension",2,"12–15",90],["Calf machine",3,"12–15",90],["Abductor machine",2,"12–15",75]]]
].map(([name, exercises], index) => ({
  name, index, exercises: exercises.map(([name, sets, reps, rest], i) => ({id: index + "-" + i, name, sets, reps, rest}))
}));

function dateKey(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n,i) => String(n).padStart(i ? 2 : 4,"0")).join("-");
}

function dateOf(day) { return new Date(day + "T12:00:00"); }
function addDays(day, amount) {
  const date = dateOf(day);
  date.setDate(date.getDate() + amount);
  return dateKey(date);
}
function monday(day) { return addDays(day, -((dateOf(day).getDay() + 6) % 7)); }
function dayDifference(a, b) { return Math.round((dateOf(a) - dateOf(b)) / 86400000); }
function format(day, options) { return dateOf(day).toLocaleDateString("en-GB", options); }
function fresh() {
  return {version:1, start:dateKey(), duration:null, moves:{}, programMoves:{}, sessions:{}, profile:{name:"Daniele",weight:"",avatar:""}, albums:{}, measurements:{}};
}
const programLaunch = "2026-12-29";

function load() {
  const initial = fresh();
  let current = initial;
  try {
    const saved = localStorage.getItem(key);
    if (saved) current = {...initial, ...JSON.parse(saved)};
    if (!saved || current.version < 2) {
      adoptProgram(current);
      localStorage.setItem(key,JSON.stringify(current));
    }
  } catch { /* The preview remains usable when storage is unavailable. */ }
  return current;
}

function adoptProgram(current) {
  const yesterday = addDays(programLaunch, -1);
  const firstWeek = monday(programLaunch);
  const end = addDays(firstWeek, 7);
  const archived = {...current.archivedSessions};
  for (const [day, session] of Object.entries(current.sessions)) {
    if (day >= firstWeek && day < end && typeof session.routine === "number") {
      archived[day] = session;
      delete current.sessions[day];
    }
  }
  if (Object.keys(archived).length) current.archivedSessions = archived;
  if (!current.sessions[yesterday]?.end) {
    if (current.sessions[yesterday]) {
      current.archivedSessions = {...current.archivedSessions, [yesterday]: current.sessions[yesterday]};
    }
    const timestamp = dateOf(yesterday).getTime();
    current.sessions[yesterday] = {routine:"push", start:timestamp, end:timestamp, manual:true, entries:entries("push", routineById("push"))};
  }
  current.version = 2;
}

let data = load();
let offlineReady = false;
let view = {tab:"Today", page:""};
let visibleWeeks = 4;
let pastWeeks = 4;
let weekObserver;
let message = "";
let moveNoticeTimer;
let lastMove = null;
let drag = null;
let suppressPointerClick = false;

const escape = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
})[char]);

function update(change, draw = true) {
  const next = structuredClone(data);
  change(next);
  try { localStorage.setItem(key, JSON.stringify(next)); }
  catch { window.alert("Could not save on this device. Check available storage and try again."); return false; }
  data = next;
  if (draw) render();
  return true;
}

function routineById(id) {
  return typeof id === "number" ? legacyRoutines[id] : program[id];
}

function plannedRoutine(id) {
  const routine = routineById(id);
  const targets = data.exerciseTargets?.[id];
  if (!targets) return routine;
  return {...routine, exercises: routine.exercises.map(x => ({...x, ...targets[x.id]}))};
}

function sessionRoutine(session) {
  const routine = savedRoutine(session);
  return {...routine, exercises: routine.exercises.map(x => {
    const entry = session.entries[x.id];
    const originalReps = session.routine === "legs-a" || session.routine === "legs-b"
      ? x.id === "calf-machine" ? "8–12" : x.reps
      : x.reps;
    return entry ? {...x, sets:entry.sets.length, reps:entry.targetReps ?? originalReps} : x;
  })};
}

function savedRoutine(session) {
  const routine = routineById(session.routine);
  if (session.routine === "legs-b" && Object.hasOwn(session.entries, "leg-press")) {
    return {...routine, exercises: routine.exercises.map(exercise =>
      exercise.id === "horizontal-leg-press"
        ? {...exercise, id: "leg-press", name: "Pressa 45°"}
        : exercise
    )};
  }
  if (session.routine === "push" && Object.hasOwn(session.entries, "machine-lateral-raise")) {
    return {...routine, exercises: routine.exercises.map(exercise =>
      exercise.id === "dumbbell-lateral-raise"
        ? {...exercise, id: "machine-lateral-raise", name: "Alzate laterali al macchinario"}
        : exercise
    )};
  }
  if (session.routine === "upper" && Object.hasOwn(session.entries, "chest-supported-tbar")) {
    return {...routine, exercises: routine.exercises.map(exercise =>
      exercise.id === "chest-supported-dumbbell-row"
        ? {id: "chest-supported-tbar", name: "T-bar con supporto al petto", sets: 3, reps: "8–10", rest: 120}
        : exercise
    )};
  }
  if (session.routine !== "pull") return routine;
  const exercises = routine.exercises.filter(x => Object.hasOwn(session.entries, x.id));
  if (Object.hasOwn(session.entries, "decline-crunch")) {
    exercises.push({id:"decline-crunch", name:"Crunch su panca declinata", sets:4, reps:"8–12",
      rest:120, restLabel:"90 sec–2 min"});
  }
  return {...routine, exercises};
}

function schedule(day) {
  if (data.sessions[day]) return data.sessions[day].routine;
  if (Object.hasOwn(data.programMoves, day)) return data.programMoves[day];
  const index = (dateOf(day).getDay() + 6) % 7;
  return programWeek[index];
}

function seven(start) { return Array.from({length:7}, (_,i) => addDays(start,i)); }
function weekNumber(day) { return Math.max(1, Math.floor(dayDifference(monday(day), monday(data.start)) / 7) + 1); }
function summary(day = dateKey()) {
  const days = seven(monday(day));
  const finished = days.map(date => data.sessions[date]).filter(s => s?.end);
  const minutes = finished.reduce((sum,s) => sum + Math.max(0,Math.round((s.end-s.start)/60000)),0);
  return {done:finished.length, total:days.filter(date => {
    const id = schedule(date);
    return id !== null && (!routineById(id).optional || data.sessions[date]?.end);
  }).length, minutes};
}
const weeklyHours = new Intl.NumberFormat("it-IT", {minimumFractionDigits:1, maximumFractionDigits:1});
function estimate(routine) {
  return Math.ceil(routine.exercises.reduce((total,x) => total + x.sets * 40 + (x.sets-1)*x.rest + 60, 0) / 60);
}
function time(minutes) { return minutes < 60 ? minutes + " min" : Math.floor(minutes/60) + "h " + minutes%60 + "m"; }
function rest(seconds) { return seconds % 60 === 0 ? seconds / 60 + " min" : seconds + " sec"; }

function title(label, back = "") {
  return `<h1>${back ? `<button class="back" data-action="${back}" aria-label="Back">‹</button>` : ""}${escape(label)}</h1>`;
}
function progress() {
  const {done,total} = summary();
  return `<div class="card"><strong>Workout Sessions</strong><p>${done} of ${total} completed</p><progress value="${done}" max="${Math.max(1,total)}"></progress></div>`;
}
function workoutCard(day, openable = false) {
  const id = schedule(day);
  if (id === null) return `<div class="card rest">☾ Rest Day</div>`;
  const session = data.sessions[day];
  const routine = session ? sessionRoutine(session) : plannedRoutine(id);
  const info = `<small>${routine.optional ? "Optional · Upper body" : routine.category || (id % 2 ? "Upper body" : "Lower body")}</small><br><strong>${routine.name}</strong><br><small>${estimate(routine)} min work sets${routine.abs ? " · Abs" : ""}</small>`;
  return `<div class="card workout row" style="--accent:${routine.color || colors[id]}">
    ${openable ? `<button class="workout-open" data-action="preview-workout" data-day="${day}" aria-label="View ${routine.name}">${info}<span aria-hidden="true"> ›</span></button>` : `<div>${info}</div>`}
    ${session?.end ? '<span class="ok">✓ Done</span>' : session ? '<small>In progress</small>' :
      (day >= dateKey() ? `<button class="grip" data-action="move" data-day="${day}" aria-label="Move ${routine.name}">⠿</button>` : '')}
  </div>`;
}
function cycleEnd(start, duration) {
  if (duration.unit === "weeks") return addDays(start, duration.amount * 7);
  const end = dateOf(start);
  const day = end.getDate();
  end.setDate(1);
  end.setMonth(end.getMonth() + duration.amount);
  const last = new Date(end.getFullYear(), end.getMonth() + 1, 0).getDate();
  end.setDate(Math.min(day,last));
  return dateKey(end);
}
function planWeekLabel(start) {
  const number = weekNumber(start);
  if (!data.duration) return `Week ${number}/X`;
  const total = Math.ceil(dayDifference(cycleEnd(data.start, data.duration), data.start) / 7);
  return `Week ${number}/${total}`;
}
function weekBlock(start) {
  const end = addDays(start,6);
  const label = format(start,{day:"numeric",month:"short"}) + " – " + format(end,{day:"numeric",month:"short"});
  const days = seven(start);
  const total = days.reduce((sum, day) => {
    const id = schedule(day);
    return id === null ? sum : sum + estimate(data.sessions[day] ? sessionRoutine(data.sessions[day]) : plannedRoutine(id));
  }, 0);
  const week = start < monday(data.start) ? "Before program" : planWeekLabel(start);
  return `<section class="week-block" data-week-start="${start}" aria-label="${label}">
    <div class="week-band row"><div><strong>${week}</strong><br><small>${label}</small></div>
      <span class="week-total" title="Estimated time for work sets and their rests, excluding warm-up">◷ Total: ${weeklyHours.format(total / 60)} h</span></div>
    ${days.map((day,i) => `<div class="day" data-drop="${day}"><small>${weekdays[i]}<br><b>${Number(day.slice(-2))}</b></small>${workoutCard(day,true)}${routineById(schedule(day))?.optional && day >= dateKey() && !data.sessions[day] ? `<button class="skip-optional" data-action="skip-optional" data-day="${day}">Skip optional workout</button>` : ""}</div>`).join("")}</section>`;
}
function plan() {
  const start = monday(dateKey());
  return `<header class="plan-header">${title("Training Calendar")}</header>
    ${message ? `<div class="card row move-status"><span class="move-confirmation" role="status"><span class="move-check" aria-hidden="true">✓</span>${escape(message)}</span>${lastMove ? '<button data-action="undo">Undo</button>' : ''}</div>` : ""}
    <button class="wide" data-action="earlier-weeks">Earlier weeks</button>
    <div id="plan-weeks">${Array.from({length:pastWeeks+visibleWeeks},(_,i) => weekBlock(addDays(start,(i-pastWeeks)*7))).join("")}</div>
    <button class="wide" id="more-weeks" data-action="more-weeks">More weeks</button>`;
}
function appendWeeks() {
  const list = screen.querySelector("#plan-weeks");
  if (!list) return;
  const start = monday(dateKey());
  const first = visibleWeeks;
  visibleWeeks += 4;
  list.insertAdjacentHTML("beforeend",Array.from({length:4},(_,i) => weekBlock(addDays(start,(first+i)*7))).join(""));
}
function prependWeeks() {
  const list = screen.querySelector("#plan-weeks");
  const original = list.firstElementChild;
  const top = original.getBoundingClientRect().top;
  const start = monday(dateKey());
  pastWeeks += 4;
  list.insertAdjacentHTML("afterbegin",Array.from({length:4},(_,i) => weekBlock(addDays(start,(i-pastWeeks)*7))).join(""));
  window.scrollBy(0, original.getBoundingClientRect().top - top);
}

function today() {
  const day = dateKey();
  const id = schedule(day);
  const session = data.sessions[day];
  const routine = id === null ? null : routineById(id);
  return title("Today") + `<div class="card row"><strong>${format(day,{weekday:"long",day:"numeric",month:"long"})}</strong><small>Week ${weekNumber(day)}</small></div>
    <div class="track">${seven(monday(day)).map(d => `<span class="${d === day ? "current" : ""}">${Number(d.slice(-2))}${data.sessions[d]?.end ? '<small class="ok"> ✓</small>' : ""}</span>`).join("")}</div>
    <h2>Today’s workout</h2>
    ${workoutCard(day)}
    ${routine ? `<button class="wide primary" data-action="start" data-day="${day}">${session?.end ? "View workout" : session ? "Resume workout" : "Start workout"}</button>` : ""}
    ${routine?.optional && !session ? `<button class="wide" data-action="skip-optional" data-day="${day}">Skip optional workout</button>` : ""}
    <h2>This week</h2>${progress()}`;
}
function blankSet() { return {kg:"", reps:"", done:false}; }
function entries(id, routine = plannedRoutine(id)) {
  return Object.fromEntries(routine.exercises.map(x => [x.id,{
    note:"", targetReps:x.reps, sets:Array.from({length:x.sets}, blankSet)
  }]));
}
function active() { return data.sessions[view.day]; }
function displayedRoutine() {
  const session = active();
  return session ? sessionRoutine(session) : plannedRoutine(schedule(view.day));
}
function workoutTiming(routine) {
  const work = estimate(routine);
  const sets = routine.exercises.reduce((total,x) => total + x.sets, 0);
  return `<p class="muted">${sets} work sets · ${work} min estimated including rests and setup. With 10 min warm-up and 5–10 min ramp-up sets: about ${work+15}–${work+20} min${routine.abs ? " before Abs" : ""}.</p>`;
}
function exerciseList() {
  const session = active();
  const routine = displayedRoutine();
  const done = x => session?.entries[x.id].sets.every(s => s.done) ?? false;
  return title(routine.name,"home") + `<h2>Exercises</h2><p class="muted">${session && !session.manual ? routine.exercises.filter(done).length + " of " + routine.exercises.length + " completed" : routine.exercises.length + " exercises"}</p>
    ${workoutTiming(routine)}
    ${routine.exercises.map((x,i) => `<button class="card row left" data-action="exercise" data-id="${x.id}">
      <span><strong>${i+1}. ${x.name}</strong><br><small>${x.sets} sets · ${escape(x.reps)} reps</small></span><span class="${done(x) ? "ok" : ""}">${done(x) ? "✓" : "›"}</span></button>`).join("")}
    ${routine.abs ? '<div class="card"><strong>Abs</strong></div>' : ""}
    ${session?.manual ? "<p>Marked complete · no sets logged</p>" :
      session?.end ? `<p>Completed · ${time(Math.round((session.end-session.start)/60000))}</p>` :
      session ? '<button class="wide primary" data-action="finish">Finish workout</button>' :
      view.day === dateKey() ? `<button class="wide primary" data-action="start" data-day="${view.day}">Start workout</button>` : ""}`;
}
const exerciseIllustrations = {
  "Hip thrust": {src:"./hip-thrust.png",alt:"Hip thrust: starting and top positions",crop:"hip-thrust"}
};
function exerciseIllustration(exercise) {
  const visual = exerciseIllustrations[exercise.name];
  if (visual) return `<figure class="exercise-illustration ${visual.crop}"><img src="${visual.src}" alt="${visual.alt}"></figure>`;
  if (exercisePosePairs.has(exercise.id)) {
    const source = `./pose-${exercise.id}.jpg`;
    return `<figure class="exercise-illustration exercise-poses">
      <figcaption class="pose-labels"><span>Start</span><span>Finish</span></figcaption>
      <img src="${source}" alt="${escape(exercise.name)} · Start (left), Finish (right)">
    </figure>`;
  }
  return "";
}

function warmupPercent(kg, workingKg) {
  const weight = Number(String(kg ?? "").trim().replace(",", "."));
  const reference = Number(String(workingKg ?? "").trim().replace(",", "."));
  return String(kg ?? "").trim() && weight >= 0 && reference > 0 &&
    Number.isFinite(weight) && Number.isFinite(reference)
    ? Math.round(weight / reference * 100) + "%" : "—";
}

function firstWorkingWeight(entry) {
  return entry.sets.find(row => {
    const kg = Number(String(row.kg).trim().replace(",", "."));
    return Number.isFinite(kg) && kg > 0;
  })?.kg;
}

function warmupWeight(percentage, reference) {
  const ratio = Number(String(percentage ?? "").replace(",", "."));
  const work = Number(String(reference ?? "").replace(",", "."));
  if (!Number.isFinite(ratio) || ratio <= 0 || !Number.isFinite(work) || work <= 0) return "";
  return String(Math.round((ratio / 100) * work * 100) / 100).replace(".", ",");
}

function warmupLoad(row, reference) {
  return row.percentage ? warmupWeight(row.percentage,reference) : row.kg;
}

function seriesTable(rows, type, disabled, previous = []) {
  const warmup = type === "warmup";
  return `<div class="table"><small>Set</small><small>${warmup ? "% work" : "Previous"}</small><small>kg</small><small>Reps</small><small>Done</small></div>
    ${rows.map((row,i) => {
      const label = `${warmup ? "Warm-up" : "Work"} set ${i+1}`;
      const comparison = warmup ? warmupPercent(row.kg,previous) :
        previous?.[i]?.done ? escape((previous[i].kg || "—") + " × " + (previous[i].reps || "—")) : "—";
      return `<div class="table"><strong>${i+1}</strong>${warmup ? `<input data-series="warmup" data-warmup-percent data-set="${i}" data-field="percentage" inputmode="decimal" aria-label="${label} percentage of work load" placeholder="${comparison}" value="${escape(row.percentage ?? "")}" ${disabled}>` : `<small>${comparison}</small>`}
        <input data-series="${type}" data-set="${i}" data-field="kg" inputmode="decimal" aria-label="${label} weight" value="${escape(warmup ? warmupLoad(row,previous) : row.kg)}" ${disabled}>
        <input data-series="${type}" data-set="${i}" data-field="reps" inputmode="numeric" aria-label="${label} reps" value="${escape(row.reps)}" ${disabled}>
        <input type="checkbox" data-series="${type}" data-set="${i}" data-field="done" aria-label="${label} done" ${row.done ? "checked" : ""} ${disabled}></div>`;
    }).join("")}`;
}

function exercise() {
  const session = active();
  const routine = displayedRoutine();
  const position = routine.exercises.findIndex(x => x.id === view.exercise);
  const x = routine.exercises[position];
  const current = session?.entries[x.id];
  const prior = Object.entries(data.sessions).filter(([day,s]) =>
    day < view.day && s.end && s.entries[x.id]?.sets.some(row => row.done)).sort(([a],[b]) => b.localeCompare(a))[0]?.[1].entries[x.id].sets;
  const disabled = session?.end ? "disabled" : "";
  return title(routine.name,"list") + `<p>Exercise ${position+1} of ${routine.exercises.length}</p>
    <div class="card workout"><h2>${x.name}</h2><small>${x.sets} sets · ${escape(x.reps)} reps</small></div>
    ${canEditTarget(x.id) ? '<button class="wide" data-action="edit-target">Edit sets &amp; reps</button>' : ""}
    <p class="muted">Rest between sets · ${escape(x.restLabel || rest(x.rest))}</p>
    ${exerciseIllustration(x)}
    ${x.technique ? `<p class="muted">${escape(x.technique)}</p>` : ""}
    ${current && !session.manual ? `
    ${!session.end || current.warmup?.length ? `<div class="card"><h2>Warm-up sets</h2>
      <p class="muted">Enter kg or a percentage of the first work-set load.</p>
      ${current.warmup?.length ? seriesTable(current.warmup,"warmup",disabled,firstWorkingWeight(current)) : ""}
      ${session.end ? "" : '<button class="wide" data-action="add-warmup">Add warm-up set</button>'}
      ${!session.end && current.warmup?.length ? '<button class="wide" data-action="remove-warmup">Remove last warm-up set</button>' : ""}
    </div>` : ""}
    <div class="card"><h2>Work sets</h2>${seriesTable(current.sets,"work",disabled,prior)}</div>
    <label>Note<textarea data-note rows="2" ${disabled}>${escape(current.note)}</textarea></label>` : ""}
    <button class="wide primary" data-action="list">All exercises</button>`;
}

function canEditTarget(exerciseId) {
  const id = schedule(view.day);
  return !active()?.end && program[id]?.exercises.some(x => x.id === exerciseId);
}

function editTarget() {
  const {day, exercise:exerciseId} = view;
  if (!canEditTarget(exerciseId)) return;
  const id = schedule(day);
  const x = displayedRoutine().exercises.find(item => item.id === exerciseId);
  dialog("Edit sets & reps", `
    <label>Sets<input name="sets" type="number" min="1" max="30" step="1" value="${x.sets}" required></label>
    <label>Target reps<input name="reps" maxlength="32" value="${escape(x.reps)}" placeholder="12–15" required></label>
    ${active() ? '<label>Apply to<select name="scope"><option value="plan">This workout and future workouts</option><option value="session">This workout only</option></select></label>' : '<p class="muted">Applies to future sessions of this workout.</p>'}`,
    form => {
      const sets = Number(form.get("sets"));
      const reps = String(form.get("reps")).trim();
      if (!Number.isInteger(sets) || sets < 1 || sets > 30 || !reps || reps.length > 32) return false;
      const session = data.sessions[day];
      if (session?.end || schedule(day) !== id) return false;
      const entry = session?.entries[exerciseId];
      if (entry?.sets.slice(sets).some(row => row.done || row.kg || row.reps)) {
        window.alert("These sets already contain entries. Clear them before reducing the set count.");
        return false;
      }
      return update(d => {
        if (!entry || form.get("scope") !== "session") {
          d.exerciseTargets ??= {};
          d.exerciseTargets[id] ??= {};
          d.exerciseTargets[id][exerciseId] = {sets, reps};
        }
        const current = d.sessions[day]?.entries[exerciseId];
        if (!current) return;
        current.targetReps = reps;
        current.sets = Array.from({length:sets}, (_,i) => current.sets[i] ?? blankSet());
      });
    });
}

function trainingReport() {
  const date = day => dateOf(day).toLocaleDateString("it-IT", {day:"numeric", month:"long", year:"numeric"});
  const lines = [["DF Training", 1], ["Programma e diario degli allenamenti", 2], ["Esportato il " + date(dateKey())]];
  const days = ["Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato", "Domenica"];
  lines.push(["Programma attuale", 2]);
  programWeek.forEach((id, i) => {
    const routine = id ? plannedRoutine(id) : null;
    lines.push([days[i] + " · " + (routine?.name ?? "Riposo") + (routine?.optional ? " (facoltativo)" : ""), 3]);
    if (!routine) return;
    for (const x of routine.exercises) {
      lines.push([`${x.name} · ${x.sets} × ${x.reps} · recupero ${x.restLabel || rest(x.rest)}`]);
      if (x.technique) lines.push([x.technique]);
    }
    if (routine.abs) lines.push(["Abs · a scelta libera"]);
  });
  const sessions = [
    ...Object.entries(data.sessions).map(([day, session]) => ({day, session, archived:false})),
    ...Object.entries(data.archivedSessions ?? {}).map(([day, session]) => ({day, session, archived:true}))
  ].sort((a,b) => a.day.localeCompare(b.day));
  lines.push(["Storico settimanale", 2]);
  if (!sessions.length) lines.push(["Nessun allenamento registrato."]);
  let week;
  for (const {day, session, archived} of sessions) {
    const start = monday(day);
    if (start !== week) {
      week = start;
      lines.push([`Settimana dal ${date(start)} al ${date(addDays(start,6))}`, 2]);
    }
    const routine = sessionRoutine(session);
    const status = session.manual ? "segnato come completato" : session.end ? "completato" : "in corso";
    lines.push([`${date(day)} · ${routine.name} · ${status}${archived ? " · archivio" : ""}`, 3]);
    let recorded = false;
    for (const x of routine.exercises) {
      const entry = session.entries[x.id];
      if (!entry) continue;
      const sets = entry.sets.map((row,i) => {
        if (!row.done && !row.kg && !row.reps) return "";
        return `Serie ${i+1}: ${row.kg || "—"} kg × ${row.reps || "—"} rip.${row.done ? " ✓" : " (senza spunta)"}`;
      }).filter(Boolean);
      const warmup = (entry.warmup ?? []).flatMap((row,i) => {
        if (!row.done && !row.kg && !row.reps && !row.percentage) return [];
        const reference = firstWorkingWeight(entry);
        const load = warmupLoad(row,reference);
        const percent = row.percentage ? row.percentage + "%" : warmupPercent(load,reference);
        return [[`Avvicinamento ${i+1}: ${load || "—"} kg × ${row.reps || "—"} rip.${percent === "—" ? "" : " · " + percent + " del carico allenante"}${row.done ? " ✓" : " (senza spunta)"}`]];
      });
      if (!sets.length && !warmup.length && !entry.note?.trim()) continue;
      recorded = true;
      lines.push([x.name, 3], ...warmup, ...sets.map(value => [value]));
      if (entry.note?.trim()) lines.push(["Note: " + entry.note]);
    }
    if (!recorded) lines.push(["Nessuna serie o nota registrata."]);
  }
  return reportDocx(lines);
}

function downloadFile(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function profile() {
  const {minutes} = summary();
  return title("Profile") + `<div class="card row"><span class="identity">${data.profile.avatar ? `<img class="avatar" alt="" src="${escape(data.profile.avatar)}">` : '<span class="avatar">DF</span>'}<strong>${escape(data.profile.name)}</strong></span><button data-action="edit" aria-label="Edit profile">✎</button></div>
    <div class="card row stats"><div><strong>${Object.values(data.sessions).filter(s => s.end).length}</strong><br><small>Workouts</small></div><div><strong>${time(minutes)}</strong><br><small>This week</small></div><div><strong>Week ${weekNumber(dateKey())}</strong><br><small>Current week</small></div></div>
    <h2>Body &amp; Performance</h2><div class="grid"><button class="card left" data-action="edit"><small>Current weight</small><br><strong>${data.profile.weight ? escape(data.profile.weight) + " kg" : "—"}</strong></button>
    <button class="card left" data-action="check">Check ›</button></div>
    <h2>Weekly Targets</h2>${progress()}
    <h2>Preferences</h2><div class="card"><p data-offline-status role="status">${offlineReady ? "Ready for offline use" : "Offline download pending"}</p><p>Apple Watch import <small>· not available in this preview</small></p><button class="wide" data-action="reset">Restart from Week 1</button>
    <button class="wide" data-action="export-pages">Export for Pages (.docx)</button><button class="wide" data-action="export">Export backup</button></div>`;
}
const measurementFields = [
  ["waist","Vita"], ["hips","Fianchi"], ["chest","Torace"],
  ["leftArm","Braccio sinistro"], ["rightArm","Braccio destro"],
  ["leftThigh","Coscia sinistra"], ["rightThigh","Coscia destra"],
  ["leftCalf","Polpaccio sinistro"], ["rightCalf","Polpaccio destro"]
];
function checkScreen() {
  return title("Check","home") +
    '<button class="card row left" data-action="albums"><strong>Check-in photos</strong><span>›</span></button>' +
    '<button class="card row left" data-action="measurements"><strong>Misurazioni</strong><span>›</span></button>';
}
function measurements() {
  const dates = Object.keys(data.measurements).sort().reverse();
  return title("Misurazioni","check") +
    '<button class="wide primary" data-action="add-measurement">Aggiungi misurazioni</button>' +
    (dates.length ? dates.map(day => `<article class="card">
      <div class="row"><strong>${dateOf(day).toLocaleDateString("it-IT",{day:"numeric",month:"short",year:"numeric"})}</strong><button data-action="edit-measurement" data-day="${day}">Modifica</button></div>
      <dl class="measurement-list">${measurementFields.filter(([id]) => data.measurements[day][id] != null).map(([id,label]) =>
        `<dt>${label}</dt><dd>${escape(data.measurements[day][id])} cm</dd>`).join("")}</dl></article>`).join("") :
      '<p class="muted">Nessuna misurazione registrata.</p>');
}
function editMeasurement(existingDay) {
  const day = existingDay || dateKey();
  const values = data.measurements[day] || {};
  const dateField = existingDay
    ? `<p>${dateOf(day).toLocaleDateString("it-IT",{day:"numeric",month:"long",year:"numeric"})}</p>`
    : `<label>Data<input type="date" name="date" value="${day}" required></label>`;
  dialog(existingDay ? "Modifica misurazioni" : "Aggiungi misurazioni", dateField +
    `<div class="grid">${measurementFields.map(([id,label]) =>
      `<label>${label} (cm)<input name="${id}" type="number" min="0.1" max="999" step="0.1" inputmode="decimal" value="${escape(values[id] ?? "")}"></label>`).join("")}</div>`,
    form => {
      const target = existingDay || String(form.get("date"));
      const entered = Object.fromEntries(measurementFields.map(([id]) => [id,form.get(id)]).filter(([,value]) => value !== ""));
      if (!Object.keys(entered).length) { window.alert("Inserisci almeno una misura."); return false; }
      return update(d => { d.measurements[target] = existingDay ? entered : {...d.measurements[target], ...entered}; });
    }, {cancel:"Annulla", save:"Salva"});
}

function albums() {
  const dates = Object.keys(data.albums).sort().reverse();
  return title("Check-in photos","check") + `<h2>Albums</h2>
    ${dates.length ? dates.map(day => `<button class="card row left" data-action="album" data-day="${day}"><span>${format(day,{day:"numeric",month:"short",year:"numeric"})}<br><small>${data.albums[day].length} photos</small></span><span>›</span></button>`).join("") : '<p class="muted">No check-ins yet.</p>'}
    <button class="wide primary" data-action="add-album">Add check-in</button>`;
}
function album() {
  const heading = format(view.album,{day:"numeric",month:"long",year:"numeric"});
  return title(heading,"albums") + `<div class="grid photos">${data.albums[view.album].map(src => `<img alt="Check-in photo" src="${escape(src)}">`).join("")}</div>`;
}
function render() {
  document.body.dataset.tab = view.tab;
  document.querySelectorAll("[data-tab]").forEach(b => {
    if (b.dataset.tab === view.tab) b.setAttribute("aria-current","page");
    else b.removeAttribute("aria-current");
  });
  stopDrag();
  weekObserver?.disconnect();
  const sub = {list:exerciseList,exercise,check:checkScreen,measurements,albums,album};
  screen.innerHTML = view.page ? sub[view.page]() : {Nutrition:() => "",Plan:plan,Today:today,Profile:profile}[view.tab]();
  const more = screen.querySelector("#more-weeks");
  if (more && "IntersectionObserver" in window) {
    weekObserver = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) appendWeeks();
    },{rootMargin:"450px"});
    weekObserver.observe(more);
  }
}

function go(page = "") {
  view.page = page;
  render();
  if (view.tab === "Plan" && !page) {
    const week = screen.querySelector(`[data-week-start="${monday(dateKey())}"]`);
    const header = screen.querySelector(".plan-header");
    window.scrollBy(0, week.getBoundingClientRect().top - header.getBoundingClientRect().height);
  } else {
    window.scrollTo(0,0);
  }
}
function dialog(label, fields, onSubmit, {cancel = "Cancel", save = "Save"} = {}) {
  const el = document.createElement("dialog");
  el.innerHTML = `<form><h2>${label}</h2>${fields}<div class="row"><button type="button" data-cancel>${cancel}</button><button class="primary" type="submit">${save}</button></div></form>`;
  document.body.append(el);
  el.querySelector("[data-cancel]").onclick = () => el.close();
  el.addEventListener("close", () => el.remove(), {once:true});
  el.querySelector("form").onsubmit = async event => {
    event.preventDefault();
    const button = el.querySelector("[type=submit]");
    button.disabled = true;
    try {
      if (await onSubmit(new FormData(event.currentTarget)) !== false) el.close();
    } catch { window.alert("This file could not be opened."); }
    finally { button.disabled = false; }
  };
  el.showModal();
}
function canMove(from, to) {
  const today = dateKey();
  return Boolean(from && to && from !== to && from >= today && to >= today &&
    !data.sessions[from] && !data.sessions[to] && schedule(from) !== null);
}
function clearMoveNotice() {
  window.clearTimeout(moveNoticeTimer);
  lastMove = null;
  message = "";
  screen.querySelector(".move-status")?.remove();
}
function showMoveNotice(text, previous = null) {
  clearMoveNotice();
  message = text;
  lastMove = previous;
  render();
  moveNoticeTimer = window.setTimeout(clearMoveNotice, 5000);
}
function move(from, to) {
  if (!canMove(from, to)) return false;
  const source = schedule(from);
  const destination = schedule(to);
  const before = {...data.programMoves};
  if (!update(d => {
    d.programMoves[from] = destination;
    d.programMoves[to] = source;
  }, false)) return false;
  const date = format(to,{weekday:"short",month:"short",day:"numeric"});
  showMoveNotice(destination === null ? "Moved to " + date : "Swapped " + routineById(source).name + " and " + routineById(destination).name, before);
  return true;
}
function selectMove(from) {
  const start = monday(dateKey());
  const choices = Array.from({length:visibleWeeks * 7}, (_,i) => addDays(start,i))
    .filter(day => canMove(from,day));
  if (!choices.length) { window.alert("No available days."); return; }
  const options = choices.map(day => {
    const id = schedule(day);
    const action = id === null ? "Move to rest day" : "Swap with " + routineById(id).name;
    return `<option value="${day}">${format(day,{weekday:"short",day:"numeric",month:"short"})} · ${action}</option>`;
  }).join("");
  dialog("Move or swap workout", `<label>Destination<select name="to" required>
    <option value="">Choose a day</option>${options}</select></label>`,
    form => move(from, form.get("to")));
}
async function photo(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1,960/Math.max(img.naturalWidth,img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1,Math.round(img.naturalWidth*scale));
    canvas.height = Math.max(1,Math.round(img.naturalHeight*scale));
    canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
    return canvas.toDataURL("image/jpeg",.76);
  } finally { URL.revokeObjectURL(url); }
}

const actions = {
  home:() => go(),
  "more-weeks":appendWeeks,
  "earlier-weeks":prependWeeks,
  check:() => go("check"),
  measurements:() => go("measurements"),
  "add-measurement":() => editMeasurement(),
  "edit-measurement":b => editMeasurement(b.dataset.day),
  move:b => selectMove(b.dataset.day),
  "skip-optional":b => {
    const day = b.dataset.day;
    if (day < dateKey() || data.sessions[day] || !routineById(schedule(day))?.optional) return;
    const previous = {...data.programMoves};
    if (!update(d => {d.programMoves[day] = null;}, false)) return;
    if (view.tab === "Plan") showMoveNotice("Optional workout skipped", previous);
    else render();
  },
  undo:() => {
    if (!lastMove) return;
    if (update(d => {d.programMoves=lastMove;}, false)) showMoveNotice("Move undone");
  },
  "preview-workout":b => {
    const day = b.dataset.day;
    if (schedule(day) === null) return;
    view.day = day;
    go("list");
  },
  start:b => {
    const day = b.dataset.day;
    const id = schedule(day);
    if (id === null) return;
    if (!data.sessions[day] && !update(d => {
      d.sessions[day] = {routine:id,start:Date.now(),end:null,entries:entries(id)};
    },false)) return;
    clearMoveNotice();
    view.day = day;
    go("list");
  },
  list:() => go("list"),
  "edit-target":editTarget,
  "add-warmup":() => {
    const session = active();
    if (!session || session.end || !session.entries[view.exercise]) return;
    update(d => {
      const entry = d.sessions[view.day].entries[view.exercise];
      (entry.warmup ??= []).push(blankSet());
    });
  },
  "remove-warmup":() => {
    const session = active();
    const row = session?.entries[view.exercise]?.warmup?.at(-1);
    if (!row || session.end) return;
    if ((row.done || row.kg || row.reps || row.percentage) && !window.confirm("Remove the last warm-up set?")) return;
    update(d => {d.sessions[view.day].entries[view.exercise].warmup.pop();});
  },
  exercise:b => {view.exercise = b.dataset.id;go("exercise");},
  finish:() => {
    const count = Object.values(active().entries).flatMap(entry => entry.sets).filter(s => s.done).length;
    if (!count) {window.alert("Mark at least one set as done before finishing.");return;}
    if (window.confirm("Save this workout?") && update(d => {d.sessions[view.day].end=Date.now();},false)) go();
  },
  edit:() => dialog("Edit profile", `
    <label>Name<input name="name" maxlength="60" required value="${escape(data.profile.name)}"></label>
    <label>Weight in kg<input name="weight" type="number" min="0.1" max="999" step="0.1" value="${escape(data.profile.weight)}"></label>
    <label>Profile picture<input name="avatar" type="file" accept="image/*"></label>
    <fieldset class="duration-fields"><legend>Program duration</legend>
      <label>Duration<input name="duration" type="number" min="1" max="104" step="1" inputmode="numeric" placeholder="Not set" value="${data.duration?.amount ?? ""}"></label>
      <label>Unit<select name="duration-unit"><option value="weeks" ${data.duration?.unit === "weeks" ? "selected" : ""}>Weeks</option><option value="months" ${data.duration?.unit !== "weeks" ? "selected" : ""}>Months</option></select></label>
    </fieldset>`, async form => {
      const file = form.get("avatar");
      const avatar = file.size ? await photo(file) : data.profile.avatar;
      const rawDuration = form.get("duration");
      const duration = rawDuration === "" ? null : {amount:Number(rawDuration), unit:form.get("duration-unit")};
      return update(d => {
        d.profile = {name:String(form.get("name")).trim() || "Daniele",weight:String(form.get("weight")),avatar};
        d.duration = duration;
      });
    }),
  albums:() => go("albums"),
  album:b => {view.album=b.dataset.day;go("album");},
  "add-album":() => dialog("Add check-in", `
    <label>Date<input type="date" name="date" value="${dateKey()}" required></label>
    <label>Photos<input type="file" name="images" accept="image/*" multiple required></label>`, async form => {
      const day = String(form.get("date"));
      const list = await Promise.all(form.getAll("images").filter(f => f.size).map(photo));
      if (!list.length) return false;
      return update(d => {d.albums[day]=(d.albums[day] || []).concat(list);});
    }),
  reset:() => {
    if (window.confirm("Restart the counter from Week 1? Your workouts stay in history."))
      update(d => {d.start=dateKey();});
  },
  "export-pages":() => downloadFile(trainingReport(), "DF-Training-programma-" + dateKey() + ".docx"),
  export:() => downloadFile(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}), "df-training-" + dateKey() + ".json")
};

document.addEventListener("click", event => {
  if (suppressPointerClick && event.detail > 0) return;
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.tab) {view={tab:button.dataset.tab,page:""};go();return;}
  if (button.dataset.action) actions[button.dataset.action]?.(button);
});
screen.addEventListener("input", event => {
  if (view.page !== "exercise" || !active() || active().end) return;
  const input = event.target;
  if (input.hasAttribute("data-note")) update(d => { d.sessions[view.day].entries[view.exercise].note=input.value; },false);
  if (input.dataset.field) {
    const value = input.type === "checkbox" ? input.checked : input.value;
    const type = input.dataset.series === "warmup" ? "warmup" : "sets";
    if (!update(d => {
      const row = d.sessions[view.day].entries[view.exercise][type][Number(input.dataset.set)];
      row[input.dataset.field] = value;
      if (type === "warmup" && input.dataset.field === "kg") row.percentage = "";
      if (type === "warmup" && input.dataset.field === "percentage" && value) row.kg = "";
    },false)) {
      render();
      return;
    }
    const entry = active().entries[view.exercise];
    const reference = firstWorkingWeight(entry);
    screen.querySelectorAll("[data-warmup-percent]").forEach((field,i) => {
      const row = entry.warmup[i];
      field.placeholder = warmupPercent(row.kg,reference);
      if (field !== input) field.value = row.percentage ?? "";
      const kg = screen.querySelector(`[data-series="warmup"][data-set="${i}"][data-field="kg"]`);
      if (kg && kg !== input) kg.value = warmupLoad(row,reference);
    });
  }
});
function dropTarget(x, y, day) {
  const row = document.elementFromPoint(x, y)?.closest("[data-drop]");
  return row && canMove(day, row.dataset.drop) ? row : null;
}

function stopDrag() {
  if (!drag) return;
  cancelAnimationFrame(drag.frame);
  drag.preview?.remove();
  drag.card.classList.remove("drag-source");
  document.body.classList.remove("reordering");
  drag.target?.classList.remove("drop-ready");
  drag = null;
}

function drawDrag() {
  if (!drag?.preview) return;
  const headerBottom = screen.querySelector(".plan-header").getBoundingClientRect().bottom;
  const navTop = document.querySelector("nav").getBoundingClientRect().top;
  const edge = 56;
  if (drag.y > navTop - edge) {
    window.scrollBy(0, Math.min(20, (drag.y - navTop + edge) / 3));
  } else if (drag.y < headerBottom + edge) {
    window.scrollBy(0, -Math.min(20, (headerBottom + edge - drag.y) / 3));
  }

  drag.preview.style.transform = `translate3d(${drag.x - drag.offsetX}px, ${drag.y - drag.offsetY}px, 0)`;
  const target = dropTarget(drag.x, drag.y, drag.day);
  if (target !== drag.target) {
    drag.target?.classList.remove("drop-ready");
    target?.classList.add("drop-ready");
    drag.target = target;
  }
  drag.frame = requestAnimationFrame(drawDrag);
}

screen.addEventListener("pointerdown", event => {
  const grip = event.target.closest(".grip");
  if (event.button !== 0 || drag || !grip || view.tab !== "Plan") return;
  const card = grip.closest(".workout");
  const rect = card.getBoundingClientRect();
  drag = {
    id:event.pointerId, day:grip.dataset.day, card, rect,
    x:event.clientX, y:event.clientY,
    offsetX:event.clientX-rect.left, offsetY:event.clientY-rect.top
  };
  grip.setPointerCapture(event.pointerId);
});

screen.addEventListener("pointermove", event => {
  if (drag?.id !== event.pointerId) return;
  drag.x = event.clientX;
  drag.y = event.clientY;
  if (drag.preview || Math.hypot(drag.x-drag.rect.left-drag.offsetX, drag.y-drag.rect.top-drag.offsetY) < 9) return;
  drag.preview = drag.card.cloneNode(true);
  drag.preview.classList.add("drag-preview");
  drag.preview.style.width = drag.rect.width + "px";
  drag.preview.inert = true;
  drag.preview.setAttribute("aria-hidden", "true");
  document.body.append(drag.preview);
  drag.card.classList.add("drag-source");
  document.body.classList.add("reordering");
  drawDrag();
});

screen.addEventListener("pointerup", event => {
  if (drag?.id !== event.pointerId) return;
  const {day, preview} = drag;
  const target = preview && dropTarget(event.clientX,event.clientY,day);
  stopDrag();
  if (!preview) return;
  suppressPointerClick = true;
  window.setTimeout(() => { suppressPointerClick = false; }, 0);
  if (target) move(day,target.dataset.drop);
});

for (const type of ["pointercancel", "lostpointercapture"]) {
  screen.addEventListener(type, event => {
    if (drag?.id === event.pointerId) stopDrag();
  });
}
window.addEventListener("blur", stopDrag);
let currentDay = dateKey();
function refreshDate() {
  const now = dateKey();
  if (now === currentDay) return;
  currentDay = now;
  if (!view.page) render();
}
document.addEventListener("visibilitychange",refreshDate);
window.setInterval(refreshDate,30000);
render();
const splash = document.querySelector("#splash");
if (splash) {
  window.setTimeout(() => {
    splash.classList.add("splash-dismiss");
    window.setTimeout(() => splash.remove(), 220);
  }, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 3000);
}
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("./sw.js").then(() => navigator.serviceWorker.ready).then(() => {
    offlineReady = true;
    const status = screen.querySelector("[data-offline-status]");
    if (status) status.textContent = "Ready for offline use";
  }).catch(error => console.warn("Offline setup unavailable",error));
}
