import type { Exercise } from "./exercises.ts";

/** 36 muscle regions, finer than the 16 groups, each with the group it belongs to; their names are
 * UI text (`region.<key>`). */
export const regions = [
  ["brust_o", "Brust"],
  ["brust_m", "Brust"],
  ["brust_u", "Brust"],
  ["serratus", "Brust"],
  ["delt_v", "Schulter"],
  ["delt_s", "Schulter"],
  ["delt_h", "Hintere Schulter"],
  ["rotatoren", "Hintere Schulter"],
  ["bizeps", "Bizeps"],
  ["brachialis", "Bizeps"],
  ["trizeps_l", "Trizeps"],
  ["trizeps_s", "Trizeps"],
  ["unterarm_f", "Unterarme"],
  ["unterarm_e", "Unterarme"],
  ["trap_o", "Trapez"],
  ["trap_m", "Trapez"],
  ["trap_u", "Trapez"],
  ["rhomboiden", "Rücken"],
  ["lat", "Rücken"],
  ["teres", "Rücken"],
  ["ruecken_u", "Unterer Rücken"],
  ["bauch_o", "Bauch"],
  ["bauch_u", "Bauch"],
  ["obliques", "Bauch"],
  ["hueftbeuger", "Bauch"],
  ["quad_rf", "Quadrizeps"],
  ["quad_vl", "Quadrizeps"],
  ["quad_vm", "Quadrizeps"],
  ["adduktoren", "Adduktoren"],
  ["abduktoren", "Abduktoren"],
  ["gluteus", "Gesäß"],
  ["hamstrings_l", "Beinbeuger"],
  ["hamstrings_m", "Beinbeuger"],
  ["waden", "Waden"],
  ["soleus", "Waden"],
  ["tibialis", "Waden"],
] as const;
export type Region = (typeof regions)[number][0];
export const regionKeys = regions.map(([k]) => k);
export const groupOf = new Map<Region, string>(regions);

const cache = new Map<string, Map<Region, number>>();

/** The regions an exercise trains: its main muscle counts 1, helpers 0.5, refined by name and aliases. */
export function exerciseRegions(ex: Exercise | undefined) {
  if (!ex) return new Map<Region, number>();
  const key = `${ex.id}|${ex.muscleGroups.join(",")}|${ex.name}`;
  const known = cache.get(key);
  if (known) return known;
  const n = [ex.name, ...ex.aliases].join(" ").trim().toLowerCase().replaceAll(/\s+/g, " ");
  const has = (re: RegExp) => re.test(n);
  const out = new Map<Region, number>();
  const add = (list: readonly Region[], w: number) => {
    for (const r of list) out.set(r, Math.max(out.get(r) ?? 0, w));
  };
  ex.muscleGroups.forEach((m, i) => {
    const w = i === 0 ? 1 : 0.5;
    switch (m) {
      case "Brust":
        if (has(/schräg|incline|von unten|low to high|landmine/)) {
          add(["brust_o"], w);
          add(["brust_m"], w * 0.5);
        } else if (has(/negativ|decline|dip|von oben|high to low/)) {
          add(["brust_u"], w);
          add(["brust_m"], w * 0.5);
        } else {
          add(["brust_m"], w);
          add(["brust_o", "brust_u"], w * 0.5);
        }
        if (has(/liegestütz|push.?up|pullover|plus|serratus/)) add(["serratus"], w * 0.5);
        break;
      case "Schulter":
        if (has(/außenrot|aussenrot|innenrot|external rot|internal rot|rotator|cuban/))
          add(["rotatoren"], w);
        else if (has(/seitheb|lateral|upright|aufrecht/)) add(["delt_s"], w);
        else if (has(/front raise|frontheb/)) add(["delt_v"], w);
        else if (has(/bank|bench|dip|liegestütz|push.?up|fly|flie|brust|chest|floor/))
          add(["delt_v"], w);
        else if (has(/arnold/)) add(["delt_v", "delt_s"], w);
        else {
          add(["delt_v"], w);
          add(["delt_s"], w * 0.6);
          add(["serratus"], w * 0.3);
        }
        if (has(/upright|aufrecht/)) add(["trap_o"], w * 0.5);
        break;
      case "Hintere Schulter":
        add(["delt_h"], w);
        add(["rotatoren"], w * 0.5);
        if (has(/face|reverse|butterfly|fly|flie|pull.?apart/))
          add(["trap_m", "rhomboiden"], w * 0.4);
        break;
      case "Bizeps":
        if (has(/hammer|neutral|seil|rope|cross.?body|zottman/)) {
          add(["brachialis"], w);
          add(["bizeps"], w * 0.6);
        } else if (has(/reverse|obergriff|overhand|pronated/)) {
          add(["brachialis"], w);
          add(["unterarm_e"], w * 0.5);
          add(["bizeps"], w * 0.4);
        } else {
          add(["bizeps"], w);
          add(["brachialis"], w * 0.4);
        }
        break;
      case "Trizeps":
        if (has(/über.?kopf|overhead|french|skull|stirn|liegend|lying|katana|jm press|tate/)) {
          add(["trizeps_l"], w);
          add(["trizeps_s"], w * 0.6);
        } else {
          add(["trizeps_s"], w);
          add(["trizeps_l"], w * 0.6);
        }
        break;
      case "Unterarme":
        if (has(/reverse|strecker|extension|obergriff/)) add(["unterarm_e"], w);
        else {
          add(["unterarm_f"], w);
          add(["unterarm_e"], w * 0.4);
        }
        break;
      case "Rücken":
        if (has(/pullover|straight.?arm|überzug/)) {
          add(["lat"], w);
          add(["teres"], w * 0.7);
          add(["serratus"], w * 0.4);
        } else if (has(/lat|klimm|pull.?up|chin|pulldown|latzug|hang/)) {
          add(["lat"], w);
          add(["teres"], w * 0.8);
          add(["rhomboiden", "trap_u"], w * 0.4);
        } else if (has(/rudern|row|face|reverse|seal|pendlay|meadows/)) {
          add(["rhomboiden", "trap_m"], w);
          add(["lat"], w * 0.8);
          add(["teres"], w * 0.6);
          add(["trap_u", "delt_h"], w * 0.4);
        } else if (has(/kreuzheb|deadlift|rack/)) {
          add(["trap_m", "rhomboiden", "lat"], w * 0.6);
          add(["trap_o"], w * 0.4);
        } else {
          add(["lat"], w);
          add(["rhomboiden", "trap_m"], w * 0.7);
          add(["teres"], w * 0.6);
        }
        break;
      case "Trapez":
        if (has(/y.?raise|y.?heb|prone y|lower trap/)) add(["trap_u"], w);
        else if (
          has(/shrug|schulterheb|farmer|carry|clean|snatch|umsetz|reiß|upright|aufrecht|rack/)
        )
          add(["trap_o"], w);
        else if (has(/face|reverse|rudern|row|pull.?apart|fly/)) {
          add(["trap_m", "rhomboiden"], w);
          add(["trap_u"], w * 0.5);
        } else {
          add(["trap_o"], w);
          add(["trap_m"], w * 0.6);
        }
        break;
      case "Unterer Rücken":
        add(["ruecken_u"], w);
        break;
      case "Bauch":
        if (has(/twist|side|seit|oblique|woodchop|pallof|bicycle|copenhagen|suitcase/))
          add(["obliques"], w);
        else if (
          has(
            /leg raise|beinheb|knee raise|knieheb|hanging|l.?sit|v.?up|mountain|reverse crunch|dragon/,
          )
        ) {
          add(["bauch_u"], w);
          add(["hueftbeuger"], w * 0.75);
          add(["bauch_o"], w * 0.5);
        } else if (has(/plank|stütz|hollow|ab wheel|rollout|bear/)) {
          add(["bauch_o", "bauch_u"], w);
          add(["obliques"], w * 0.7);
        } else {
          add(["bauch_o"], w);
          add(["bauch_u"], w * 0.6);
          if (has(/sit.?up|situp/)) add(["hueftbeuger"], w * 0.5);
        }
        break;
      case "Quadrizeps":
        if (has(/beinstreck|leg extension|extension|sissy/)) {
          add(["quad_rf"], w);
          add(["quad_vl", "quad_vm"], w * 0.8);
        } else if (has(/eng|narrow|heel|ferse|cyclist|spanish|step/)) {
          add(["quad_vm"], w);
          add(["quad_vl"], w * 0.8);
          add(["quad_rf"], w * 0.6);
        } else {
          add(["quad_vl", "quad_vm"], w);
          add(["quad_rf"], w * 0.6);
        }
        if (has(/sumo|ausfall|lunge|split|bulgarian|goblet|step/)) add(["adduktoren"], 0.5);
        break;
      case "Gesäß":
        add(["gluteus"], w);
        if (
          has(
            /abduk|hip thrust|bridge|split|lunge|ausfall|bulgarian|step|kickback|monster|band walk|einbeinig|single leg|pistol/,
          )
        )
          add(["abduktoren"], 0.5);
        break;
      case "Beinbeuger":
        if (has(/sitzend|seated|nordic/)) {
          add(["hamstrings_m"], w);
          add(["hamstrings_l"], w * 0.8);
        } else add(["hamstrings_l", "hamstrings_m"], w);
        break;
      case "Adduktoren":
        add(["adduktoren"], w);
        break;
      case "Abduktoren":
        add(["abduktoren"], w);
        break;
      case "Waden":
        if (has(/tibialis|tib raise|schienbein/)) add(["tibialis"], w);
        else if (has(/sitzend|seated/)) add(["soleus"], w);
        else if (
          has(/stehend|standing|einbeinig|single|beinpresse|press|jump|seil|steigung|incline/)
        ) {
          add(["waden"], w);
          add(["soleus"], w * 0.5);
        } else add(["waden", "soleus"], w);
        break;
    }
  });
  cache.set(key, out);
  return out;
}

/** Weighted work sets per region in these workouts. */
export function regionSets(
  rows: readonly { exerciseWeightedSets: Record<string, number> }[],
  exercise: (id: string) => Exercise | undefined,
) {
  const out = new Map<Region, number>(regionKeys.map((k) => [k, 0]));
  for (const w of rows)
    for (const [id, n] of Object.entries(w.exerciseWeightedSets))
      for (const [r, weight] of exerciseRegions(exercise(id)))
        out.set(r, (out.get(r) ?? 0) + n * weight);
  return out;
}

/** Sets per muscle and week by research: from about 4 a muscle grows measurably, more brings more with
 * diminishing returns, above about 20 hardly anything. */
export const volumeBand = (v: number) =>
  v < 4 ? "low" : v < 10 ? "effective" : v <= 20 ? "high" : "veryHigh";
