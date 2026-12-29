## ADDED Requirements

### Requirement: Touch and assistive technology access

The web UI SHALL remain operable by touch and assistive technology: each view SHALL expose exactly
one main landmark and a named navigation region, text SHALL meet WCAG AA contrast, and on coarse
pointers form controls and buttons outside the 3D overlay SHALL be at least 44px tall.

#### Scenario: Scrolling past the office on a phone

- **WHEN** a touch user swipes vertically with one finger over the 3D scene
- **THEN** the page scrolls, while sideways drags and two-finger gestures still move the camera
