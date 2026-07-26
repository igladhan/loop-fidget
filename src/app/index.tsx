import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const ORANGE = '#F06435';
const INK = '#171713';
const PAPER = '#EEECE6';
const ROTOR_SIZE = 296;
const DETENT_DEGREES = 24;

type TouchPoint = {
  x: number;
  y: number;
  time: number;
  angle: number;
};

function pointAngle(x: number, y: number, centerX: number, centerY: number) {
  return (Math.atan2(y - centerY, x - centerX) * 180) / Math.PI;
}

function shortestAngle(from: number, to: number) {
  let change = to - from;
  if (change > 180) change -= 360;
  if (change < -180) change += 360;
  return change;
}

export default function FidgetScreen() {
  const { width, height } = useWindowDimensions();
  const rotation = useRef(new Animated.Value(0)).current;
  const pressDepth = useRef(new Animated.Value(0)).current;
  const tiltX = useRef(new Animated.Value(0)).current;
  const tiltY = useRef(new Animated.Value(0)).current;
  const rotationNumber = useRef(0);
  const gestureStartRotation = useRef(0);
  const previousTouch = useRef<TouchPoint | null>(null);
  const velocity = useRef(0);
  const lastDetent = useRef(0);
  const stageOrigin = useRef({ x: width / 2, y: height / 2 });
  const stageRef = useRef<View>(null);
  const hapticBusy = useRef(false);
  const [hapticsOn, setHapticsOn] = useState(true);
  const [isMoving, setIsMoving] = useState(false);

  const safeWidth = width > 0 ? width : 393;
  const safeHeight = height > 0 ? height : 852;
  const compact = safeHeight < 720;
  const displaySize = Math.min(
    ROTOR_SIZE,
    Math.max(260, safeWidth - 54),
    Math.max(260, compact ? safeHeight * 0.49 : safeHeight * 0.43),
  );

  const tick = useCallback(
    async (style: 'selection' | 'impact' = 'selection') => {
      if (!hapticsOn || hapticBusy.current) return;
      hapticBusy.current = true;
      try {
        if (style === 'impact') {
          await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid);
        } else {
          await Haptics.selectionAsync();
        }
      } finally {
        hapticBusy.current = false;
      }
    },
    [hapticsOn],
  );

  const settleTilt = useCallback(() => {
    Animated.parallel([
      Animated.spring(tiltX, { toValue: 0, damping: 14, stiffness: 130, useNativeDriver: true }),
      Animated.spring(tiltY, { toValue: 0, damping: 14, stiffness: 130, useNativeDriver: true }),
    ]).start();
  }, [tiltX, tiltY]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) + Math.abs(gesture.dy) > 2,
        onPanResponderGrant: (event) => {
          rotation.stopAnimation((value) => {
            rotationNumber.current = value;
            gestureStartRotation.current = value;
          });

          const { pageX, pageY } = event.nativeEvent;
          const angle = pointAngle(pageX, pageY, stageOrigin.current.x, stageOrigin.current.y);
          previousTouch.current = { x: pageX, y: pageY, time: Date.now(), angle };
          velocity.current = 0;
          setIsMoving(true);
          void tick('impact');
        },
        onPanResponderMove: (event, gesture) => {
          const { pageX, pageY } = event.nativeEvent;
          const now = Date.now();
          const previous = previousTouch.current;
          const angle = pointAngle(pageX, pageY, stageOrigin.current.x, stageOrigin.current.y);

          let nextRotation: number;
          if (previous) {
            const delta = shortestAngle(previous.angle, angle);
            nextRotation = rotationNumber.current + delta;
            const elapsed = Math.max(8, now - previous.time);
            velocity.current = delta / elapsed;
          } else {
            nextRotation = gestureStartRotation.current + gesture.dx * 0.8;
          }

          rotationNumber.current = nextRotation;
          rotation.setValue(nextRotation);
          previousTouch.current = { x: pageX, y: pageY, time: now, angle };

          tiltX.setValue(Math.max(-1, Math.min(1, gesture.dy / 110)));
          tiltY.setValue(Math.max(-1, Math.min(1, gesture.dx / 110)));

          const detent = Math.round(nextRotation / DETENT_DEGREES);
          if (detent !== lastDetent.current) {
            lastDetent.current = detent;
            void tick();
          }
        },
        onPanResponderRelease: () => {
          previousTouch.current = null;
          settleTilt();

          const projectedVelocity = Math.max(-2.4, Math.min(2.4, velocity.current * 13));
          if (Math.abs(projectedVelocity) < 0.08) {
            setIsMoving(false);
            return;
          }

          Animated.decay(rotation, {
            velocity: projectedVelocity,
            deceleration: 0.994,
            useNativeDriver: true,
          }).start(({ finished }) => {
            if (finished) {
              rotation.stopAnimation((value) => {
                rotationNumber.current = value;
                lastDetent.current = Math.round(value / DETENT_DEGREES);
              });
            }
            setIsMoving(false);
          });
        },
        onPanResponderTerminate: () => {
          previousTouch.current = null;
          settleTilt();
          setIsMoving(false);
        },
      }),
    [rotation, settleTilt, tick, tiltX, tiltY],
  );

  const spin = rotation.interpolate({
    inputRange: [-360, 0, 360],
    outputRange: ['-360deg', '0deg', '360deg'],
    extrapolate: 'extend',
  });
  const rotateX = tiltX.interpolate({ inputRange: [-1, 1], outputRange: ['8deg', '-8deg'] });
  const rotateY = tiltY.interpolate({ inputRange: [-1, 1], outputRange: ['-8deg', '8deg'] });
  const buttonTranslate = pressDepth.interpolate({ inputRange: [0, 1], outputRange: [0, 7] });
  const buttonScale = pressDepth.interpolate({ inputRange: [0, 1], outputRange: [1, 0.97] });

  const pressIn = () => {
    Animated.timing(pressDepth, {
      toValue: 1,
      duration: 70,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
    void tick('impact');
  };

  const pressOut = () => {
    Animated.spring(pressDepth, {
      toValue: 0,
      damping: 9,
      stiffness: 360,
      mass: 0.65,
      useNativeDriver: true,
    }).start();
  };

  return (
    <View style={styles.screen}>
      <View pointerEvents="none" style={styles.ambientTop} />
      <View pointerEvents="none" style={styles.ambientBottom} />

      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <View style={styles.wordmarkRow}>
            <Text style={styles.wordmark}>LOOPFIDGET</Text>
            <View style={styles.brandDot} />
          </View>

          <Pressable
            accessibilityLabel={`${hapticsOn ? 'Disable' : 'Enable'} haptic feedback`}
            accessibilityRole="switch"
            accessibilityState={{ checked: hapticsOn }}
            hitSlop={12}
            onPress={() => {
              setHapticsOn((value) => !value);
              if (!hapticsOn) void Haptics.selectionAsync();
            }}
            style={({ pressed }) => [styles.hapticToggle, pressed && styles.controlPressed]}>
            <View style={[styles.hapticIndicator, hapticsOn && styles.hapticIndicatorOn]} />
            <Text style={styles.hapticLabel}>FEEL</Text>
          </Pressable>
        </View>

        <View style={styles.heroCopy}>
          <Text style={styles.eyebrow}>POCKET KINETICS / 01</Text>
          <Text style={[styles.title, compact && styles.titleCompact]}>Find your rhythm.</Text>
        </View>

        <View
          ref={stageRef}
          onLayout={() => {
            stageRef.current?.measureInWindow((x, y, measuredWidth, measuredHeight) => {
              stageOrigin.current = { x: x + measuredWidth / 2, y: y + measuredHeight / 2 };
            });
          }}
          style={[styles.stage, { height: displaySize + 64 }]}
          {...panResponder.panHandlers}>
          <View pointerEvents="none" style={[styles.floorShadow, { width: displaySize * 0.76 }]} />

          <Animated.View
            style={[
              styles.tiltRig,
              {
                width: displaySize,
                height: displaySize,
                transform: [{ perspective: 900 }, { rotateX }, { rotateY }],
              },
            ]}>
            <View style={[styles.rotorDepth, styles.rotorDepthBack]} />
            <View style={[styles.rotorDepth, styles.rotorDepthMiddle]} />

            <Animated.View style={[styles.rotor, { transform: [{ rotate: spin }] }]}>
              <LinearGradient
                colors={['#FA774C', ORANGE, '#C83F1D']}
                end={{ x: 0.88, y: 0.9 }}
                start={{ x: 0.14, y: 0.08 }}
                style={styles.rotorFace}>
                <View style={styles.edgeHighlight} />
                {Array.from({ length: 12 }, (_, index) => {
                  const angle = (index * Math.PI * 2) / 12;
                  const radius = displaySize * 0.405;
                  const dotSize = Math.max(7, displaySize * 0.029);
                  return (
                    <View
                      key={index}
                      style={[
                        styles.detent,
                        {
                          height: dotSize,
                          width: dotSize,
                          left: displaySize / 2 + Math.cos(angle) * radius - dotSize / 2,
                          top: displaySize / 2 + Math.sin(angle) * radius - dotSize / 2,
                        },
                      ]}
                    />
                  );
                })}

                <View style={styles.trackOuter} />
                <View style={styles.trackInner} />
                <View style={styles.balanceMark} />
              </LinearGradient>
            </Animated.View>

            <Pressable
              accessibilityHint="Press for a firm tactile click"
              accessibilityLabel="Center fidget button"
              accessibilityRole="button"
              onPressIn={pressIn}
              onPressOut={pressOut}
              style={styles.centerHitArea}>
              <View style={styles.buttonWell} />
              <Animated.View
                style={[
                  styles.centerButton,
                  { transform: [{ translateY: buttonTranslate }, { scale: buttonScale }] },
                ]}>
                <LinearGradient
                  colors={['#34342F', INK, '#090908']}
                  end={{ x: 0.9, y: 0.9 }}
                  start={{ x: 0.15, y: 0.08 }}
                  style={styles.centerButtonFace}>
                  <View style={styles.grooveLarge} />
                  <View style={styles.grooveSmall} />
                  <View style={styles.centerPin} />
                </LinearGradient>
              </Animated.View>
            </Pressable>
          </Animated.View>
        </View>

        <View style={styles.footer}>
          <View style={[styles.liveDot, isMoving && styles.liveDotActive]} />
          <Text style={styles.instruction}>{isMoving ? 'LET IT RUN' : 'DRAG  /  FLICK  /  PRESS'}</Text>
          <View style={styles.footerRule} />
          <Text style={styles.edition}>01</Text>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: PAPER,
    overflow: 'hidden',
  },
  safeArea: {
    flex: 1,
    paddingHorizontal: 24,
  },
  ambientTop: {
    position: 'absolute',
    width: 360,
    height: 360,
    borderRadius: 180,
    backgroundColor: '#FFFDF8',
    top: -190,
    right: -100,
    opacity: 0.86,
  },
  ambientBottom: {
    position: 'absolute',
    width: 420,
    height: 420,
    borderRadius: 210,
    backgroundColor: '#E4E0D7',
    bottom: -260,
    left: -180,
    opacity: 0.72,
  },
  header: {
    minHeight: 70,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  wordmarkRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  wordmark: {
    color: INK,
    fontFamily: Platform.select({ ios: 'Avenir Next', default: 'sans-serif' }),
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 4.5,
  },
  brandDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 1,
    marginLeft: 1,
    backgroundColor: ORANGE,
  },
  hapticToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#CBC7BD',
    borderRadius: 999,
    backgroundColor: 'rgba(250,249,246,0.62)',
  },
  controlPressed: {
    opacity: 0.58,
  },
  hapticIndicator: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#AAA69D',
  },
  hapticIndicatorOn: {
    backgroundColor: ORANGE,
  },
  hapticLabel: {
    color: INK,
    fontFamily: Platform.select({ ios: 'Avenir Next', default: 'sans-serif' }),
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.7,
  },
  heroCopy: {
    marginTop: 18,
    zIndex: 2,
  },
  eyebrow: {
    color: '#77736B',
    fontFamily: Platform.select({ ios: 'Avenir Next', default: 'sans-serif' }),
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 2.1,
    marginBottom: 8,
  },
  title: {
    color: INK,
    fontFamily: Platform.select({ ios: 'Avenir Next', default: 'sans-serif' }),
    fontSize: 42,
    fontWeight: '500',
    letterSpacing: -2.2,
    lineHeight: 48,
  },
  titleCompact: {
    fontSize: 36,
    lineHeight: 40,
  },
  stage: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    marginHorizontal: -24,
  },
  floorShadow: {
    position: 'absolute',
    height: 46,
    bottom: 13,
    borderRadius: 999,
    backgroundColor: '#7D766A',
    opacity: 0.2,
    transform: [{ scaleY: 0.46 }],
  },
  tiltRig: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  rotor: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 999,
    shadowColor: '#5E2B19',
    shadowOffset: { width: 0, height: 22 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 18,
  },
  rotorDepth: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 999,
  },
  rotorDepthBack: {
    backgroundColor: '#8E2D16',
    transform: [{ translateY: 17 }, { scale: 0.97 }],
  },
  rotorDepthMiddle: {
    backgroundColor: '#B43C1F',
    transform: [{ translateY: 9 }, { scale: 0.988 }],
  },
  rotorFace: {
    flex: 1,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
  },
  edgeHighlight: {
    position: 'absolute',
    width: '88%',
    height: '88%',
    borderRadius: 999,
    top: '3%',
    left: '6%',
    borderTopWidth: 2,
    borderLeftWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  detent: {
    position: 'absolute',
    borderRadius: 999,
    backgroundColor: 'rgba(104,31,13,0.62)',
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  trackOuter: {
    position: 'absolute',
    width: '72%',
    height: '72%',
    borderRadius: 999,
    borderWidth: 2,
    borderColor: 'rgba(112,31,13,0.2)',
  },
  trackInner: {
    position: 'absolute',
    width: '63%',
    height: '63%',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  balanceMark: {
    position: 'absolute',
    width: 5,
    height: 18,
    borderRadius: 3,
    top: '10%',
    backgroundColor: '#FFE1D3',
  },
  centerHitArea: {
    position: 'absolute',
    width: '48%',
    height: '48%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonWell: {
    position: 'absolute',
    width: '91%',
    height: '91%',
    borderRadius: 999,
    backgroundColor: 'rgba(111,28,11,0.64)',
    transform: [{ translateY: 8 }],
  },
  centerButton: {
    width: '86%',
    height: '86%',
    borderRadius: 999,
    shadowColor: '#220E09',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.38,
    shadowRadius: 8,
    elevation: 10,
  },
  centerButtonFace: {
    flex: 1,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#4C4B45',
  },
  grooveLarge: {
    position: 'absolute',
    width: '66%',
    height: '66%',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#080807',
  },
  grooveSmall: {
    position: 'absolute',
    width: '45%',
    height: '45%',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#3B3B36',
  },
  centerPin: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: ORANGE,
    borderWidth: 2,
    borderColor: '#FF9A76',
  },
  footer: {
    marginTop: 'auto',
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 8,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#AAA69D',
    marginRight: 10,
  },
  liveDotActive: {
    backgroundColor: ORANGE,
  },
  instruction: {
    color: '#66625B',
    fontFamily: Platform.select({ ios: 'Avenir Next', default: 'sans-serif' }),
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.45,
  },
  footerRule: {
    flex: 1,
    height: 1,
    marginHorizontal: 14,
    backgroundColor: '#CBC7BD',
  },
  edition: {
    color: INK,
    fontFamily: Platform.select({ ios: 'Avenir Next', default: 'sans-serif' }),
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
});
