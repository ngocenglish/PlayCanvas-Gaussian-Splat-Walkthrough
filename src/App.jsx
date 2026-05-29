/**
 * PlayCanvas Gaussian Splat Walkthrough - Fixed Canvas First
 * Mobile-ready with touch controls
 */

import React, { useState, useEffect, useRef } from "react";
import * as pc from "playcanvas";

import "./styles.css";
import { TouchControls } from "./TouchControls";

let app = null;
let playerEntity = null;
let cameraEntity = null;
let controllerState = null;
let splatAsset = null;
let splatEntityGlobal = null;
let splatCenterEstimate = new pc.Vec3(0, 0, 0);
let touchControls = null;

// Try multiple strategies to estimate the splat's geometric center.
function estimateSplatCenter(asset, entity) {
  try {
    const res = asset && asset.resource;

    // 1) Common AABB layout: { aabb: { min: {x,y,z}, max: {x,y,z} } }
    if (res && res.aabb && res.aabb.min && res.aabb.max) {
      const min = res.aabb.min;
      const max = res.aabb.max;
      console.log("estimateSplatCenter: using resource.aabb");
      const center = new pc.Vec3(
        (min.x + max.x) / 2,
        (min.y + max.y) / 2,
        (min.z + max.z) / 2
      );
      splatCenterEstimate.copy(center);
      return center;
    }

    // 2) Alternate boundingBox naming
    if (res && res.boundingBox && res.boundingBox.min && res.boundingBox.max) {
      const min = res.boundingBox.min;
      const max = res.boundingBox.max;
      console.log("estimateSplatCenter: using resource.boundingBox");
      const center = new pc.Vec3(
        (min.x + max.x) / 2,
        (min.y + max.y) / 2,
        (min.z + max.z) / 2
      );
      splatCenterEstimate.copy(center);
      return center;
    }

    // 3) If raw positions are present (flat Float32Array style), compute min/max
    if (res && res.positions && res.positions.length >= 3) {
      const pos = res.positions;
      let minx = Infinity,
        miny = Infinity,
        minz = Infinity;
      let maxx = -Infinity,
        maxy = -Infinity,
        maxz = -Infinity;
      for (let i = 0; i < pos.length; i += 3) {
        const x = pos[i],
          y = pos[i + 1],
          z = pos[i + 2];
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

    // 4) Check gsplat component exposed bounds (if present on entity)
    if (entity && entity.gsplat && entity.gsplat.bounds) {
      const b = entity.gsplat.bounds;
      if (b.min && b.max) {
        console.log("estimateSplatCenter: using entity.gsplat.bounds");
        const center = new pc.Vec3(
          (b.min.x + b.max.x) / 2,
          (b.min.y + b.max.y) / 2,
          (b.min.z + b.max.z) / 2
        );
        splatCenterEstimate.copy(center);
        return center;
      }
    }

    // 5) Try meshInstance bounding box
    if (
      entity &&
      entity.render &&
      entity.render.meshInstances &&
      entity.render.meshInstances.length > 0
    ) {
      const meshInstance = entity.render.meshInstances[0];
      if (meshInstance.aabb) {
        const aabb = meshInstance.aabb;
        console.log("estimateSplatCenter: using meshInstance.aabb");
        const center = new pc.Vec3(aabb.center.x, aabb.center.y, aabb.center.z);
        splatCenterEstimate.copy(center);
        return center;
      }
    }
  } catch (e) {
    console.warn("estimateSplatCenter error:", e);
  }

  // Fallback: world position of the entity (may be 0,0,0)
  console.log("estimateSplatCenter: falling back to entity position");
  const fallback = entity ? entity.getPosition().clone() : new pc.Vec3(0, 0, 0);
  splatCenterEstimate.copy(fallback);
  return fallback;
}

export default function App() {
  const [started, setStarted] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [ready, setReady] = useState(false);
  const [text, setText] = useState("Click to Start");
  const [progress, setProgress] = useState(0);
  const [isMobile, setIsMobile] = useState(false);
  const canvasRef = useRef(null);
  const hudRef = useRef({ pos: { x: 0, y: 0, z: 0 }, grounded: true });
  const initializedRef = useRef(false);
  const touchControlsRef = useRef(null);

  // Detect mobile device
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

  // Pointer lock listener
  useEffect(() => {
    const handler = () => setIsLocked(!!document.pointerLockElement);
    document.addEventListener("pointerlockchange", handler);
    return () => document.removeEventListener("pointerlockchange", handler);
  }, []);

  // Initialize PlayCanvas when canvas is ready
  useEffect(() => {
    if (started && canvasRef.current && !initializedRef.current) {
      initializedRef.current = true;
      initPlayCanvas();
    }
  }, [started]);

  // Initialize touch controls after app starts
  useEffect(() => {
    if (ready && canvasRef.current && !touchControlsRef.current) {
      initTouchControls();
    }
  }, [ready]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      // Cleanup touch controls
      if (touchControls) {
        touchControls.destroy();
        touchControls = null;
      }
      
      // Cleanup PlayCanvas app
      if (app) {
        // Cleanup FPS controller event handlers
        if (app._fpsControllerHandlers) {
          const handlers = app._fpsControllerHandlers;
          if (handlers.keydown) app.keyboard.off("keydown", handlers.keydown);
          if (handlers.keyup) app.keyboard.off("keyup", handlers.keyup);
          if (handlers.mousedown) app.mouse.off("mousedown", handlers.mousedown);
          if (handlers.mousemove) app.mouse.off("mousemove", handlers.mousemove);
          if (handlers.update) {
            app.off("update", handlers.update);
            app.mouse.off("update", handlers.update);
          }
          delete app._fpsControllerHandlers;
        }
        
        // Destroy all entities
        if (app.root) {
          app.root.destroy();
        }
        
        // Destroy the app
        app.destroy();
        app = null;
      }
      
      // Cleanup global refs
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

    // Request landscape orientation on mobile
    touchControls.requestLandscape();

    // Setup touch callbacks
    touchControls.onJoystickMove = (output) => {
      if (controllerState) {
        controllerState.touchForward = -output.y;
        controllerState.touchRight = output.x;
      }
    };

    touchControls.onLook = (delta) => {
      if (controllerState && cameraEntity) {
        controllerState.yaw -= delta.x;
        controllerState.pitch -= delta.y; // Inverted for natural FPS feel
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
        controllerState.canJump = true;
      }
    };

    // Show touch controls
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
        keyboard: new pc.Keyboard(window),
        graphicsDeviceOptions: {
          antialias: true,
          alpha: false,
          preferWebGl2: true,
          powerPreference: 'high-performance'
        },
      });

      app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
      app.setCanvasResolution(pc.RESOLUTION_AUTO);

      // Scene settings for Gaussian Splats
      app.scene.gammaCorrection = pc.GAMMA_SRGB;
      app.scene.toneMapping = pc.TONEMAP_FILMIC;
      app.scene.exposure = 1.0;
      app.scene.ambientLight = new pc.Color(0, 0, 0);

      // Register GSplatHandler so PlayCanvas can load .ply/.sog splat files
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
      setText("Error: " + error.message);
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

    // Store event handler references for cleanup
    const eventHandlers = {
      keydown: null,
      keyup: null,
      mousedown: null,
      mousemove: null,
      update: null
    };

    // Delta time tracking
    let lastTime = performance.now();

    // Ground detection using raycast
    const checkGrounded = () => {
      const start = controllerState.position.clone();
      const end = start.clone();
      end.y -= playerHeight + 0.2;

      try {
        if (app.systems.rigidbody && app.systems.rigidbody.raycastFirst) {
          const result = app.systems.rigidbody.raycastFirst(start, end);
          return result !== null && result.entity;
        }
      } catch (e) {
        // Fallback if rigidbody raycast fails
      }

      return controllerState.position.y <= playerHeight + 0.1;
    };

    // Teleport to a specific position
    const teleportTo = (pos) => {
      playerEntity.setPosition(pos);
      controllerState.position.copy(pos);
      controllerState.velocity.set(0, 0, 0);
      controllerState.isGrounded = false;
      controllerState.yaw = 0;
      controllerState.pitch = 0;
      hudRef.current = { pos: pos.clone(), grounded: false };
    };

    // Key down handler
    eventHandlers.keydown = (e) => {
      if (e.key === pc.KEY_W) controllerState.forward = true;
      if (e.key === pc.KEY_S) controllerState.backward = true;
      if (e.key === pc.KEY_A) controllerState.left = true;
      if (e.key === pc.KEY_D) controllerState.right = true;
      if (e.key === pc.KEY_SHIFT) controllerState.sprint = true;
      if (
        e.key === pc.KEY_SPACE &&
        controllerState.canJump &&
        controllerState.isGrounded
      ) {
        controllerState.velocity.y = jumpForce;
        controllerState.isGrounded = false;
        controllerState.canJump = false;
      }
      // Debug: press P to teleport to splat center
      if (e.key === pc.KEY_P) {
        if (splatCenterEstimate) {
          const center = splatCenterEstimate;
          const playerPos = new pc.Vec3(
            center.x,
            center.y + 10,
            center.z + 5
          );
          teleportTo(playerPos);
          cameraEntity.lookAt(center.x, center.y, center.z);
          console.log("Teleported to splat center:", playerPos);
        } else {
          console.log("Splat not loaded yet");
        }
      }
    };

    // Key up handler
    eventHandlers.keyup = (e) => {
      if (e.key === pc.KEY_W) controllerState.forward = false;
      if (e.key === pc.KEY_S) controllerState.backward = false;
      if (e.key === pc.KEY_A) controllerState.left = false;
      if (e.key === pc.KEY_D) controllerState.right = false;
      if (e.key === pc.KEY_SHIFT) controllerState.sprint = false;
      if (e.key === pc.KEY_SPACE) controllerState.canJump = true;
    };

    // Mouse down handler
    eventHandlers.mousedown = () => app.mouse.enablePointerLock();

    // Mouse move handler
    eventHandlers.mousemove = (e) => {
      if (document.pointerLockElement) {
        controllerState.yaw -= e.dx * sensitivity;
        controllerState.pitch -= e.dy * sensitivity; // Inverted for natural FPS feel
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

    // Update loop handler
    eventHandlers.update = (dt) => {
      dt = Math.min((performance.now() - lastTime) / 1000, 0.1);
      lastTime = performance.now();

      const camRot = cameraEntity.getRotation();
      const fwd = camRot.transformVector(new pc.Vec3(0, 0, -1));
      fwd.y = 0;
      fwd.normalize();
      const rgt = camRot.transformVector(new pc.Vec3(1, 0, 0));
      rgt.y = 0;
      rgt.normalize();

      // Combine keyboard and touch input
      let moveX = 0;
      let moveZ = 0;

      if (controllerState.forward) moveZ -= 1;
      if (controllerState.backward) moveZ += 1;
      if (controllerState.right) moveX += 1;
      if (controllerState.left) moveX -= 1;

      // Add touch input (overrides if active)
      if (controllerState.touchForward !== 0 || controllerState.touchRight !== 0) {
        moveZ = controllerState.touchForward;
        moveX = controllerState.touchRight;
      }

      const move = new pc.Vec3();
      if (moveZ !== 0) move.add(fwd.clone().mulScalar(-moveZ));
      if (moveX !== 0) move.add(rgt.clone().mulScalar(moveX));
      if (move.length() > 0) move.normalize();

      const speed = controllerState.sprint ? sprintSpeed : walkSpeed;
      controllerState.velocity.x = move.x * speed;
      controllerState.velocity.z = move.z * speed;

      // Apply gravity
      controllerState.velocity.y += gravity * dt;

      // Update position
      controllerState.position.x += controllerState.velocity.x * dt;
      controllerState.position.y += controllerState.velocity.y * dt;
      controllerState.position.z += controllerState.velocity.z * dt;

      // Ground detection using raycast
      const grounded = checkGrounded();

      if (grounded && controllerState.velocity.y <= 0) {
        controllerState.position.y = Math.max(
          controllerState.position.y,
          playerHeight
        );
        controllerState.velocity.y = 0;
        controllerState.isGrounded = true;
      } else if (!grounded) {
        controllerState.isGrounded = false;
      }

      // Prevent falling through world (minimum Y)
      if (controllerState.position.y < playerHeight) {
        controllerState.position.y = playerHeight;
        controllerState.velocity.y = 0;
        controllerState.isGrounded = true;
      }

      playerEntity.setPosition(controllerState.position);
      hudRef.current = {
        pos: controllerState.position.clone(),
        grounded: controllerState.isGrounded,
      };
    };

    // Attach event listeners
    app.keyboard.on("keydown", eventHandlers.keydown);
    app.keyboard.on("keyup", eventHandlers.keyup);
    app.mouse.on("mousedown", eventHandlers.mousedown);
    app.mouse.on("mousemove", eventHandlers.mousemove);
    app.mouse.on("update", eventHandlers.update);
    app.on("update", eventHandlers.update);

    app.mouse.disableContextMenu();

    // Store handlers reference for cleanup
    app._fpsControllerHandlers = eventHandlers;
  };

  const loadSplat = async () => {
    if (!app) return;

    // Prefer the .ply scene if available; fallback to .sog on error
    let sceneUrl = "/scene.ply";
    let triedFallback = false;

    // Before attempting to load the binary as a gsplat, check the server's Content-Type.
    try {
      const head = await fetch(sceneUrl, { method: "HEAD" });
      const ct = head.headers.get("content-type") || "";
      if (ct.includes("text/html")) {
        console.warn(
          "Dev server returned HTML for",
          sceneUrl,
          "content-type:",
          ct
        );
        sceneUrl = "/scene.sog";
      }
    } catch (e) {
      console.warn("HEAD request failed for", sceneUrl, e);
    }

    splatAsset = new pc.Asset("splat", "gsplat", { url: sceneUrl });

    splatAsset.on("load", () => {
      const splat = new pc.Entity("Splat");
      splat.addComponent("gsplat", { asset: splatAsset });
      splat.setEulerAngles(180, 0, 0);
      app.root.addChild(splat);
      splatEntityGlobal = splat;

      // Keep player at origin position
      try {
        const playerStartPos = new pc.Vec3(0, 0.5, 0);
        playerEntity.setPosition(playerStartPos);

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
      console.warn("Splat error:", err);
      // If we tried .ply first and it failed, retry with .sog
      if (!triedFallback && sceneUrl.endsWith(".ply")) {
        triedFallback = true;
        sceneUrl = "/scene.sog";
        setText("Retrying with scene.sog...");
        splatAsset = new pc.Asset("splat", "gsplat", { url: sceneUrl });

        splatAsset.on("load", () => {
          const splat = new pc.Entity("Splat");
          splat.addComponent("gsplat", { asset: splatAsset });
          splat.setEulerAngles(180, 0, 0);
          app.root.addChild(splat);

          try {
            const playerStartPos = new pc.Vec3(0, 0.5, 0);
            playerEntity.setPosition(playerStartPos);

            if (controllerState && controllerState.position) {
              controllerState.position.copy(playerStartPos);
              controllerState.velocity.set(0, 0, 0);
              controllerState.isGrounded = true;
              controllerState.yaw = 0;
              controllerState.pitch = 0;
            }
            hudRef.current = { pos: playerStartPos.clone(), grounded: true };
            console.log("Player starting at origin (.sog):", playerStartPos);
          } catch (e) {
            console.warn("Failed to set player start position:", e);
          }

          console.log("Splat loaded (.sog fallback)!");
          setProgress(100);
          setText("Ready!");
          setReady(true);
        });

        splatAsset.on("error", (err2) => {
          console.warn("Splat error (ply):", err2);
          setText("Splat error: " + err2);
        });

        splatAsset.on("progress", (p) => {
          setProgress(60 + p * 35);
        });

        app.assets.add(splatAsset);
        app.assets.load(splatAsset);
        return;
      }

      setText("Splat error: " + err);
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

  // Before start - show splash screen
  if (!started) {
    return (
      <div className="loading-overlay">
        <h1>PlayCanvas Gaussian Splat</h1>
        <div className="click-to-start" onClick={handleStart}>
          <h2>Tap to Enter</h2>
          <p>
            {isMobile
              ? "Joystick + Touch to Look"
              : "WASD + Mouse + Space + Shift"}
          </p>
        </div>
      </div>
    );
  }

  // Canvas is ALWAYS rendered now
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
      {/* Canvas is always rendered */}
      <canvas
        ref={canvasRef}
        style={{ width: "100%", height: "100%", display: "block" }}
      />

      {/* Loading overlay */}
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

      {/* Crosshair */}
      {isLocked && <div className="crosshair" />}

      {/* HUD */}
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

      {/* Controls */}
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

      {/* Click to lock */}
      {isLocked && ready && (
        <div className="click-to-start" style={{ top: "20px", bottom: "auto" }}>
          <p>Press ESC to release mouse</p>
        </div>
      )}
    </div>
  );
}
