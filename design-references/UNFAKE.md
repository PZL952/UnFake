---
name: "Unfake"
description: "Design tokens extracted from https://www.unfake.nl/"
colors:
  primary: "#7EE2AA"
  secondary: "#0F7A4D"
  tertiary: "#00BCFF"
  surface: "#FAFAF9"
  on-surface: "#1C1917"
typography:
  headline-display:
    fontFamily: "Inter"
    fontSize: "68px"
    fontWeight: 700
    lineHeight: 1.03
    letterSpacing: "-1.7px"
  body-md:
    fontFamily: "Inter"
    fontSize: "48px"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-1.2px"
  headline-lg:
    fontFamily: "Inter"
    fontSize: "48px"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-1.2px"
  headline-lg-2:
    fontFamily: "Inter"
    fontSize: "36px"
    fontWeight: 700
    lineHeight: 1.11
    letterSpacing: "-0.9px"
  body-md-2:
    fontFamily: "Inter"
    fontSize: "36px"
    fontWeight: 700
    lineHeight: 1.33
    letterSpacing: "-0.9px"
  body-md-3:
    fontFamily: "Inter"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: 1.33
    letterSpacing: "-0.6px"
  body-md-4:
    fontFamily: "Inter"
    fontSize: "24px"
    fontWeight: 600
    lineHeight: 1.33
  body-md-5:
    fontFamily: "Inter"
    fontSize: "24px"
    fontWeight: 500
    lineHeight: 1
  headline-md:
    fontFamily: "Inter"
    fontSize: "20px"
    fontWeight: 600
    lineHeight: 1.4
  body-md-6:
    fontFamily: "Inter"
    fontSize: "18px"
    fontWeight: 400
    lineHeight: 1.63
  headline-md-2:
    fontFamily: "Inter"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: 1.56
  body-md-7:
    fontFamily: "Inter"
    fontSize: "18px"
    fontWeight: 500
    lineHeight: 1.56
  label-md:
    fontFamily: "Inter"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.5
  label-md-2:
    fontFamily: "Inter"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  label-lg:
    fontFamily: "Inter"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  body-md-8:
    fontFamily: "Inter"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  label-lg-2:
    fontFamily: "Inter"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.5
  headline-md-3:
    fontFamily: "Inter"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.5
  label-md-3:
    fontFamily: "Inter"
    fontSize: "16px"
    fontWeight: 500
    lineHeight: 1.5
  body-md-9:
    fontFamily: "Inter"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.43
  label-lg-3:
    fontFamily: "Inter"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.43
  label-md-4:
    fontFamily: "Inter"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.43
  label-md-5:
    fontFamily: "Inter"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: 1.43
  body-md-10:
    fontFamily: "Inter"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: 1.43
  body-md-11:
    fontFamily: "Inter"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: 1.43
    letterSpacing: "1.96px"
  body-md-12:
    fontFamily: "Inter"
    fontSize: "14px"
    fontWeight: 700
    lineHeight: 1.43
  body-md-13:
    fontFamily: "Inter"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: 1.43
  body-sm:
    fontFamily: "Inter"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: 1.33
  label-md-6:
    fontFamily: "Inter"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: 1.33
  body-sm-2:
    fontFamily: "Inter"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.33
    letterSpacing: "1.44px"
  body-sm-3:
    fontFamily: "Inter"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.33
  body-sm-4:
    fontFamily: "Inter"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.33
  body-sm-5:
    fontFamily: "Inter"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.33
    letterSpacing: "0.3px"
  label-md-7:
    fontFamily: "Inter"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.33
    letterSpacing: "0.3px"
  body-sm-6:
    fontFamily: "Inter"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: 1.33
    letterSpacing: "1.44px"
spacing:
  base: "4px"
  xs: "2px"
  sm: "4px"
  md: "6px"
  lg: "8px"
  xl: "10px"
  xxl: "12px"
  xxxl: "14px"
  xxxxl: "16px"
rounded:
  sm: "6px"
  md: "8px"
  lg: "12px"
  xl: "16px"
  full: "9999px"
components:
  button-observed:
    backgroundColor: "{colors.primary}"
    textColor: "#0C0D0C"
    padding: "12px 24px"
    height: "48px"
---

# Design System

## Overview
Design tokens extracted from unfake.nl. The YAML front matter contains machine-readable values observed by Dembrandt when available; the sections below summarize the extracted evidence without redesigning or correcting the source site.

## Colors
- **Primary** (#7EE2AA): Elected: recurring call-to-action background (--color-mint).
- **Secondary** (#0F7A4D): Observed color token extracted from the site's palette, semantic CSS, or component styles.
- **Tertiary** (#00BCFF): Observed color token extracted from the site's palette, semantic CSS, or component styles.
- **Surface** (#FAFAF9): Observed color token extracted from the site's palette, semantic CSS, or component styles.
- **On Surface** (#1C1917): Observed color token extracted from the site's palette, semantic CSS, or component styles.

## Typography
- **Headline Display**: Inter, 68px, bold
- **Body Md**: Inter, 48px, bold
- **Headline Lg**: Inter, 48px, bold
- **Headline Lg 2**: Inter, 36px, bold
- **Body Md 2**: Inter, 36px, bold
- **Body Md 3**: Inter, 24px, bold

## Layout
Observed spacing scale: 4px spacing scale.
- **Spacing tokens**: base 4px, xs 2px, sm 4px, md 6px, lg 8px, xl 10px, xxl 12px, xxxl 14px, xxxxl 16px

## Elevation & Depth
Observed box-shadow styles: rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0px 0px 0px, oklab(0.745991 -0.0970495 -0.127188 / 0.3) 0px 0px 0px 1px inset, rgba(0, 0, 0, 0) 0px 0px 0px 0px; rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0px 0px 0px, oklab(0.828004 0.0183412 0.188112 / 0.3) 0px 0px 0px 1px inset, rgba(0, 0, 0, 0) 0px 0px 0px 0px; rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0px 0px 0px, oklab(0.999994 0.0000455678 0.0000200868 / 0.25) 0px 0px 0px 1px inset, rgba(0, 0, 0, 0) 0px 0px 0px 0px

## Shapes
Observed rounded-corner tokens: sm 6px, md 8px, lg 12px, xl 16px, full 9999px.

## Components
- **Buttons**: Observed sample with radius 3.35544e+07px, background #7EE2AA, text #0C0D0C, padding 12px 24px, height 48px, border 0px solid rgb(12, 13, 12)

<!-- dembrandt v0.45.1 -->
