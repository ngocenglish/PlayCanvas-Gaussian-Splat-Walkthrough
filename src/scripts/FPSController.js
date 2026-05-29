/**
 * FPSController - First Person Shooter Controller
 * 
 * Features:
 * - WASD movement with smooth acceleration
 * - Mouse look with pointer lock
 * - Jump with double-jump prevention
 * - Sprint with Shift key
 * - Capsule collision for player body
 * - Ground detection
 * 
 * Architecture: This controller works with primitive colliders.
 * In the future, it will work seamlessly with scene_collision.glb
 * because the physics system is abstracted.
 */

import {
  BODYTYPE_KINEMATIC,
  Vec3,
  Quat,
  KEY_W,
  KEY_A,
  KEY_S,
  KEY_D,
  KEY_SPACE,
  KEY_SHIFT
} from 'playcanvas';

class FPSController {
  static scriptName = 'FPSController';
  
  constructor(args) {
    this.player = args.entity;
    this.app = args.app;
    
    // Movement settings
    this.walkSpeed = 5;
    this.sprintSpeed = 10;
    this.crouchSpeed = 2.5;
    
    // Physics settings
    this.jumpForce = 7;
    this.gravity = -20;
    this.groundCheckDistance = 0.1;
    
    // Mouse sensitivity
    this.mouseSensitivity = 0.1;
    
    // Player dimensions for capsule
    this.playerHeight = 1.8;
    this.playerRadius = 0.4;
    this.eyeHeight = 1.6;
    
    // State
    this.isGrounded = false;
    this.canJump = true;
    this.isSprinting = false;
    this.isCrouching = false;
    this.isPointerLocked = false;
    
    // Velocity
    this.velocity = new Vec3();
    this.horizontalVelocity = new Vec3();
    this.verticalVelocity = new Vec3();
    
    // Camera reference
    this.camera = null;
    
    // Input state
    this.keys = {
      forward: false,
      backward: false,
      left: false,
      right: false,
      jump: false,
      sprint: false
    };
    
    // Camera rotation
    this.cameraYaw = 0;
    this.cameraPitch = 0;
    this.maxPitch = 89;
    
    // Movement smoothing
    this.acceleration = 50;
    this.deceleration = 30;
    this.currentSpeed = 0;
    
    // Ground check
    this.groundNormal = new Vec3(0, 1, 0);
    this.lastGroundedTime = 0;
    this.coyoteTime = 0.1;
    
    // Slope handling
    this.maxSlopeAngle = 45;
    
    // Velocity clamping
    this.maxHorizontalSpeed = 15;
    this.maxVerticalSpeed = 50;
    
    // State change callback
    this.onStateChange = null;
  }
  
  initialize() {
    // Find camera entity (child of player)
    this.camera = this.player.findByName('Camera');
    if (!this.camera) {
      // Try to find camera in scene
      this.app.root.findByName('Camera');
    }
    
    // Setup keyboard input
    this.setupKeyboardInput();
    
    // Setup mouse input
    this.setupMouseInput();
    
    // Disable context menu
    this.app.mouse.disableContextMenu();
    
    console.log('[FPSController] Initialized');
  }
  
  setupKeyboardInput() {
    const keyboard = this.app.keyboard;
    
    // Key down handlers
    keyboard.on('keydown', (event) => {
      switch (event.key) {
        case KEY_W:
          this.keys.forward = true;
          break;
        case KEY_S:
          this.keys.backward = true;
          break;
        case KEY_A:
          this.keys.left = true;
          break;
        case KEY_D:
          this.keys.right = true;
          break;
        case KEY_SPACE:
          if (!this.keys.jump) {
            this.keys.jump = true;
            this.tryJump();
          }
          break;
        case KEY_SHIFT:
          if (!this.keys.sprint) {
            this.keys.sprint = true;
            this.isSprinting = true;
          }
          break;
      }
    });
    
    // Key up handlers
    keyboard.on('keyup', (event) => {
      switch (event.key) {
        case KEY_W:
          this.keys.forward = false;
          break;
        case KEY_S:
          this.keys.backward = false;
          break;
        case KEY_A:
          this.keys.left = false;
          break;
        case KEY_D:
          this.keys.right = false;
          break;
        case KEY_SPACE:
          this.keys.jump = false;
          this.canJump = true;
          break;
        case KEY_SHIFT:
          this.keys.sprint = false;
          this.isSprinting = false;
          break;
      }
    });
  }
  
  setupMouseInput() {
    const mouse = this.app.mouse;
    
    // Enable pointer lock on click
    this.app.mouse.on('mousedown', () => {
      if (!this.isPointerLocked) {
        mouse.enablePointerLock();
      }
    });
    
    // Handle pointer lock change
    document.addEventListener('pointerlockchange', () => {
      this.isPointerLocked = document.pointerLockElement === this.app.graphicsDevice.canvas;
      if (this.onStateChange) {
        this.onStateChange('pointerLock', this.isPointerLocked);
      }
    });
    
    // Mouse move for camera rotation
    mouse.on('mousemove', (event) => {
      if (this.isPointerLocked) {
        this.handleMouseLook(event.dx, event.dy);
      }
    });
  }
  
  handleMouseLook(dx, dy) {
    // Update yaw (horizontal rotation)
    this.cameraYaw -= dx * this.mouseSensitivity;
    
    // Update pitch (vertical rotation) with clamping
    this.cameraPitch -= dy * this.mouseSensitivity;
    this.cameraPitch = Math.max(-this.maxPitch, Math.min(this.maxPitch, this.cameraPitch));
    
    // Apply rotation to camera
    if (this.camera) {
      // Create rotation quaternions
      const yawQuat = new Quat();
      const pitchQuat = new Quat();
      const finalQuat = new Quat();
      
      yawQuat.setFromAxisAngle(Vec3.Y, this.cameraYaw);
      pitchQuat.setFromAxisAngle(new Vec3(1, 0, 0), this.cameraPitch);
      
      finalQuat.mul2(yawQuat, pitchQuat);
      this.camera.setRotation(finalQuat);
    }
  }
  
  tryJump() {
    // Coyote time - allow jumping shortly after leaving ground
    const canJumpNow = this.isGrounded || 
      (this.app.graphicsDevice.frame * (1/60) - this.lastGroundedTime < this.coyoteTime);
    
    if (canJumpNow && this.canJump) {
      this.verticalVelocity.y = this.jumpForce;
      this.isGrounded = false;
      this.canJump = false;
      this.lastGroundedTime = -1000; // Prevent double jump
      
      if (this.onStateChange) {
        this.onStateChange('jump', true);
      }
      
      console.log('[FPSController] Jump!');
    }
  }
  
  update(dt) {
    // Update ground check
    this.checkGround();
    
    // Apply gravity
    this.applyGravity(dt);
    
    // Calculate movement direction
    this.updateMovement(dt);
    
    // Apply final velocity
    this.applyVelocity(dt);
    
    // Update HUD info if callback exists
    if (this.onStateChange) {
      this.onStateChange('velocity', this.velocity.clone());
      this.onStateChange('position', this.player.getPosition().clone());
      this.onStateChange('grounded', this.isGrounded);
    }
  }
  
  checkGround() {
    const playerPos = this.player.getPosition();
    const checkDistance = this.groundCheckDistance + 0.1;
    
    // Raycast downward from player center
    const start = new Vec3(playerPos.x, playerPos.y + 0.1, playerPos.z);
    const end = new Vec3(playerPos.x, playerPos.y - checkDistance, playerPos.z);
    
    const result = this.app.systems.rigidbody?.raycastFirst(start, end);
    
    if (result) {
      const wasGrounded = this.isGrounded;
      this.isGrounded = true;
      this.groundNormal = result.normal;
      
      // Snap to ground if we fell slightly through
      if (result.point.y > playerPos.y - this.groundCheckDistance) {
        const snapHeight = result.point.y + this.playerRadius;
        if (playerPos.y > snapHeight) {
          this.player.setPosition(playerPos.x, snapHeight, playerPos.z);
        }
      }
      
      // Track last grounded time for coyote time
      if (!wasGrounded && this.isGrounded) {
        this.lastGroundedTime = this.app.graphicsDevice.frame * (1/60);
      }
    } else {
      this.isGrounded = false;
    }
    
    // Check ground in a small radius for slopes
    this.checkSlopeGround();
  }
  
  checkSlopeGround() {
    if (!this.isGrounded) return;
    
    // Check multiple points around the player for slope detection
    const playerPos = this.player.getPosition();
    const radius = this.playerRadius * 0.8;
    
    const checkPoints = [
      new Vec3(playerPos.x + radius, playerPos.y + 0.5, playerPos.z),
      new Vec3(playerPos.x - radius, playerPos.y + 0.5, playerPos.z),
      new Vec3(playerPos.x, playerPos.y + 0.5, playerPos.z + radius),
      new Vec3(playerPos.x, playerPos.y + 0.5, playerPos.z - radius)
    ];
    
    let maxSlopeAngle = 0;
    
    for (const start of checkPoints) {
      const end = new Vec3(start.x, start.y - 2, start.z);
      const result = this.app.systems.rigidbody?.raycastFirst(start, end);
      
      if (result) {
        // Calculate angle between normal and up vector
        const angle = Math.acos(this.groundNormal.dot(result.normal)) * (180 / Math.PI);
        maxSlopeAngle = Math.max(maxSlopeAngle, angle);
      }
    }
    
    // If slope is too steep, slide down
    if (maxSlopeAngle > this.maxSlopeAngle) {
      // Calculate slide direction
      const slideDir = new Vec3();
      slideDir.copy(this.groundNormal);
      slideDir.y = 0;
      slideDir.normalize();
      
      // Apply sliding
      const slideForce = Math.tan((maxSlopeAngle - this.maxSlopeAngle) * (Math.PI / 180)) * Math.abs(this.gravity);
      this.horizontalVelocity.add(slideDir.mulScalar(slideForce * (1/60)));
    }
  }
  
  applyGravity(dt) {
    if (!this.isGrounded) {
      this.verticalVelocity.y += this.gravity * dt;
      
      // Clamp vertical velocity
      this.verticalVelocity.y = Math.max(-this.maxVerticalSpeed, 
        Math.min(this.maxVerticalSpeed, this.verticalVelocity.y));
    } else {
      // Reset vertical velocity when grounded
      this.verticalVelocity.y = Math.min(0, this.verticalVelocity.y);
    }
  }
  
  updateMovement(dt) {
    // Get camera forward and right vectors (ignore pitch)
    let forward = new Vec3(0, 0, -1);
    let right = new Vec3(1, 0, 0);
    
    if (this.camera) {
      const cameraRot = this.camera.getRotation();
      forward = new Vec3(0, 0, -1);
      right = new Vec3(1, 0, 0);
      
      forward = cameraRot.xAxis.clone();
      forward.y = 0;
      forward.normalize();
      
      right = cameraRot.yAxis.clone();
      right.y = 0;
      right.normalize();
    }
    
    // Calculate target direction from input
    const moveDir = new Vec3();
    
    if (this.keys.forward) moveDir.add(forward);
    if (this.keys.backward) moveDir.sub(forward);
    if (this.keys.right) moveDir.add(right);
    if (this.keys.left) moveDir.sub(right);
    
    // Normalize if needed
    if (moveDir.length() > 0) {
      moveDir.normalize();
    }
    
    // Determine target speed
    let targetSpeed = this.walkSpeed;
    if (this.isSprinting && this.keys.forward) {
      targetSpeed = this.sprintSpeed;
    } else if (this.isCrouching) {
      targetSpeed = this.crouchSpeed;
    }
    
    // Smoothly interpolate to target speed
    if (moveDir.length() > 0) {
      // Accelerate
      this.currentSpeed = Math.min(targetSpeed, this.currentSpeed + this.acceleration * dt);
    } else {
      // Decelerate
      this.currentSpeed = Math.max(0, this.currentSpeed - this.deceleration * dt);
    }
    
    // Set horizontal velocity
    this.horizontalVelocity.x = moveDir.x * this.currentSpeed;
    this.horizontalVelocity.z = moveDir.z * this.currentSpeed;
  }
  
  applyVelocity(dt) {
    // Combine velocities
    this.velocity.x = this.horizontalVelocity.x;
    this.velocity.y = this.verticalVelocity.y;
    this.velocity.z = this.horizontalVelocity.z;
    
    // Get current position
    const pos = this.player.getPosition();
    
    // Calculate new position
    const newPos = new Vec3();
    newPos.x = pos.x + this.velocity.x * dt;
    newPos.y = pos.y + this.velocity.y * dt;
    newPos.z = pos.z + this.velocity.z * dt;
    
    // Prevent falling through the world (floor at y = 0)
    if (newPos.y < this.playerRadius) {
      newPos.y = this.playerRadius;
      this.velocity.y = 0;
      this.isGrounded = true;
    }
    
    // Set position
    this.player.setPosition(newPos);
  }
  
  /**
   * Lock the pointer for FPS controls
   */
  lockPointer() {
    this.app.mouse.enablePointerLock();
  }
  
  /**
   * Unlock the pointer
   */
  unlockPointer() {
    document.exitPointerLock();
  }
  
  /**
   * Teleport player to position
   */
  teleport(position) {
    this.player.setPosition(position.x, position.y, position.z);
    this.velocity.set(0, 0, 0);
    this.horizontalVelocity.set(0, 0, 0);
    this.verticalVelocity.set(0, 0, 0);
  }
  
  /**
   * Set player height (for crouching, etc.)
   */
  setPlayerHeight(height) {
    this.playerHeight = height;
    this.eyeHeight = height - 0.2;
  }
  
  /**
   * Get current speed
   */
  getCurrentSpeed() {
    return this.currentSpeed;
  }
  
  /**
   * Check if moving
   */
  isMoving() {
    return this.currentSpeed > 0.1;
  }
  
  /**
   * Get movement direction (normalized)
   */
  getMovementDirection() {
    const dir = new Vec3();
    if (this.keys.forward) dir.z -= 1;
    if (this.keys.backward) dir.z += 1;
    if (this.keys.right) dir.x += 1;
    if (this.keys.left) dir.x -= 1;
    if (dir.length() > 0) {
      dir.normalize();
    }
    return dir;
  }
}

export default FPSController;
