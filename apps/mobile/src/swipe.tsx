import { useMemo, useState, type ReactNode } from "react";
import { Animated, PanResponder, Text, View } from "react-native";
import { t } from "./i18n.ts";
import { Icon } from "./icon.tsx";
import type { Palette } from "./theme.ts";
import { Loose } from "./wave.tsx";

/** A set row that swipes: right ticks it off (or back), left deletes it; it takes effect from
 * a quarter of the width, shorter lets go without doing anything. */
export function Swipe({
  done,
  onRight,
  onLeft,
  c,
  children,
}: {
  done: boolean;
  onRight: () => void;
  onLeft: () => void;
  c: Palette;
  children: ReactNode;
}) {
  const [x] = useState(() => new Animated.Value(0));
  const [width, setWidth] = useState(1);
  const [side, setSide] = useState(0);
  const pan = useMemo(() => {
    const back = () =>
      Animated.spring(x, { toValue: 0, useNativeDriver: true }).start(() => setSide(0));
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderGrant: () => setSide(0),
      onPanResponderMove: (_, g) => {
        x.setValue(g.dx);
        setSide(Math.sign(g.dx));
      },
      onPanResponderRelease: (_, g) => {
        back();
        if (Math.abs(g.dx) < width / 4) return;
        if (g.dx > 0) onRight();
        else onLeft();
      },
      onPanResponderTerminate: back,
    });
  }, [x, width, onRight, onLeft]);
  return (
    <Loose inside onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {side ? (
        <View
          style={{
            position: "absolute",
            inset: 0,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: side > 0 ? "flex-start" : "flex-end",
            gap: 6,
            paddingHorizontal: 14,
            borderRadius: c.radius,
            backgroundColor: side > 0 ? c.accentSoft : c.danger,
          }}
        >
          {side > 0 ? (
            <>
              <Icon name={done ? "undo" : "check"} size={18} color={c.accentText} />
              <Text style={{ color: c.accentText, fontWeight: "700" }}>
                {t(done ? "wo.swipeBack" : "wo.swipeDone")}
              </Text>
            </>
          ) : (
            <>
              <Text style={{ color: "#ffffff", fontWeight: "700" }}>{t("menu.delete")}</Text>
              <Icon name="trash" size={18} color="#ffffff" />
            </>
          )}
        </View>
      ) : null}
      <Animated.View
        style={{
          transform: [{ translateX: x }],
          backgroundColor: c.card.backgroundColor === "transparent" ? c.bg : c.surface,
        }}
        {...pan.panHandlers}
      >
        {children}
      </Animated.View>
    </Loose>
  );
}
