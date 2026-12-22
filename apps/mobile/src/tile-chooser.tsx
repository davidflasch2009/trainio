import { exerciseName } from "@trainio/core/i18n";
import { movedTile, tilesOf, toggledTile, type TileKey } from "@trainio/core/tiles";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { ExercisePicker } from "./exercise-picker.tsx";
import { t } from "./i18n.ts";
import { Icon } from "./icon.tsx";
import { saveSettings, useModel } from "./store.ts";
import { usePalette } from "./theme.ts";

/** Kacheln: the start page tiles shown, in order, and the ones to add; the strength tile asks
 *  for its exercise. */
export function TileChooser() {
  const c = usePalette();
  const model = useModel();
  const { all, on, off } = tilesOf(model.settings.homeTiles, model.settingsFields);
  const lift = model.exerciseById.get(model.settings.homeLiftEx);
  const [picking, setPicking] = useState<"add" | "change" | null>(null);
  const toggle = (k: TileKey) => {
    if (k === "lift" && !on.includes(k) && !lift) return setPicking("add");
    return void saveSettings({ homeTiles: toggledTile(all, k) });
  };
  const move = (k: TileKey, d: number) => {
    const moved = movedTile(all, on, k, d);
    if (moved) void saveSettings({ homeTiles: moved });
  };
  const iconButton = (
    icon: "chevU" | "chevD",
    label: string,
    disabled: boolean,
    onPress: () => void,
  ) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={{ padding: 8, opacity: disabled ? 0.3 : 1 }}
    >
      <Icon name={icon} size={18} color={c.text} />
    </Pressable>
  );
  const row = (k: TileKey) => {
    const active = on.includes(k);
    const i = on.indexOf(k);
    const name = t(`look.tile.${k}`);
    return (
      <View
        key={k}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
          borderTopWidth: 1,
          borderTopColor: c.border,
          paddingVertical: 4,
        }}
      >
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: active }}
          onPress={() => toggle(k)}
          style={{
            flex: 1,
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            paddingVertical: 8,
          }}
        >
          <Icon
            name={active ? "checkCircle" : "plus"}
            size={20}
            color={active ? c.accentText : c.textDim}
          />
          <View style={{ flex: 1 }}>
            <Text style={{ color: active ? c.text : c.textDim }}>{name}</Text>
            {k === "lift" && lift ? (
              <Text style={{ color: c.textDim, fontSize: 12 }}>{exerciseName(t, lift)}</Text>
            ) : null}
          </View>
        </Pressable>
        {k === "lift" && active ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setPicking("change")}
            style={{
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: c.radius,
              backgroundColor: c.surface2,
            }}
          >
            <Text style={{ color: c.text, fontSize: 13 }}>{t("look.tileExercise")}</Text>
          </Pressable>
        ) : null}
        {active ? (
          <>
            {iconButton("chevU", t("look.tileUp", { name }), i === 0, () => move(k, -1))}
            {iconButton("chevD", t("look.tileDown", { name }), i === on.length - 1, () =>
              move(k, 1),
            )}
          </>
        ) : null}
      </View>
    );
  };
  return (
    <View>
      {on.map(row)}
      {off.length ? (
        <>
          <Text style={{ color: c.textDim, fontSize: 12, fontWeight: "700", marginTop: 10 }}>
            {t("look.tilesMore")}
          </Text>
          {off.map(row)}
        </>
      ) : null}
      {picking ? (
        <ExercisePicker
          title={t("look.tileLiftTitle")}
          single
          onClose={() => setPicking(null)}
          onDone={(ids) => {
            const id = ids[0];
            setPicking(null);
            if (!id) return;
            void saveSettings(
              picking === "add"
                ? { homeLiftEx: id, homeTiles: toggledTile(all, "lift") }
                : { homeLiftEx: id },
            );
          }}
        />
      ) : null}
    </View>
  );
}
