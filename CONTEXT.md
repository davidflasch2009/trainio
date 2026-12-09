# Trainio

Workout tracker for strength training (with cardio and heart values). This glossary fixes the terms used to talk about and plan Trainio. German UI words in brackets.

## Look

**Design** (Design):
A selectable overall look under Appearance → Design with its own character (shape, type, material, motion, not just color).
_Avoid_: theme, skin, style

**Mode** (Modus):
Light, Dark or Automatic: the brightness variant of a design.
_Avoid_: theme, color scheme

**Signature** (Markenzeichen):
A behaviour only one design has, such as the spotlight on the focused set during a workout.
_Avoid_: special feature

**Base** (Basis):
The shared look every design builds on: components, grid, spacing, type sizes, chart style.
_Avoid_: base layout, design system

**Accent** (Akzentfarbe):
The signal color for actions and highlights within a design.
_Avoid_: primary color

**Fine-tuning** (Feinanpassung):
The page at the end of Appearance that overrides a design's defaults (corners, type, density, tab bar, own accent), per design.
_Avoid_: expert settings, advanced

## Planning

**Workout** (Workout):
A saved exercise list for one training day, with sets, reps, rest and notes per exercise. Called `template` in code, so it is not confused with a recorded workout.
_Avoid_: routine, template (in the UI)

**Training plan** (Trainingsplan):
Which workout is done on which weekday; one plan is active and drives "today" and "next" on Start.
_Avoid_: schedule (in the UI), program

**Plan analysis** (Plan-Analyse):
The check of a training plan from its planned working sets: push/pull and legs/upper balance, how often each primary muscle is trained, recovery between days, and volume per day.
_Avoid_: plan score

## Evaluation

**Workout score** (Workout-Score):
The rating of the strength part of a single workout from 0 to 100 (progress since last time, completion, effort, PR bonus).
_Avoid_: score (alone)

**Trainio score** (Trainio-Score):
The estimated development of strength and muscle over a fixed look-back, 0 to 100 with plain words, measured against what the current phase asks for.
_Avoid_: gains score, progress score, muscle growth (as a measure)

**Body area** (Körperbereich):
One of the 7 coarse areas the Trainio score is broken down by (chest, back, shoulders, arms, front legs, glutes and back legs, trunk); groups several muscle groups.
_Avoid_: muscle group (for these areas), core

**Training experience** (Trainingserfahrung):
How long someone has trained strength regularly; sets which strength gain counts as good.
_Avoid_: training age, level

**Phase** (Phase):
A named time span with a type (bulk, cut, maintain, other) that evaluations can refer to.
_Avoid_: cycle, block
