'use client';

import { Input as TamaguiInput } from '@tamagui/input';
import { styled } from 'tamagui';

export const Input = styled(TamaguiInput, {
  fontFamily: 'body',
  fontSize: 13,
  color: 'color',
  backgroundColor: 'surface',
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: 'border hover:borderStrong focus:color',
  borderRadius: '3',
  paddingHorizontal: 12,
  paddingVertical: 8,
  minHeight: 34,
  outlineWidth: '0px focus:0px',
  outlineStyle: 'none',
  placeholderTextColor: 'colorSubtle',
});
