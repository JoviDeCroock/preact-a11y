/*
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 * Modified by JoviDeCroock for Preact A11y in 2026.
 */

interface NavigatorUAData {
  brands?: Array<{ brand: string; version: string }>;
  platform?: string;
}

function userAgentData(): NavigatorUAData | undefined {
  return (window.navigator as Navigator & { userAgentData?: NavigatorUAData }).userAgentData;
}

function testUserAgent(re: RegExp) {
  if (typeof window === 'undefined' || window.navigator == null) return false;
  const brands = userAgentData()?.brands;
  return (
    (Array.isArray(brands) && brands.some((brand) => re.test(brand.brand))) ||
    re.test(window.navigator.userAgent)
  );
}

function testPlatform(re: RegExp) {
  return typeof window !== 'undefined' && window.navigator != null
    ? re.test(userAgentData()?.platform || window.navigator.platform)
    : false;
}

// Platform checks are evaluated on every call (not cached) so tests can mock the user agent.
export const isMac = (): boolean => testPlatform(/^Mac/i);
export const isIPhone = (): boolean => testPlatform(/^iPhone/i);
export const isIPad = (): boolean =>
  testPlatform(/^iPad/i) || (isMac() && window.navigator.maxTouchPoints > 1);
export const isIOS = (): boolean => isIPhone() || isIPad();
export const isAppleDevice = (): boolean => isMac() || isIOS();
export const isChrome = (): boolean => testUserAgent(/Chrome|CriOS|CrMo/i);
export const isWebKit = (): boolean => testUserAgent(/AppleWebKit/i) && (isIOS() || !isChrome());
export const isFirefox = (): boolean => testUserAgent(/(Firefox|FxiOS)/i);
export const isSafari = (): boolean => isWebKit() && !isChrome() && !isFirefox();
export const isAndroid = (): boolean => testUserAgent(/Android/i);
