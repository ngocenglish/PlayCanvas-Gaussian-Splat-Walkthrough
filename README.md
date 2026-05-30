# PlayCanvas Gaussian Splat Walkthrough

A first-person walkthrough experience built with React + PlayCanvas, featuring Gaussian Splat rendering.

## Overview

Explore a 3D space captured using [Gaussian Splatting](https://repo-sam.inria.fr/fungraph/3d-gaussian-splatting/) technology. Navigate freely using keyboard (WASD) and mouse with full 360° scene exploration.

```
Scene
├── Gaussian Splat entity    ← Render-only, no collision
└── Player (FPS Controller)  ← WASD + Mouse Look + Jump + Sprint
```

> **Note:** Gaussian Splat is render-only — there is no collision system. The player can walk through all geometry.

## Quick Start

```bash
npm install
npm run dev
```

Production build:

```bash
npm run build
npm run preview
```

## Controls

| Key | Action |
|-----|--------|
| W / A / S / D | Move forward/left/backward/right |
| Mouse | Look around (click canvas to enable) |
| Space | Jump |
| Shift | Sprint |
| P | Teleport to splat center (debug) |
| ESC | Release mouse pointer |

## Configuration

### Player Controller

In `setupFPSController()` — `App.tsx`:

```typescript
const walkSpeed    = 5;      // Walk speed (units/sec)
const sprintSpeed  = 10;     // Sprint speed (units/sec)
const jumpForce    = 7;       // Jump force
const gravity      = -20;     // Gravity strength
const sensitivity  = 0.15;   // Mouse sensitivity
const playerHeight = 0.5;     // Player eye height
```

### Camera

In `createPlayer()` — `App.tsx`:

```typescript
cameraEntity.addComponent("camera", {
  fov:             75,                        // Field of view (degrees)
  nearClip:        0.1,                      // Near clip plane (meters)
  farClip:         1000,                     // Far clip plane (meters)
  clearColor:      new pc.Color(0.02, 0.04, 0.08),
  gammaCorrection: pc.GAMMA_SRGB,
  tonemap:         pc.TONEMAP_FILMIC,
});
```

### Splat Rotation

In `loadSplat()` — `App.tsx`:

```typescript
splat.setEulerAngles(180, 0, 0);  // (pitch, yaw, roll)
```

| Value | Effect |
|-------|--------|
| `0, 0, 0` | No rotation |
| `90, 0, 0` | Top-down view |
| `180, 0, 0` | Flipped 180° |
| `-90, 0, 0` | Bottom-up view |

## Project Structure

```
src/
├── main.tsx    # Entry point
├── App.tsx     # All logic: PlayCanvas setup, player controller, splat loading
└── styles.css  # HUD styling
public/
├── scene.sog  # Gaussian splat (SOG — compressed, production)
└── scene.ply  # Gaussian splat (PLY — backup/debug)
```

> **Recommendation:** Use `.sog` for production (smaller file size, faster loading). Keep `.ply` as backup.

## How It Works

### 1. Initialization
1. User clicks to start
2. Create PlayCanvas application
3. Register GSplatHandler for `.ply` / `.sog` files
4. Create player entity with camera
5. Load splat file asynchronously

### 2. Player Movement
- **Forward/Backward**: Uses camera's forward vector (Y-component removed for floor-locked movement)
- **Strafing**: Uses camera's right vector
- **Ground Detection**: Simple Y-position check (no raycasting)
- **Gravity**: Velocity-based, applied every frame

### 3. Mouse Look
- Pointer Lock API for seamless FPS camera control
- Yaw (Y-axis) for left/right look
- Pitch (X-axis) for up/down look, clamped to ±89°

### 4. Splat Loading
1. Try loading `scene.ply` first
2. Check Content-Type to avoid Vite returning HTML
3. Fallback to `scene.sog` if needed
4. Apply rotation transform if configured
5. Place player at origin

## Debug Features

| Feature | Description |
|---------|-------------|
| HUD | Displays position (x, y, z) and grounded state |
| Red Marker | Sphere at estimated splat center |
| P Key | Teleport to splat center |
| Console | Splat loading status and errors |

## Limitations

1. **No Collision** — Splat geometry has no collision; player walks through everything
2. **Simple Ground Check** — Uses Y-position comparison, not raycasting
3. **No Wall Collision** — Player can pass through all objects
4. **Custom Physics** — Velocity-based system, not rigidbody

## Troubleshooting

### "Player falls through the floor"
→ Expected behavior — no collision system exists.

### "Splat not loading"
1. Verify `scene.ply` or `scene.sog` exists in `public/`
2. Check browser console for CORS or parsing errors
3. Try the alternate file format

### "Mouse look not working"
1. Click the canvas to enable pointer lock
2. Press ESC to release pointer lock
3. Some browsers block pointer lock in iframes

### "View is upside down"
Adjust rotation in `loadSplat()`:
```typescript
splat.setEulerAngles(90, 0, 0);  // Try different values
```

## Appendix

### Dependencies

| Package | Version | Purpose |
|---------|---------|---------|
| `playcanvas` | ^2.19.1 | 3D rendering engine |
| `@playcanvas/react` | ^0.11.3 | React bindings for PlayCanvas |
| `react` | ^18.2.0 | UI framework |
| `vite` | ^5.2.0 | Build tool |
| `tailwindcss` | ^4.3.0 | CSS utilities |
| `typescript` | ^6.0.3 | Type safety |

### Future Improvements

- [ ] Collision system for splat geometry
- [ ] Raycast-based ground detection
- [ ] Wall / object collision
- [ ] Extract FPS controller to separate module
- [ ] Teleportation targets
- [ ] Collision visualization
