/**
 * PlayCanvas Gaussian Splat Walkthrough - Fixed Canvas First
 */

import React, { useState, useEffect, useRef } from "react";
import * as pc from "playcanvas";

import "./styles.css";

let app = null;
let playerEntity = null;
let cameraEntity = null;
let controllerState = null;
let splatAsset = null;
let splatEntityGlobal = null;
let splatCenterEstimate = new pc.Vec3(0, 0, 0);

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
        (min.z + max.z) / 2,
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
        (min.z + max.z) / 2,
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
        (minz + maxz) / 2,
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
          (b.min.z + b.max.z) / 2,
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
  const canvasRef = useRef(null);
  const hudRef = useRef({ pos: { x: 0, y: 0, z: 0 }, grounded: true });
  const initializedRef = useRef(false);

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

  const initPlayCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    setText("Creating app...");

    try {
      app = new pc.Application(canvas, {
        mouse: new pc.Mouse(canvas),
        keyboard: new pc.Keyboard(window),
        graphicsDeviceOptions: { antialias: true },
      });

      app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
      app.setCanvasResolution(pc.RESOLUTION_AUTO);
      app.start();

      // Register GSplatHandler so PlayCanvas can load .ply/.sog splat files
      app.loader.addHandler("gsplat", new pc.GSplatHandler(app));

      setText("Setting up...");
      setProgress(20);

      // Gaussian splats have baked-in colors — no external lighting needed
      app.scene.ambientLight = new pc.Color(0, 0, 0);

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
    };

    const walkSpeed = 5,
      sprintSpeed = 10,
      jumpForce = 7,
      gravity = -20,
      sensitivity = 0.15,
      playerHeight = 0.5;

    // Ground detection using raycast
    const checkGrounded = () => {
      // Raycast from player's feet downward
      const start = controllerState.position.clone();
      const end = start.clone();
      end.y -= playerHeight + 0.2; // Cast ray slightly below ground

      try {
        if (app.systems.rigidbody && app.systems.rigidbody.raycastFirst) {
          const result = app.systems.rigidbody.raycastFirst(start, end);
          return result !== null && result.entity;
        }
      } catch (e) {
        // Fallback if rigidbody raycast fails
      }

      // Fallback: simple height check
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

    app.keyboard.on("keydown", (e) => {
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
          const playerPos = new pc.Vec3(center.x, center.y + 10, center.z + 5);
          teleportTo(playerPos);
          cameraEntity.lookAt(center.x, center.y, center.z);
          console.log("Teleported to splat center:", playerPos);
        } else {
          console.log("Splat not loaded yet");
        }
      }
    });

    app.keyboard.on("keyup", (e) => {
      if (e.key === pc.KEY_W) controllerState.forward = false;
      if (e.key === pc.KEY_S) controllerState.backward = false;
      if (e.key === pc.KEY_A) controllerState.left = false;
      if (e.key === pc.KEY_D) controllerState.right = false;
      if (e.key === pc.KEY_SHIFT) controllerState.sprint = false;
      if (e.key === pc.KEY_SPACE) controllerState.canJump = true;
    });

    app.mouse.on("mousedown", () => app.mouse.enablePointerLock());
    app.mouse.on("mousemove", (e) => {
      if (document.pointerLockElement) {
        controllerState.yaw -= e.dx * sensitivity;
        controllerState.pitch -= e.dy * sensitivity;
        controllerState.pitch = Math.max(
          -89,
          Math.min(89, controllerState.pitch),
        );
        const yawQ = new pc.Quat().setFromAxisAngle(
          pc.Vec3.UP,
          controllerState.yaw,
        );
        const pitchQ = new pc.Quat().setFromAxisAngle(
          pc.Vec3.RIGHT,
          controllerState.pitch,
        );
        yawQ.mul(pitchQ);
        cameraEntity.setRotation(yawQ);
      }
    });

    app.mouse.disableContextMenu();

    let lastTime = performance.now();
    app.on("update", (dt) => {
      dt = Math.min((performance.now() - lastTime) / 1000, 0.1);
      lastTime = performance.now();

      const camRot = cameraEntity.getRotation();
      const fwd = camRot.transformVector(new pc.Vec3(0, 0, -1));
      fwd.y = 0;
      fwd.normalize();
      const rgt = camRot.transformVector(new pc.Vec3(1, 0, 0));
      rgt.y = 0;
      rgt.normalize();

      const move = new pc.Vec3();
      if (controllerState.forward) move.add(fwd);
      if (controllerState.backward) move.sub(fwd);
      if (controllerState.right) move.add(rgt);
      if (controllerState.left) move.sub(rgt);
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
        // Snap to ground surface
        controllerState.position.y = Math.max(
          controllerState.position.y,
          playerHeight,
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
    });
  };

  const loadSplat = async () => {
    if (!app) return;

    // Prefer the .ply scene if available; fallback to .sog on error
    let sceneUrl = "/scene.ply";
    let triedFallback = false;

    // Before attempting to load the binary as a gsplat, check the server's Content-Type.
    // Vite dev server can sometimes return the SPA index.html for unknown routes,
    // which causes the "Invalid ply header" error when the binary parser receives HTML.
    try {
      const head = await fetch(sceneUrl, { method: "HEAD" });
      const ct = head.headers.get("content-type") || "";
      if (ct.includes("text/html")) {
        console.warn(
          "Dev server returned HTML for",
          sceneUrl,
          "content-type:",
          ct,
        );
        // try the other filename before creating the asset
        sceneUrl = "/scene.sog";
      }
    } catch (e) {
      console.warn("HEAD request failed for", sceneUrl, e);
    }

    splatAsset = new pc.Asset("splat", "gsplat", { url: sceneUrl });

    splatAsset.on("load", () => {
      const splat = new pc.Entity("Splat");
      splat.addComponent("gsplat", { asset: splatAsset });
      // Rotate 180° on X to flip the view
      splat.setEulerAngles(180, 0, 0);
      app.root.addChild(splat);
      // keep global reference for debugging/teleport
      splatEntityGlobal = splat;

      // create a small red debug marker at the splat's origin so we can see where the loader thinks the center is
      try {
        const marker = new pc.Entity("SplatCenterMarker");
        marker.addComponent("model", { type: "sphere" });
        marker.setLocalScale(0.5, 0.5, 0.5);
        const mat = new pc.StandardMaterial();
        mat.emissive = new pc.Color(1, 0, 0);
        mat.update();
        marker.model.material = mat;
        // Try to compute a more reliable center using asset metadata or positions
        const centerPos = estimateSplatCenter(splatAsset, splat);
        marker.setPosition(centerPos.x, centerPos.y + 0.25, centerPos.z);
        app.root.addChild(marker);
        console.log("Placed debug marker at", centerPos);
      } catch (e) {
        console.warn("Could not create debug marker:", e);
      }

      // After adding the splat, keep player at origin position (0, 0, 0)
      // Player starts at y = playerHeight (0.5) to be "grounded"
      try {
        const playerStartPos = new pc.Vec3(0, 0.5, 0);

        playerEntity.setPosition(playerStartPos);

        // Sync controller state with new position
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
        // create a new asset and load it
        splatAsset = new pc.Asset("splat", "gsplat", { url: sceneUrl });

        // reattach handlers
        splatAsset.on("load", () => {
          const splat = new pc.Entity("Splat");
          splat.addComponent("gsplat", { asset: splatAsset });
          // Rotate 180° on X to flip the view
          splat.setEulerAngles(180, 0, 0);
          app.root.addChild(splat);

          // Estimate center and teleport player
          try {
            // Keep player at origin position (0, 0, 0) - same as primary handler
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
          <h2>Click to Enter</h2>
          <p>WASD + Mouse + Space + Shift</p>
        </div>
      </div>
    );
  }

  // Canvas is ALWAYS rendered now
  return (
    <div
      className="canvas-container"
      onClick={() => document.body.requestPointerLock?.()}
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
          <h3>Controls</h3>
          <p>
            <kbd>W</kbd>
            <kbd>A</kbd>
            <kbd>S</kbd>
            <kbd>D</kbd> Move
          </p>
          <p>
            <kbd>Mouse</kbd> Look
          </p>
          <p>
            <kbd>Space</kbd> Jump
          </p>
          <p>
            <kbd>Shift</kbd> Sprint
          </p>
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
