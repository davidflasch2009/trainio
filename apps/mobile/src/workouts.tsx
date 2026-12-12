import { dayNumber, isoDate } from "@trainio/core/dates";
import { keyOf } from "@trainio/core/docs";
import { kindOf } from "@trainio/core/exercises";
import { startDraft } from "@trainio/core/draft";
import { recentBodyWeight, type Model } from "@trainio/core/model";
import { contextOf } from "@trainio/core/save";
import { newId } from "@trainio/core/store";
import {
  mondayIndex,
  templateMinutes,
  withoutTemplate,
  type Plan,
  type Template,
} from "@trainio/core/templates";
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { workoutDraft } from "./draft.ts";
import { t } from "./i18n.ts";
import { Icon } from "./icon.tsx";
import { ActionMenu, type MenuItem } from "./menu.tsx";
import { openPlanAnalysis } from "./plan-analysis.tsx";
import { rawDoc, saveSettings, store, useModel } from "./store.ts";
import { usePalette, type Palette } from "./theme.ts";
import { days, wd, weekday } from "./week.ts";

/** Starts a workout from a template, as the web app does. */
export function startWorkout(model: Model, template: Template) {
  const ctx = contextOf(model, Date.now(), newId);
  workoutDraft.set(
    startDraft(
      { template, planId: model.settings.activePlanId || null },
      ctx,
      recentBodyWeight(model, dayNumber(isoDate())),
    ),
  );
}

const openTemplate = (id: string) => router.push({ pathname: "/template/[id]", params: { id } });
const openPlan = (id: string) => router.push({ pathname: "/plan/[id]", params: { id } });

function duplicate(collection: "templates" | "plans", id: string, name: string) {
  const now = Date.now();
  void store.put(
    Object.assign({}, rawDoc(collection, id), {
      name: t("copyOf", { name }),
      createdAt: now,
      updatedAt: now,
    }),
    keyOf(collection, newId()),
  );
}

const confirmDelete = (name: string, remove: () => void) =>
  Alert.alert(t("menu.delete"), name, [
    { text: t("dialog.cancel"), style: "cancel" },
    { text: t("menu.delete"), style: "destructive", onPress: remove },
  ]);

function deleteTemplate(model: Model, template: Template) {
  confirmDelete(template.name, () => {
    for (const p of model.plans.filter((x) => x.schedule.includes(template.id)))
      void store.put(
        Object.assign({}, rawDoc("plans", p.id), {
          schedule: withoutTemplate(p.schedule, template.id),
          updatedAt: Date.now(),
        }),
        keyOf("plans", p.id),
      );
    void store.remove({ id: keyOf("templates", template.id) });
  });
}

function deletePlan(model: Model, plan: Plan) {
  confirmDelete(plan.name, () => {
    void store.remove({ id: keyOf("plans", plan.id) });
    if (model.settings.activePlanId === plan.id)
      void saveSettings({ activePlanId: model.plans.find((p) => p.id !== plan.id)?.id ?? "" });
  });
}

function newPlan(model: Model) {
  if (!model.templates.length) {
    Alert.alert(t("plan.workoutFirst"));
    openTemplate("new");
    return;
  }
  openPlan("new");
}

type Menu = { title: string; items: (MenuItem | false)[]; pick: (key: string) => void };

const templateMenu = (model: Model, template: Template): Menu => ({
  title: template.name,
  items: [
    { key: "start", label: t("menu.start"), icon: "play" },
    { key: "edit", label: t("menu.edit"), icon: "edit" },
    { key: "dup", label: t("menu.duplicate"), icon: "copy" },
    { key: "del", label: t("menu.delete"), icon: "trash", danger: true },
  ],
  pick: (key) => {
    if (key === "start") startWorkout(model, template);
    else if (key === "edit") openTemplate(template.id);
    else if (key === "dup") duplicate("templates", template.id, template.name);
    else if (key === "del") deleteTemplate(model, template);
  },
});

const planMenu = (model: Model, plan: Plan): Menu => ({
  title: plan.name,
  items: [
    plan.id !== model.settings.activePlanId && {
      key: "active",
      label: t("plan.setActive"),
      icon: "flag",
    },
    { key: "analyze", label: t("plan.analyzeFull"), icon: "chart" },
    { key: "edit", label: t("menu.edit"), icon: "edit" },
    { key: "dup", label: t("menu.duplicate"), icon: "copy" },
    { key: "del", label: t("menu.delete"), icon: "trash", danger: true },
  ],
  pick: (key) => {
    if (key === "active") void saveSettings({ activePlanId: plan.id });
    else if (key === "analyze") openPlanAnalysis(plan.name, plan.schedule);
    else if (key === "edit") openPlan(plan.id);
    else if (key === "dup") duplicate("plans", plan.id, plan.name);
    else if (key === "del") deletePlan(model, plan);
  },
});

function Head({ title, action, c }: { title: string; action?: ReactNode; c: Palette }) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginTop: 8,
      }}
    >
      <Text style={{ color: c.text, fontSize: 22, fontWeight: "700" }}>{title}</Text>
      {action}
    </View>
  );
}

function Link({ label, onPress, c }: { label: string; onPress: () => void; c: Palette }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{ minHeight: 40, justifyContent: "center", paddingHorizontal: 4 }}
    >
      <Text style={{ color: c.accentText, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}

function Button({
  icon,
  label,
  onPress,
  c,
  primary = false,
}: {
  icon: "plus" | "calendar" | "play" | "heart";
  label: string;
  onPress: () => void;
  c: Palette;
  primary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        backgroundColor: primary ? c.btnBg : "transparent",
        borderRadius: c.radius,
        paddingVertical: 12,
        paddingHorizontal: 14,
      }}
    >
      <Icon name={icon} size={18} color={primary ? c.btnFg : c.text} />
      <Text style={{ color: primary ? c.btnFg : c.text, fontWeight: "700" }}>{label}</Text>
    </Pressable>
  );
}

function Empty({
  title,
  text,
  children,
  c,
}: {
  title: string;
  text: string;
  children: ReactNode;
  c: Palette;
}) {
  return (
    <View style={{ ...c.card, padding: 20, gap: 8, alignItems: "center" }}>
      <Text style={{ color: c.text, fontWeight: "700", fontSize: 16 }}>{title}</Text>
      <Text style={{ color: c.textDim, textAlign: "center" }}>{text}</Text>
      {children}
    </View>
  );
}

function MenuButton({ label, onPress, c }: { label: string; onPress: () => void; c: Palette }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" }}
    >
      <Icon name="dots" size={20} color={c.textDim} />
    </Pressable>
  );
}

/** Training without a running workout: the weekly plan and the user's workouts. */
export function Workouts({ today }: { today: number }) {
  const c = usePalette();
  const model = useModel();
  const [menu, setMenu] = useState<Menu | null>(null);
  const plan = model.activePlan;
  const others = model.plans.filter((x) => !plan || x.id !== plan.id);
  const td = mondayIndex(today);
  const planned = (id: string | null) => (id ? (model.templateById.get(id) ?? null) : null);
  const isCardio = (id: string) => kindOf(model.exerciseById.get(id)) === "cardio";
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{ gap: 10, padding: 16 }}
    >
      <Head
        title={t("plan.title")}
        action={
          plan ? (
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Link
                label={t("plan.analyze")}
                onPress={() => openPlanAnalysis(plan.name, plan.schedule)}
                c={c}
              />
              <Link label={t("plan.edit")} onPress={() => openPlan(plan.id)} c={c} />
            </View>
          ) : null
        }
        c={c}
      />
      {plan ? (
        <View style={{ ...c.card, padding: 14, gap: 10 }}>
          <Text numberOfLines={1} style={{ color: c.text, fontWeight: "700" }}>
            {plan.name}
          </Text>
          <View style={{ flexDirection: "row", gap: 4 }}>
            {days.map((i) => {
              const tpl = planned(plan.schedule[i] ?? null);
              return (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  accessibilityLabel={`${weekday(i)}: ${tpl ? tpl.name : t("plan.restDay")}`}
                  onPress={() => (tpl ? setMenu(templateMenu(model, tpl)) : openPlan(plan.id))}
                  style={{
                    flex: 1,
                    minHeight: 56,
                    borderRadius: 8 * c.rs,
                    padding: 4,
                    gap: 2,
                    alignItems: "center",
                    backgroundColor: tpl ? c.accentSoft : c.surface2,
                    borderWidth: i === td ? 1.5 : 0,
                    borderColor: c.accent,
                  }}
                >
                  <Text style={{ color: c.textDim, fontSize: 11, fontWeight: "600" }}>{wd(i)}</Text>
                  <Text
                    numberOfLines={2}
                    style={{ color: tpl ? c.text : c.textFaint, fontSize: 10, textAlign: "center" }}
                  >
                    {tpl ? tpl.name : "–"}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : model.templates.length ? (
        <Empty title={t("plan.noneTitle")} text={t("plan.noneText")} c={c}>
          <Button
            icon="calendar"
            label={t("plan.create")}
            onPress={() => newPlan(model)}
            c={c}
            primary
          />
        </Empty>
      ) : (
        <Empty title={t("plan.noneTitle")} text={t("plan.noneTextFirst")} c={c}>
          <Button
            icon="plus"
            label={t("tpl.createFirst")}
            onPress={() => openTemplate("new")}
            c={c}
            primary
          />
        </Empty>
      )}
      {others.map((o) => (
        <View
          key={o.id}
          style={{ ...c.card, flexDirection: "row", alignItems: "center", gap: 8, padding: 12 }}
        >
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ color: c.text, fontWeight: "600" }}>
              {o.name}
            </Text>
            <Text style={{ color: c.textDim, fontSize: 12 }}>
              {days.flatMap((i) => (planned(o.schedule[i] ?? null) ? [wd(i)] : [])).join(" · ") ||
                t("plan.noDays")}
            </Text>
          </View>
          <Link
            label={t("plan.activate")}
            onPress={() => void saveSettings({ activePlanId: o.id })}
            c={c}
          />
          <MenuButton label={t("plan.menu")} onPress={() => setMenu(planMenu(model, o))} c={c} />
        </View>
      ))}
      {plan ? (
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Button icon="plus" label={t("plan.another")} onPress={() => newPlan(model)} c={c} />
          <Pressable
            accessibilityRole="button"
            onPress={() => setMenu(planMenu(model, plan))}
            style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14 }}
          >
            <Icon name="dots" size={18} color={c.text} />
            <Text style={{ color: c.text, fontWeight: "700" }}>{t("plan.options")}</Text>
          </Pressable>
        </View>
      ) : null}
      <Head
        title={t("tpl.mine")}
        action={
          model.templates.length ? (
            <Link label={`+ ${t("tpl.new")}`} onPress={() => openTemplate("new")} c={c} />
          ) : null
        }
        c={c}
      />
      <Button
        icon="heart"
        label={t("cd.start")}
        onPress={() => router.push("/cardio-start")}
        c={c}
      />
      {model.templates.length ? (
        model.templates.map((x) => {
          const on = plan ? days.filter((i) => plan.schedule[i] === x.id).map(wd) : [];
          const minutes = t("tpl.minutes", {
            minutes: templateMinutes(x, isCardio, model.settings.defaultRestSec),
          });
          return (
            <View key={x.id} style={{ ...c.card, padding: 16, gap: 12 }}>
              <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text
                    numberOfLines={1}
                    style={{ color: c.text, fontSize: 17, fontWeight: "700" }}
                  >
                    {x.name}
                  </Text>
                  <Text style={{ color: c.textDim, fontSize: 13, marginTop: 4 }}>
                    {on.length ? `${minutes} · ` : minutes}
                    {on.length ? (
                      <Text style={{ color: c.accentText, fontWeight: "700" }}>
                        {on.join(", ")}
                      </Text>
                    ) : null}
                  </Text>
                </View>
                <MenuButton
                  label={t("tpl.options")}
                  onPress={() => setMenu(templateMenu(model, x))}
                  c={c}
                />
              </View>
              <Button
                icon="play"
                label={t("start.workout")}
                onPress={() => startWorkout(model, x)}
                c={c}
                primary
              />
            </View>
          );
        })
      ) : (
        <Empty title={t("tpl.noneTitle")} text={t("tpl.noneText")} c={c}>
          <Button
            icon="plus"
            label={t("tpl.create")}
            onPress={() => openTemplate("new")}
            c={c}
            primary
          />
        </Empty>
      )}
      {menu ? (
        <ActionMenu
          title={menu.title}
          items={menu.items}
          onPick={menu.pick}
          onClose={() => setMenu(null)}
        />
      ) : null}
    </ScrollView>
  );
}
