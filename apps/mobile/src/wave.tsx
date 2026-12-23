import type { Settings } from "@trainio/core/settings";
import { beats, motionOf, swing, type Box, type Size } from "@trainio/core/wave";
import { painter } from "@trainio/core/wave-light";
import { GLView } from "expo-gl";
import { useNavigation } from "expo-router/react-navigation";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  PixelRatio,
  StyleSheet,
  type GestureResponderEvent,
  type HostInstance,
  type ViewInstance,
  type ViewProps,
} from "react-native";
import { vibrate } from "./haptics.ts";

/** Where a part is on the screen; `getBoundingClientRect` counts from below Android's status bar. */
function boxOf(part: HostInstance): Box | null {
  let box: Box | null = null;
  part.measure((_x, _y, w, h, x, y) => {
    box = { x, y, w, h };
  });
  return box;
}
/** Where the pressed button is. */
export const pressed = ({ currentTarget }: GestureResponderEvent) =>
  typeof currentTarget === "number" ? null : boxOf(currentTarget);

/** Whether neither the settings nor the system ask for less motion. */
export function useMotionFull(settings: Settings) {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduced);
    const listener = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    return () => listener.remove();
  }, []);
  return settings.motion === "full" && !reduced;
}

/** Seconds since the tap, on the thread that draws; 0 while no wave runs. */
const clock = new Animated.Value(0);
const fade = (from: number, to: number) =>
  clock.interpolate({ inputRange: [from, to], outputRange: [1, 0], extrapolate: "clamp" });
/** What a dialog darkens gets its light back from the wave. */
export const dimmed = fade(beats.hit, beats.gone);
const shining = fade(beats.calm - 0.12, beats.calm);

function transformOf({ at, pull, push }: ReturnType<typeof motionOf>) {
  const out = clock.interpolate({
    inputRange: [
      0,
      beats.hit,
      ...swing.steps.map((_, i) => at + (swing.lasts * i) / (swing.steps.length - 1)),
    ],
    outputRange: [0, pull, ...swing.steps],
    extrapolate: "clamp",
  });
  const from = (rest: number, to: number) =>
    out.interpolate({ inputRange: [0, 1], outputRange: [rest, to] });
  const turned = (to: number) =>
    out.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${to}deg`] });
  return [
    { perspective: 800 },
    { translateX: from(0, push.x) },
    { translateY: from(0, push.y) },
    { rotateX: turned(push.turnX) },
    { rotateY: turned(push.turnY) },
    { rotate: turned(push.turn) },
    { scale: from(1, push.scale) },
  ];
}

const parts = new Set<(button: Box | null, screen: Size) => void>();

/** A part of the screen that gives way when the wave gets there. */
export function Loose({ inside = false, style, ...props }: ViewProps & { inside?: boolean }) {
  const ref = useRef<ViewInstance>(null);
  const navigation = useNavigation();
  const [transform, setTransform] = useState<ReturnType<typeof transformOf> | null>(null);
  useEffect(() => {
    const give = (button: Box | null, screen: Size) => {
      // The screens of the other tabs lie in the same place, only not shown.
      const box = button && navigation.isFocused() && ref.current && boxOf(ref.current);
      const seen = box && box.w && box.y < screen.h && box.y + box.h > 0;
      setTransform(seen ? transformOf(motionOf(box, button, screen, inside)) : null);
    };
    parts.add(give);
    return () => void parts.delete(give);
  }, [inside, navigation]);
  return <Animated.View ref={ref} style={[style, transform && { transform }]} {...props} />;
}

/** More pixels than this cost small phones more than they show. */
const most = 1.2e6;

/** Lies over everything in a dialog. Something strikes `from` as soon as it is there, and a wave
 *  runs out from it over the dialog and the app; `onCalm` comes once it has died down. */
export function Wave({ from, onCalm }: { from: Box | null; onCalm: () => void }) {
  const [screen, setScreen] = useState<Size | null>(null);
  const [ready, setReady] = useState(false);
  const light = useRef<ReturnType<typeof painter>["paint"] | null>(null);
  const sharp = PixelRatio.get();
  const ratio = screen ? Math.min(sharp, Math.sqrt(most / (screen.w * screen.h))) : sharp;
  const calm = useEffectEvent(onCalm);

  // Where nothing can be drawn, the rest of the wave runs all the same.
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 1000);
    return () => clearTimeout(timer);
  }, []);
  // In a layout effect, so that the painting stops before the view it is painted on goes.
  useLayoutEffect(() => {
    if (!from || !screen || !ready) return undefined;
    for (const give of parts) give(from, screen);
    let start = 0;
    let frame = requestAnimationFrame(function draw(now) {
      if (!start) {
        start = now;
        Animated.timing(clock, {
          toValue: beats.end,
          duration: beats.end * 1000,
          easing: (x) => x,
          useNativeDriver: true,
        }).start(() => {
          clock.setValue(0);
          for (const give of parts) give(null, screen);
        });
      }
      const t = (now - start) / 1000;
      light.current?.(t < beats.calm ? t : beats.end, from, screen, ratio);
      if (t < beats.calm) frame = requestAnimationFrame(draw);
    });
    const hit = setTimeout(() => vibrate(110), beats.hit * 1000);
    const over = setTimeout(calm, beats.calm * 1000);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(hit);
      clearTimeout(over);
    };
  }, [from, screen, ready, ratio]);

  return (
    <Animated.View
      pointerEvents={from ? "auto" : "none"}
      style={[
        StyleSheet.absoluteFill,
        { opacity: shining, transform: [{ scale: sharp / ratio }], transformOrigin: "top left" },
      ]}
      onLayout={({ nativeEvent: { layout } }) => setScreen({ w: layout.width, h: layout.height })}
    >
      {screen ? (
        <GLView
          msaaSamples={0}
          style={{ width: (screen.w * ratio) / sharp, height: (screen.h * ratio) / sharp }}
          onContextCreate={(gl) => {
            try {
              // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- expo-gl names the browser's type, which is not here
              const { paint } = painter(gl as unknown as Parameters<typeof painter>[0]);
              const show: typeof paint = (...now) => {
                paint(...now);
                gl.endFrameEXP();
                // Waits until it is drawn, or the pictures would pile up on a slow device.
                gl.flushEXP();
              };
              // The first one takes the longest, so it is a tiny one, wiped away at once.
              for (const t of [0.2, beats.end])
                show(t, { x: 0, y: 0, w: 1, h: 1 }, { w: 1, h: 1 }, 1);
              light.current = show;
            } catch (error) {
              console.warn("[Trainio]", error);
            }
            setReady(true);
          }}
        />
      ) : null}
    </Animated.View>
  );
}
