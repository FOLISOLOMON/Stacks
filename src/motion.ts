import { Easing } from 'react-native';

export const EASE_OUT_SILK = Easing.bezier(0.22, 1, 0.36, 1);
export const EASE_IN_OUT_SMOOTH = Easing.bezier(0.25, 0.1, 0.25, 1);

export const MOTION_DURATIONS = {
  pressIn: 120,
  pressOut: 240,
  tabSlide: 460,
  sheetOpen: 320,
  sheetClose: 260,
  fadeIn: 360,
  toastIn: 300,
  toastOut: 300,
  progressFill: 620,
} as const;
