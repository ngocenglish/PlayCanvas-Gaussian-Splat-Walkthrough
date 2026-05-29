/**
 * PlayCanvas Gaussian Splat Walkthrough - Fixed Canvas First
 * Mobile-ready with touch controls
 */

import React, { useState, useEffect, useRef } from "react";
import * as pc from "playcanvas";
import type { Application, Entity, Asset, Vec3, Quat, Color } from "playcanvas";

import { TouchControls } from "./TouchControls";

let app: Application | null = null;
let playerEntity: Entity | null = null;
let cameraEntity: Entity | null = null;
let controllerState: ControllerState | null = null;
let splatAsset: Asset | null = null;
let splatEntityGlobal: Entity | null = null;
let splatCenterEstimate: pc.Vec3 = new pc.Vec3(0, 0, 0);
let touchControls: TouchControls | null = null;

interface ControllerState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  sprint: boolean;
  yaw: number;
  pitch: number;
  velocity: pc.Vec3;
  position: pc.Vec3;
  isGrounded: boolean;
  canJump: boolean;
  touchForward: number;
  touchRight: number;
}

interface EventHandlers {
  keydown: ((e: pc.KeyboardEvent) => void) | null;
  keyup: ((e: pc.KeyboardEvent) => void) | null;
  mousedown: (() => void) | null;
  mousemove: ((e: pc.MouseEvent) => void) | null;
  update: ((dt: number) => void) | null;
}

function estimateSplatCenter(asset: Asset | null, entity: Entity | null): pc.Vec3 {
  try {
    const res = asset?.resource as Record<string, unknown> | undefined;

    if (res?.aabb && typeof res.aabb === 'object') {
      const aabb = res.aabb as { min: { x: number; y: number; z: number }; max: { x: number; y: number; z: number } };
      if (aabb.min && aabb.max) {
        console.log("estimateSplatCenter: using resource.aabb");
        const center = new pc.Vec3(
          (aabb.min.x + aabb.max.x) / 2,
          (aabb.min.y + aabb.max.y) / 2,
          (aabb.min.z + aabb.max.z) / 2
        );
        splatCenterEstimate.copy(center);
        return center;
      }
    }

    if (res?.boundingBox && typeof res.boundingBox === 'object') {
      const bb = res.boundingBox as { min: { x: number; y: number; z: number }; max: { x: number; y: number; z: number } };
      if (bb.min && bb.max) {
        console.log("estimateSplatCenter: using resource.boundingBox");
        const center = new pc.Vec3(
          (bb.min.x + bb.max.x) / 2,
          (bb.min.y + bb.max.y) / 2,
          (bb.min.z + bb.max.z) / 2
        );
        splatCenterEstimate.copy(center);
        return center;
      }
    }

    if (res?.positions && Array.isArray(res.positions) && (res.positions as number[]).length >= 3) {
      const pos = res.positions as number[];
      let minx = Infinity, miny = Infinity, minz = Infinity;
      let maxx = -Infinity, maxy = -Infinity, maxz = -Infinity;
      for (let i = 0; i < pos.length; i += 3) {
        const x = pos[i], y = pos[i + 1], z = pos[i + 2];
        if (x < minx) minx = x;
        if (y < miny) miny = y;
        if (z < minz) minz = z;
        if (x > maxx) maxx = x;
        if (y > maxy) maxy = y;
        if (z > maxz) maxz = z;
      }
      console.log("estimateSplatCenter: using resource.positions");
      const center = new pc.Vec3(
        (minx + maxx) / 2,
        (miny + maxy) / 2,
        (minz + maxz) / 2
      );
      splatCenterEstimate.copy(center);
      return center;
    }
  } catch (e) {
    console.warn("estimateSplatCenter error:", e);
  }

  console.log("estimateSplatCenter: falling back to entity position");
  const fallback = entity ? entity.getPosition().clone() : new pc.Vec3(0, 0, 0);
  splatCenterEstimate.copy(fallback);
  return fallback;
}

function App() {
  const [started, setStarted] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [ready, setReady] = useState(false);
  const [text, setText] = useState("Click to Start");
  const [progress, setProgress] = useState(0);
  const [isMobile, setIsMobile] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hudRef = useRef({ pos: new pc.Vec3(0, 0, 0), grounded: true });
  const initializedRef = useRef(false);
  const touchControlsRef = useRef<TouchControls | null>(null);

  useEffect(() => {
    const mobile =
      /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
        navigator.userAgent
      ) ||
      (navigator.maxTouchPoints > 0 && window.innerWidth < 1024);
    setIsMobile(mobile);

    if (mobile) {
      document.body.classList.add("touch-device");
    }
  }, []);

  useEffect(() => {
    const handler = () => setIsLocked(!!document.pointerLockElement);
    document.addEventListener("pointerlockchange", handler);
    return () => document.removeEventListener("pointerlockchange", handler);
  }, []);

  useEffect(() => {
    if (started && canvasRef.current && !initializedRef.current) {
      initializedRef.current = true;
      initPlayCanvas();
    }
  }, [started]);

  useEffect(() => {
    if (ready && canvasRef.current && !touchControlsRef.current) {
      initTouchControls();
    }
  }, [ready]);

  useEffect(() => {
    return () => {
      if (touchControls) {
        touchControls.destroy();
        touchControls = null;
      }
      
      if (app) {
        if (app._fpsControllerHandlers) {
          const handlers = app._fpsControllerHandlers as EventHandlers;
          if (handlers.keydown) app.keyboard.off("keydown", handlers.keydown);
          if (handlers.keyup) app.keyboard.off("keyup", handlers.keyup);
          if (handlers.mousedown) app.mouse.off("mousedown", handlers.mousedown);
          if (handlers.mousemove) app.mouse.off("mousemove", handlers.mousemove);
          if (handlers.update) {
            app.off("update", handlers.update);
            app.mouse.off("update", handlers.update);
          }
          delete (app as unknown as Record<string, unknown>)._fpsControllerHandlers;
        }
        
        if (app.root) {
          app.root.destroy();
        }
        
        app.destroy();
        app = null;
      }
      
      playerEntity = null;
      cameraEntity = null;
      controllerState = null;
      splatAsset = null;
      splatEntityGlobal = null;
    };
  }, []);

  const initTouchControls = () => {
    if (!canvasRef.current || touchControlsRef.current) return;

    touchControls = new TouchControls(canvasRef.current, {
      joystickRadius: 50,
      lookSensitivity: 0.5,
    });

    touchControls.createUI();
    touchControlsRef.current = touchControls;

    touchControls.requestLandscape();

    touchControls.onJoystickMove = (output) => {
      if (controllerState) {
        controllerState.touchForward = output.y;
        controllerState.touchRight = output.x;
      }
    };

    touchControls.onLook = (delta) => {
      if (controllerState && cameraEntity) {
        controllerState.yaw -= delta.x;
        controllerState.pitch -= delta.y;
        controllerState.pitch = Math.max(
          -89,
          Math.min(89, controllerState.pitch)
        );

        const yawQ = new pc.Quat().setFromAxisAngle(
          pc.Vec3.UP,
          controllerState.yaw
        );
        const pitchQ = new pc.Quat().setFromAxisAngle(
          pc.Vec3.RIGHT,
          controllerState.pitch
        );
        yawQ.mul(pitchQ);
        cameraEntity.setRotation(yawQ);
      }
    };

    touchControls.onJump = (pressed) => {
      if (
        controllerState &&
        pressed &&
        controllerState.canJump &&
        controllerState.isGrounded
      ) {
        controllerState.velocity.y = 7;
        controllerState.isGrounded = false;
        controllerState.canJump = false;
      } else if (!pressed) {
        controllerState!.canJump = true;
      }
    };

    touchControls.show();
    console.log("[App] Touch controls initialized");
  };

  const initPlayCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    setText("Creating app...");

    try {
      app = new pc.Application(canvas, {
        mouse: new pc.Mouse(canvas),
        keyboard: new pc.Keyboard(window as unknown as HTMLElement),
        graphicsDeviceOptions: {
          antialias: true,
          alpha: false,
          preferWebGl2: true,
          powerPreference: 'high-performance'
        },
      });

      app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
      app.setCanvasResolution(pc.RESOLUTION_AUTO);

      app.loader.addHandler("gsplat", new pc.GSplatHandler(app));

      setText("Setting up...");
      setProgress(20);

      app.start();

      setTimeout(() => {
        setText("Creating player...");
        setProgress(40);
        createPlayer();
      }, 100);
    } catch (error) {
      console.error("Init error:", error);
      setText("Error: " + (error as Error).message);
    }
  };

  const createPlayer = () => {
    if (!app) return;

    playerEntity = new pc.Entity("Player");
    playerEntity.setPosition(0, 1.8, 0);
    playerEntity.setEulerAngles(0, 0, 0);

    cameraEntity = new pc.Entity("Camera");
    cameraEntity.addComponent("camera", {
      fov: 75,
      nearClip: 0.1,
      farClip: 1000,
      clearColor: new pc.Color(0.02, 0.04, 0.08),
      gammaCorrection: pc.GAMMA_SRGB,
      tonemap: pc.TONEMAP_FILMIC,
    });
    cameraEntity.setLocalPosition(0, 0, 0);
    playerEntity.addChild(cameraEntity);

    app.root.addChild(playerEntity);
    setupFPSController();

    setTimeout(() => {
      setText("Loading splat...");
      setProgress(60);
      loadSplat();
    }, 100);
  };

  const setupFPSController = () => {
    if (!app || !playerEntity || !cameraEntity) return;

    controllerState = {
      forward: false,
      backward: false,
      left: false,
      right: false,
      sprint: false,
      yaw: 0,
      pitch: 0,
      velocity: new pc.Vec3(),
      position: playerEntity.getPosition().clone(),
      isGrounded: true,
      canJump: true,
      touchForward: 0,
      touchRight: 0,
    };

    const walkSpeed = 5,
      sprintSpeed = 10,
      jumpForce = 7,
      gravity = -20,
      sensitivity = 0.15,
      playerHeight = 0.5;

    const eventHandlers: EventHandlers = {
      keydown: null,
      keyup: null,
      mousedown: null,
      mousemove: null,
      update: null
    };

    let lastTime = performance.now();

    const checkGrounded = (): boolean => {
      const start = controllerState!.position.clone();
      const end = start.clone();
      end.y -= playerHeight + 0.2;

      try {
        if (app!.systems.rigidbody && app!.systems.rigidbody.raycastFirst) {
          const result = app!.systems.rigidbody.raycastFirst(start, end);
          return result !== null && result.entity;
        }
      } catch {
        // Fallback
      }

      return controllerState!.position.y <= playerHeight + 0.1;
    };

    const teleportTo = (pos: pc.Vec3) => {
      playerEntity!.setPosition(pos);
      controllerState!.position.copy(pos);
      controllerState!.velocity.set(0, 0, 0);
      controllerState!.isGrounded = false;
      controllerState!.yaw = 0;
      controllerState!.pitch = 0;
      hudRef.current = { pos: pos.clone(), grounded: false };
    };

    eventHandlers.keydown = (e) => {
      if (e.key === pc.KEY_W) controllerState!.forward = true;
      if (e.key === pc.KEY_S) controllerState!.backward = true;
      if (e.key === pc.KEY_A) controllerState!.left = true;
      if (e.key === pc.KEY_D) controllerState!.right = true;
      if (e.key === pc.KEY_SHIFT) controllerState!.sprint = true;
      if (
        e.key === pc.KEY_SPACE &&
        controllerState!.canJump &&
        controllerState!.isGrounded
      ) {
        controllerState!.velocity.y = jumpForce;
        controllerState!.isGrounded = false;
        controllerState!.canJump = false;
      }
      if (e.key === pc.KEY_P) {
        if (splatCenterEstimate) {
          const center = splatCenterEstimate;
          const playerPos = new pc.Vec3(
            center.x,
            center.y + 10,
            center.z + 5
          );
          teleportTo(playerPos);
          cameraEntity!.lookAt(center.x, center.y, center.z);
          console.log("Teleported to splat center:", playerPos);
        } else {
          console.log("Splat not loaded yet");
        }
      }
    };

    eventHandlers.keyup = (e) => {
      if (e.key === pc.KEY_W) controllerState!.forward = false;
      if (e.key === pc.KEY_S) controllerState!.backward = false;
      if (e.key === pc.KEY_A) controllerState!.left = false;
      if (e.key === pc.KEY_D) controllerState!.right = false;
      if (e.key === pc.KEY_SHIFT) controllerState!.sprint = false;
      if (e.key === pc.KEY_SPACE) controllerState!.canJump = true;
    };

    eventHandlers.mousedown = () => app!.mouse.enablePointerLock();

    eventHandlers.mousemove = (e) => {
      if (document.pointerLockElement) {
        controllerState!.yaw -= e.dx * sensitivity;
        controllerState!.pitch -= e.dy * sensitivity;
        controllerState!.pitch = Math.max(
          -89,
          Math.min(89, controllerState!.pitch)
        );
        const yawQ = new pc.Quat().setFromAxisAngle(
          pc.Vec3.UP,
          controllerState!.yaw
        );
        const pitchQ = new pc.Quat().setFromAxisAngle(
          pc.Vec3.RIGHT,
          controllerState!.pitch
        );
        yawQ.mul(pitchQ);
        cameraEntity!.setRotation(yawQ);
      }
    };

    eventHandlers.update = (dt) => {
      dt = Math.min((performance.now() - lastTime) / 1000, 0.1);
      lastTime = performance.now();

      const camRot = cameraEntity!.getRotation();
      const fwd = camRot.transformVector(new pc.Vec3(0, 0, -1));
      fwd.y = 0;
      fwd.normalize();
      const rgt = camRot.transformVector(new pc.Vec3(1, 0, 0));
      rgt.y = 0;
      rgt.normalize();

      let moveX = 0;
      let moveZ = 0;

      if (controllerState!.forward) moveZ -= 1;
      if (controllerState!.backward) moveZ += 1;
      if (controllerState!.right) moveX += 1;
      if (controllerState!.left) moveX -= 1;

      if (controllerState!.touchForward !== 0 || controllerState!.touchRight !== 0) {
        moveZ = controllerState!.touchForward;
        moveX = controllerState!.touchRight;
      }

      const move = new pc.Vec3();
      if (moveZ !== 0) move.add(fwd.clone().mulScalar(-moveZ));
      if (moveX !== 0) move.add(rgt.clone().mulScalar(moveX));
      if (move.length() > 0) move.normalize();

      const speed = controllerState!.sprint ? sprintSpeed : walkSpeed;
      controllerState!.velocity.x = move.x * speed;
      controllerState!.velocity.z = move.z * speed;

      controllerState!.velocity.y += gravity * dt;

      controllerState!.position.x += controllerState!.velocity.x * dt;
      controllerState!.position.y += controllerState!.velocity.y * dt;
      controllerState!.position.z += controllerState!.velocity.z * dt;

      const grounded = checkGrounded();

      if (grounded && controllerState!.velocity.y <= 0) {
        controllerState!.position.y = Math.max(
          controllerState!.position.y,
          playerHeight
        );
        controllerState!.velocity.y = 0;
        controllerState!.isGrounded = true;
      } else if (!grounded) {
        controllerState!.isGrounded = false;
      }

      if (controllerState!.position.y < playerHeight) {
        controllerState!.position.y = playerHeight;
        controllerState!.velocity.y = 0;
        controllerState!.isGrounded = true;
      }

      playerEntity!.setPosition(controllerState!.position);
      hudRef.current = {
        pos: controllerState!.position.clone(),
        grounded: controllerState!.isGrounded,
      };
    };

    app.keyboard.on("keydown", eventHandlers.keydown);
    app.keyboard.on("keyup", eventHandlers.keyup);
    app.mouse.on("mousedown", eventHandlers.mousedown);
    app.mouse.on("mousemove", eventHandlers.mousemove);
    app.mouse.on("update", eventHandlers.update);
    app.on("update", eventHandlers.update);

    app.mouse.disableContextMenu();

    (app as unknown as Record<string, unknown>)._fpsControllerHandlers = eventHandlers;
  };

  const loadSplat = async () => {
    if (!app) return;

    const sceneUrl = "/scene.sog";
    splatAsset = new pc.Asset("splat", "gsplat", { url: sceneUrl });

    splatAsset.on("load", () => {
      const splat = new pc.Entity("Splat");
      splat.addComponent("gsplat", { asset: splatAsset });
      splat.setEulerAngles(180, 0, 0);
      app!.root.addChild(splat);
      splatEntityGlobal = splat;

      try {
        const playerStartPos = new pc.Vec3(0, 0.5, 0);
        playerEntity!.setPosition(playerStartPos);

        if (controllerState && controllerState.position) {
          controllerState.position.copy(playerStartPos);
          controllerState.velocity.set(0, 0, 0);
          controllerState.isGrounded = true;
          controllerState.yaw = 0;
          controllerState.pitch = 0;
        }

        hudRef.current = { pos: playerStartPos.clone(), grounded: true };
        console.log("Player starting at origin:", playerStartPos);
      } catch (e) {
        console.warn("Failed to set player start position:", e);
      }

      console.log("Splat loaded!");
      setProgress(100);
      setText("Ready!");
      setReady(true);
    });

    splatAsset.on("error", (err) => {
      console.error("Splat load error:", err);
      setText("Error: " + err);
      setProgress(0);
    });

    splatAsset.on("progress", (p) => {
      setProgress(60 + p * 35);
    });

    app.assets.add(splatAsset);
    app.assets.load(splatAsset);
  };

  const handleStart = () => {
    setStarted(true);
  };

  if (!started) {
    return (
      <div className="splash-screen">
        <div className="splash-bg">
          <div className="splash-glow-1"></div>
          <div className="splash-glow-2"></div>
          <div className="splash-glow-3"></div>
          <div className="splash-particles"></div>
        </div>

        <div className="splash-content">
          <div className="splash-badge">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 3L2 12h3v9h6v-6h2v6h6v-9h3L12 3z"/>
            </svg>
            <span>Interactive 3D Experience</span>
          </div>

          <h1 className="splash-title">
            Gaussian<br/>Splat Viewer
          </h1>

          <p className="splash-subtitle">
            Explore photorealistic 3D scenes captured in stunning detail.
            Move freely through space, discover every angle.
          </p>

          <button className="splash-cta" onClick={handleStart}>
            <span className="cta-text">Enter Experience</span>
            <svg className="cta-arrow" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M5 12h14M12 5l7 7-7 7"/>
            </svg>
            <div className="cta-glow"></div>
          </button>

          <div className="splash-controls-hint">
            <div className="hint-icon">
              {isMobile ? (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="5" y="2" width="14" height="20" rx="2"/>
                  <line x1="12" y1="18" x2="12" y2="18"/>
                </svg>
              ) : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="2" y="4" width="20" height="16" rx="2"/>
                  <path d="M8 10h.01M12 10h.01M16 10h.01M8 14h8"/>
                </svg>
              )}
            </div>
            <span className="hint-text">
              {isMobile ? "Joystick to move · Touch to look" : "WASD to move · Mouse to look · Space to jump · Shift to sprint"}
            </span>
          </div>
        </div>

        <div className="splash-bottom">
          <div className="splash-line"></div>
          <span className="splash-tech">Powered by PlayCanvas</span>
        </div>
      </div>
    );
  }

  return (
    <div
      className="canvas-container"
      onClick={() => {
        document.body.requestPointerLock?.();
        if (isMobile && touchControls) {
          touchControls.show();
        }
      }}
    >
      <canvas
        ref={canvasRef}
        style={{ width: "100%", height: "100%", display: "block" }}
      />

      {!ready && (
        <div
          className="loading-overlay"
          style={{ background: "rgba(0,0,0,0.8)" }}
        >
          <h1>Loading...</h1>
          <div className="loading-bar-container">
            <div className="loading-bar" style={{ width: `${progress}%` }} />
          </div>
          <p className="loading-text">{text}</p>
        </div>
      )}

      {isLocked && <div className="crosshair" />}

      {isLocked && ready && (
        <div className="hud">
          <div className="hud-row">
            <span className="hud-label">POS</span>
            <span className="hud-value">
              {hudRef.current.pos.x.toFixed(1)},{" "}
              {hudRef.current.pos.y.toFixed(1)},{" "}
              {hudRef.current.pos.z.toFixed(1)}
            </span>
          </div>
          <div className="hud-row">
            <span className="hud-label">STATE</span>
            <span className="hud-value">
              {hudRef.current.grounded ? "GROUNDED" : "AIRBORNE"}
            </span>
          </div>
        </div>
      )}

      {ready && (
        <div className="controls-hint">
          <div className="controls-header">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10"/>
              <path d="M12 16v-4M12 8h.01"/>
            </svg>
            <span>Controls</span>
          </div>
          {isMobile ? (
            <div className="controls-list">
              <div className="control-item">
                <span className="control-icon">🕹️</span>
                <span>Left: Move joystick</span>
              </div>
              <div className="control-item">
                <span className="control-icon">👆</span>
                <span>Right: Drag to look</span>
              </div>
              <div className="control-item">
                <span className="control-icon">⬆️</span>
                <span>Jump button</span>
              </div>
            </div>
          ) : (
            <div className="controls-list">
              <div className="control-item">
                <span className="control-keys">
                  <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>
                </span>
                <span>Move</span>
              </div>
              <div className="control-item">
                <span className="control-keys">
                  <kbd>Mouse</kbd>
                </span>
                <span>Look around</span>
              </div>
              <div className="control-item">
                <span className="control-keys">
                  <kbd>Space</kbd>
                </span>
                <span>Jump</span>
              </div>
              <div className="control-item">
                <span className="control-keys">
                  <kbd>Shift</kbd>
                </span>
                <span>Sprint</span>
              </div>
            </div>
          )}
        </div>
      )}

      {isLocked && ready && (
        <div className="click-to-start" style={{ top: "20px", bottom: "auto" }}>
          <p>Press ESC to release mouse</p>
        </div>
      )}
    </div>
  );
}

export default App;
