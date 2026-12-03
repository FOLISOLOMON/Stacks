import React from 'react';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { theme } from '../theme';

export const STACKZ_LOGO_VIEWBOX = '0 0 216 214';

export interface LogoPathSpec {
  id: string;
  d: string;
  length: number;
}

export const STACKZ_LOGO_PATHS: LogoPathSpec[] = [
  {
    id: 'arch-1',
    d: 'M 22 196 L 22 166 A 18 18 0 0 1 58 166 L 58 196',
    length: 120,
  },
  {
    id: 'arch-2',
    d: 'M 40 148 A 18 18 0 0 1 76 148 L 76 196',
    length: 110,
  },
  {
    id: 'arch-3',
    d: 'M 58 130 A 18 18 0 0 1 94 130 L 94 196',
    length: 128,
  },
  {
    id: 'arch-4',
    d: 'M 76 112 A 18 18 0 0 1 112 112 L 112 196',
    length: 146,
  },
  {
    id: 'arch-5',
    d: 'M 94 94 A 18 18 0 0 1 130 94 L 130 196',
    length: 164,
  },
  {
    id: 'arch-6-shaft',
    d: 'M 112 76 A 18 18 0 0 1 148 76 L 148 196 L 154 196 A 18 18 0 0 0 172 178 L 172 54',
    length: 342,
  },
  {
    id: 'arrowhead',
    d: 'M 172 54 L 159 54 Q 151 54 155 47 L 168 23 Q 172 16 176 23 L 189 47 Q 193 54 185 54 Z',
    length: 136,
  },
];

interface StackzLogoSvgProps {
  size?: number;
  strokeWidth?: number;
}

export function StackzLogoSvg({ size = 120, strokeWidth = 9 }: StackzLogoSvgProps) {
  return (
    <Svg width={size} height={size} viewBox={STACKZ_LOGO_VIEWBOX} fill="none">
      <Defs>
        <LinearGradient
          id="stackzGrad"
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
      {STACKZ_LOGO_PATHS.map((item) => (
        <Path
          key={item.id}
          d={item.d}
          fill="none"
          stroke="url(#stackzGrad)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </Svg>
  );
}
