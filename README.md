# PlayCanvas Gaussian Splat Walkthrough

A React-based first-person walkthrough experience using PlayCanvas with Gaussian Splat rendering.

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      Scene World                            │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│   ┌─────────────────────────────────────────────────────┐   │
│   │          Gaussian Splat (scene.ply / scene.sog)     │   │
│   │          • Render-only (no collision)              │   │
│   │          • Baked-in colors, no lighting needed       │   │
│   │          • Configurable rotation via setEulerAngles │   │
│   └─────────────────────────────────────────────────────┘   │
│                                                             │
│   ┌─────────────────────────────────────────────────────┐   │
│   │              Player (FPS Controller)                │   │
│   │          • WASD Movement                           │   │
│   │          • Mouse Look (Pointer Lock)                │   │
│   │          • Jump (Space)                            │   │
│   │          • Sprint (Shift)                           │   │
│   │          • Simple ground detection (height check)  │   │
│   └─────────────────────────────────────────────────────┘   │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

**Note:** Gaussian Splats are render-only. This application does NOT include a collision system for the splat geometry.

## Project Structure

```
src/
├── main.jsx          # Entry point
├── App.jsx           # Main application (all logic)
└── styles.css        # UI styles
public/
├── scene.sog         # Gaussian splat file (SOG format) - Production
└── scene.ply         # Gaussian splat file (PLY format) - Backup/Debug
```

> **Format Recommendation:** Use `.sog` for production (smaller file size, faster loading). Keep `.ply` as backup for debugging if needed.

## Features

### Gaussian Splat Rendering
- Supports both `.sog` (production) and `.ply` (backup) formats
- Automatic format detection and fallback
- Configurable rotation for view correction

### Player Controller (built-in)
Settings are in `setupFPSController()` function in `App.jsx`:

```javascript
const walkSpeed = 5;        // Walk speed (units/sec)
const sprintSpeed = 10;     // Sprint speed (units/sec)
const jumpForce = 7;        // Jump force
const gravity = -20;        // Gravity strength
const sensitivity = 0.15;   // Mouse sensitivity
const playerHeight = 0.5;   // Player eye height
```

### Camera Settings
In `createPlayer()` function:

```javascript
cameraEntity.addComponent("camera", {
  fov: 75,                 // Field of view (degrees)
  nearClip: 0.1,           // Near clip plane (meters)
  farClip: 1000,           // Far clip plane (meters)
  clearColor: new pc.Color(0.02, 0.04, 0.08),
  gammaCorrection: pc.GAMMA_SRGB,
  tonemap: pc.TONEMAP_FILMIC,
});
```

### Splat Rotation
The splat entity rotation can be adjusted to correct view orientation:

```javascript
// In loadSplat() function
splat.setEulerAngles(180, 0, 0);  // X, Y, Z rotation
```

| Value | Effect |
|-------|--------|
| `0, 0, 0` | No rotation |
| `90, 0, 0` | Top-down view |
| `180, 0, 0` | Flipped 180° |
| `-90, 0, 0` | Bottom-up view |

## Controls

| Input | Action |
|-------|--------|
| W/A/S/D | Move forward/left/backward/right |
| Mouse | Look around (after clicking canvas) |
| Space | Jump |
| Shift | Sprint |
| P | Teleport to splat center (debug) |
| ESC | Release mouse pointer |

## Installation & Running

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build
```

## How It Works

### 1. Initialization
1. User clicks to start
2. PlayCanvas application is created
3. GSplatHandler is registered for `.ply`/`.sog` files
4. Player entity with camera is created
5. Splat file is loaded asynchronously

### 2. Player Movement
- **Forward/Backward**: Uses camera's forward vector (Y-component removed for floor-locked movement)
- **Strafing**: Uses camera's right vector
- **Ground Detection**: Simple Y-position check (not raycasting)
- **Gravity**: Applied every frame, velocity-based

### 3. Mouse Look
- Pointer Lock API for seamless FPS camera control
- Yaw (Y-axis rotation) for left/right look
- Pitch (X-axis rotation) for up/down look, clamped to ±89°

### 4. Splat Loading
1. Try loading `scene.ply` first
2. Check Content-Type to avoid Vite returning HTML
3. Fall back to `scene.sog` if needed
4. Apply rotation transform if needed
5. Place player at origin

## Debug Features

- **HUD Display**: Shows position (x, y, z) and grounded state
- **Red Sphere Marker**: Placed at estimated splat center
- **Press P**: Teleport to splat center
- **Console Logs**: Splat loading status and errors

## Limitations

1. **No Collision**: Splat geometry has no collision - player passes through
2. **Simple Ground Check**: Uses height comparison, not proper raycasting
3. **No Wall Collision**: Player can walk through everything
4. **No Gravity Physics**: Custom velocity-based physics instead of rigidbody

## Troubleshooting

### "Player falls through everything"
This is expected - there is no collision system. Player uses simple height-based ground detection.

### "Splat not loading"
1. Ensure `scene.ply` or `scene.sog` is in the `public/` folder
2. Check browser console for CORS or parsing errors
3. Try the alternate file format

### "Mouse look not working"
1. Click on the canvas to enable pointer lock
2. Press ESC to release pointer lock
3. Some browsers block pointer lock in iframes

### "View is upside down"
Adjust splat rotation in `loadSplat()`:
```javascript
splat.setEulerAngles(90, 0, 0);   // Try different values
```

## Future Improvements

- Add collision system for splat geometry
- Implement proper raycast-based ground detection
- Add wall/object collision
- Export FPS controller to separate module
- Add teleportation targets
- Add collision visualization

## Dependencies

- `playcanvas` - 3D rendering engine (v1.74.x - stable for gsplat)
- `@playcanvas/react` - React bindings for PlayCanvas (v0.11.x)
- `react` - UI framework (v18.x)
- `vite` - Build tool (v5.x)

> **Note:** PlayCanvas 2.x có known issue với Vite dev worker (`__publicField` error). Dùng 1.74.x để stability tốt nhất.
