import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { hapticLight } from '../haptics';
import { theme } from '../theme';
import { STACKZ_LOGO_PATHS, STACKZ_LOGO_VIEWBOX } from './StackzLogoSvg';

const AnimatedPath = Animated.createAnimatedComponent(Path);

interface LaunchSplashOverlayProps {
  onFinish: () => void;
}

export function LaunchSplashOverlay({ onFinish }: LaunchSplashOverlayProps) {
  const onFinishRef = useRef(onFinish);
  useEffect(() => {
    onFinishRef.current = onFinish;
  }, [onFinish]);

  const [pathAnims] = useState(() =>
    STACKZ_LOGO_PATHS.map(() => new Animated.Value(0))
  );
  const [logoScale] = useState(() => new Animated.Value(0.94));
  const [glowOpacity] = useState(() => new Animated.Value(0));
  const [glowScale] = useState(() => new Animated.Value(0.7));
  const [wordmarkOpacity] = useState(() => new Animated.Value(0));
  const [wordmarkY] = useState(() => new Animated.Value(12));
  const [taglineOpacity] = useState(() => new Animated.Value(0));
  const [overlayOpacity] = useState(() => new Animated.Value(1));
  const [overlayScale] = useState(() => new Animated.Value(1));

  useEffect(() => {
    const archDrawAnims = pathAnims.slice(0, 5).map((anim, idx) =>
      Animated.timing(anim, {
        toValue: 1,
        duration: 240,
        delay: idx * 85,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      })
    );

    const shaftDrawAnim = Animated.timing(pathAnims[5], {
      toValue: 1,
      duration: 420,
      delay: 425,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: false,
    });

    const arrowheadDrawAnim = Animated.timing(pathAnims[6], {
      toValue: 1,
      duration: 280,
      delay: 810,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });

    const hapticTimer = setTimeout(() => {
      hapticLight();
    }, 1050);

    const master = Animated.sequence([
      Animated.parallel([
        ...archDrawAnims,
        shaftDrawAnim,
        arrowheadDrawAnim,
        Animated.sequence([
          Animated.delay(960),
          Animated.parallel([
            Animated.timing(glowOpacity, {
              toValue: 1,
              duration: 280,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.spring(glowScale, {
              toValue: 1,
              speed: 18,
              bounciness: 6,
              useNativeDriver: true,
            }),
            Animated.sequence([
              Animated.spring(logoScale, {
                toValue: 1.04,
                speed: 28,
                bounciness: 7,
                useNativeDriver: true,
              }),
              Animated.spring(logoScale, {
                toValue: 1,
                speed: 22,
                bounciness: 5,
                useNativeDriver: true,
              }),
            ]),
            Animated.timing(wordmarkOpacity, {
              toValue: 1,
              duration: 280,
              delay: 40,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.timing(wordmarkY, {
              toValue: 0,
              duration: 280,
              delay: 40,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.timing(taglineOpacity, {
              toValue: 1,
              duration: 260,
              delay: 170,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
          ]),
        ]),
      ]),
      Animated.delay(450),
      Animated.parallel([
        Animated.timing(overlayOpacity, {
          toValue: 0,
          duration: 320,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(overlayScale, {
          toValue: 1.04,
          duration: 320,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
    ]);

    master.start(({ finished }) => {
      if (finished) {
        onFinishRef.current();
      }
    });

    return () => {
      clearTimeout(hapticTimer);
      master.stop();
    };
  }, [
    pathAnims,
    glowOpacity,
    glowScale,
    logoScale,
    wordmarkOpacity,
    wordmarkY,
    taglineOpacity,
    overlayOpacity,
    overlayScale,
  ]);

  return (
    <Animated.View
      style={[
        styles.overlay,
        {
          opacity: overlayOpacity,
          transform: [{ scale: overlayScale }],
        },
      ]}
    >
      <View style={styles.centerStage}>
        <Animated.View
          style={[
            styles.ambientGlow,
            {
              opacity: glowOpacity,
              transform: [{ scale: glowScale }],
            },
          ]}
        />

        <Animated.View style={{ transform: [{ scale: logoScale }] }}>
          <Svg width={152} height={152} viewBox={STACKZ_LOGO_VIEWBOX} fill="none">
            <Defs>
              <LinearGradient
                id="stackzSplashGrad"
                gradientUnits="userSpaceOnUse"
                x1="20"
                y1="200"
                x2="196"
                y2="16"
              >
                <Stop offset="0%" stopColor={theme.colors.emerald} />
                <Stop offset="50%" stopColor="#70C943" />
                <Stop offset="100%" stopColor={theme.colors.lime} />
              </LinearGradient>
            </Defs>
            {STACKZ_LOGO_PATHS.map((item, idx) => {
              const anim = pathAnims[idx];
              const strokeDashoffset = anim.interpolate({
                inputRange: [0, 1],
                outputRange: [item.length, 0],
              });
              const pathOpacity = anim.interpolate({
                inputRange: [0, 0.03],
                outputRange: [0, 1],
                extrapolate: 'clamp',
              });
              return (
                <AnimatedPath
                  key={item.id}
                  d={item.d}
                  fill="none"
                  stroke="url(#stackzSplashGrad)"
                  strokeWidth={9}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray={`${item.length} ${item.length}`}
                  strokeDashoffset={strokeDashoffset}
                  opacity={pathOpacity}
                />
              );
            })}
          </Svg>
        </Animated.View>

        <Animated.View
          style={[
            styles.brandBlock,
            {
              opacity: wordmarkOpacity,
              transform: [{ translateY: wordmarkY }],
            },
          ]}
        >
          <Text style={styles.wordmark}>STACKZ</Text>
          <Animated.Text style={[styles.tagline, { opacity: taglineOpacity }]}>
            Save daily. Grow steady.
          </Animated.Text>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 999,
    backgroundColor: theme.colors.forest,
    justifyContent: 'center',
    alignItems: 'center',
  },
  centerStage: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ambientGlow: {
    position: 'absolute',
    width: 196,
    height: 196,
    borderRadius: 98,
    backgroundColor: 'rgba(184, 242, 48, 0.12)',
    top: -18,
  },
  brandBlock: {
    alignItems: 'center',
    marginTop: 22,
  },
  wordmark: {
    fontFamily: theme.fonts.bold,
    fontSize: 28,
    letterSpacing: 6,
    color: '#FFFFFF',
  },
  tagline: {
    fontFamily: theme.fonts.regular,
    fontSize: 13,
    color: 'rgba(255,255,255,0.65)',
    marginTop: 6,
    letterSpacing: 0.2,
  },
});
