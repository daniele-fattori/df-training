"use strict";

const program = Object.fromEntries([
  ["push", "Push", "Upper body", "#32d6ba", [
    ["dumbbell-lateral-raise", "Alzate laterali con manubri", 3, "10–12", 90],
    ["flat-dumbbell-press", "Spinte su panca piana con manubri", 3, "6–8", 180, "2–3 min"],
    ["horizontal-cable-fly", "Croci ai cavi ad altezza petto", 3, "8–10", 120, "", "In piedi, con i gomiti leggermente piegati. Chiudi le maniglie davanti allo sterno seguendo un arco quasi orizzontale."],
    ["shoulder-press", "Shoulder press", 3, "8–10", 120],
    ["katana-extension", "Katana extension", 4, "8–12", 90, "", "Presa Vulken o due corde lunghe."]
  ]],
  ["pull", "Pull", "Upper body", "#55b6fd", [
    ["overhand-pulldown", "Lat machine a presa prona", 3, "6–8", 180, "2–3 min"],
    ["one-arm-row", "Rematore unilaterale con manubrio", 3, "8–10", 120, "60 sec tra i lati"],
    ["hammer-curl", "Hammer curl", 3, "8–12", 90, "", "Esegui con entrambi i manubri contemporaneamente."],
    ["incline-reverse-fly", "Croci inverse con manubri su panca inclinata", 3, "8–10", 120, "90 sec–2 min", "Appoggia il petto alla panca. Lascia partire i manubri sotto le spalle e apri le braccia verso l’esterno."],
    ["preacher-curl", "Preacher curl con bilanciere EZ", 3, "8–10", 90]
  ]],
  ["legs-a", "Legs A", "Lower body", "#9683ff", [
    ["back-squat", "Squat con bilanciere", 3, "6–8", 180, "2–3 min"],
    ["romanian-deadlift", "Stacco rumeno", 3, "6–10", 180, "2–3 min"],
    ["bulgarian-split-squat", "Affondi bulgari", 2, "8–10 per lato", 120],
    ["hip-abductor", "Abductor machine", 2, "10–15", 90],
    ["calf-machine", "Calf machine", 4, "12–15", 90]
  ]],
  ["legs-b", "Legs B", "Lower body", "#f087ab", [
    ["horizontal-leg-press", "Pressa orizzontale", 3, "6–10", 180, "2–3 min"],
    ["seated-leg-curl", "Leg curl seduto", 3, "8–12", 120],
    ["leg-extension", "Leg extension", 3, "8–12", 120, "90 sec–2 min"],
    ["hip-adductor", "Adductor machine", 2, "10–15", 90],
    ["calf-machine", "Calf machine", 4, "12–15", 90]
  ]],
  ["upper", "Upper Recall", "Upper body", "#ffae6c", [
    ["cable-lateral-raise", "Alzate laterali unilaterali al cavo", 2, "8–12", 120, "60 sec tra i lati"],
    ["incline-chest-press", "Incline chest press", 3, "6–8", 180, "2–3 min"],
    ["chest-supported-dumbbell-row", "Rematore con manubri su panca inclinata", 3, "8–10", 120, "", "Appoggia il petto alla panca e lascia scendere i manubri sotto le spalle. Tira i gomiti indietro verso i fianchi, poi ridiscendi con controllo."],
    ["low-cable-fly", "Croci ai cavi dal basso", 2, "8–10", 120, "", "Seduto su panca a circa 75°, porta le maniglie dal basso verso l’alto."],
    ["neutral-pulldown", "Lat machine con triangolo", 2, "8–10", 120],
    ["preacher-curl", "Preacher curl con bilanciere EZ", 3, "8–10", 120, "60 sec prima del pushdown", "Alterna una serie di curl e una di pushdown. Registra le serie dei due esercizi separatamente."],
    ["rope-pushdown", "Pushdown con Vulken", 3, "8–10", 120, "60 sec prima del curl", "Usa due corde lunghe se la presa Vulken non è disponibile."]
  ]]
].map(([id, name, category, color, rows]) => [id, {
  name, category, color, optional: id === "upper", abs: id === "legs-a" || id === "legs-b",
  exercises: rows.map(([id, name, sets, reps, rest, restLabel, technique]) =>
    ({id, name, sets, reps, rest, restLabel, technique}))
}]));

const programWeek = ["push", "legs-a", "pull", null, "legs-b", "upper", null];

const exercisePosePairs = new Set(
  ["decline-crunch", "chest-supported-tbar", "machine-lateral-raise", "leg-press", ...Object.values(program).flatMap(routine => routine.exercises.map(exercise => exercise.id))]
);
