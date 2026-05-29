/**
 * TouchControls - Improved Mobile touch input handler for PlayCanvas FPS
 * 
 * Features:
 * - Virtual joystick on left side for movement
 * - Touch drag on right side for camera look (simultaneous with joystick)
 * - Jump button
 * - Auto landscape rotation on mobile
 */

export class TouchControls {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.joystickRadius = options.joystickRadius || 70;
    this.joystickDeadzone = options.joystickDeadzone || 0.15;
    this.lookSensitivity = options.lookSensitivity || 0.4;
    
    // Joystick state
    this.joystickActive = false;
    this.joystickTouchId = null;
    this.joystickStart = { x: 0, y: 0 };
    this.joystickCurrent = { x: 0, y: 0 };
    this.joystickOutput = { x: 0, y: 0 };
    
    // Look state - look is handled by ANY touch NOT on joystick or buttons
    this.lookTouchId = null;
    this.lookLastPos = { x: 0, y: 0 };
    this.lookDelta = { x: 0, y: 0 };
    this.lookActive = false;
    
    // Action state
    this.jumpPressed = false;
    this.sprintPressed = false;
    
    // Track all touches for multi-touch support
    this.touches = new Map();
    
    // DOM elements
    this.joystickContainer = null;
    this.joystickThumb = null;
    this.joystickBase = null;
    this.jumpButton = null;
    this.sprintButton = null;
    
    // Callbacks
    this.onJoystickMove = null;
    this.onLook = null;
    this.onJump = null;
    this.onSprint = null;
    
    this.isMobile = this.detectMobile();
    this.elements = {};
  }

  detectMobile() {
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
           (navigator.maxTouchPoints > 0 && window.innerWidth < 1024);
  }

  // Request fullscreen landscape orientation
  async requestLandscape() {
    if (!this.isMobile) return;
    
    try {
      // Try to lock to landscape
      if (screen.orientation && screen.orientation.lock) {
        await screen.orientation.lock('landscape');
        console.log('[TouchControls] Screen locked to landscape');
      } else if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        console.log('[TouchControls] Entered fullscreen');
      }
    } catch (e) {
      console.log('[TouchControls] Could not lock orientation:', e);
    }
  }

  createUI() {
    // Create joystick container (moves with thumb position)
    this.joystickContainer = document.createElement('div');
    this.joystickContainer.className = 'touch-joystick-container';
    this.joystickContainer.style.cssText = `
      position: fixed;
      pointer-events: none;
      z-index: 1000;
      display: none;
    `;

    // Create joystick base (static position)
    this.joystickBase = document.createElement('div');
    this.joystickBase.className = 'touch-joystick-base';
    this.joystickBase.style.cssText = `
      position: fixed;
      bottom: 40px;
      left: 40px;
      width: 140px;
      height: 140px;
      background: rgba(0, 0, 0, 0.3);
      border: 3px solid rgba(0, 212, 255, 0.4);
      border-radius: 50%;
      touch-action: none;
      backdrop-filter: blur(4px);
      -webkit-backdrop-filter: blur(4px);
    `;

    // Create joystick thumb
    this.joystickThumb = document.createElement('div');
    this.joystickThumb.className = 'touch-joystick-thumb';
    this.joystickThumb.style.cssText = `
      position: absolute;
      width: 60px;
      height: 60px;
      background: radial-gradient(circle, rgba(0, 212, 255, 0.9) 0%, rgba(0, 150, 200, 0.7) 100%);
      border: 3px solid rgba(0, 212, 255, 1);
      border-radius: 50%;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      box-shadow: 
        0 0 20px rgba(0, 212, 255, 0.6),
        inset 0 0 15px rgba(255, 255, 255, 0.3);
    `;

    this.joystickBase.appendChild(this.joystickThumb);
    this.joystickContainer.appendChild(this.joystickBase);

    // Create jump button
    this.jumpButton = document.createElement('button');
    this.jumpButton.className = 'touch-action-btn touch-jump-btn';
    this.jumpButton.innerHTML = `
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 19V5M5 12l7-7 7 7"/>
      </svg>
    `;
    this.jumpButton.style.cssText = `
      position: fixed;
      bottom: 40px;
      right: 40px;
      width: 80px;
      height: 80px;
      background: rgba(123, 44, 191, 0.6);
      border: 3px solid rgba(123, 44, 191, 1);
      border-radius: 50%;
      color: white;
      touch-action: none;
      z-index: 1000;
      display: none;
      user-select: none;
      -webkit-user-select: none;
      backdrop-filter: blur(4px);
      -webkit-backdrop-filter: blur(4px);
      box-shadow: 0 4px 20px rgba(123, 44, 191, 0.4);
    `;

    // Create look zone indicator (full right half)
    const lookZone = document.createElement('div');
    lookZone.className = 'touch-look-zone';
    lookZone.style.cssText = `
      position: fixed;
      top: 0;
      right: 0;
      width: 50%;
      height: 100%;
      pointer-events: auto;
      touch-action: none;
      z-index: 998;
      display: none;
    `;

    // Add to DOM
    document.body.appendChild(this.joystickContainer);
    document.body.appendChild(this.joystickBase);
    document.body.appendChild(this.jumpButton);
    document.body.appendChild(lookZone);

    // Store references
    this.elements.joystickContainer = this.joystickContainer;
    this.elements.joystickBase = this.joystickBase;
    this.elements.joystickThumb = this.joystickThumb;
    this.elements.jumpButton = this.jumpButton;
    this.elements.lookZone = lookZone;

    // Setup event listeners
    this.setupEventListeners();
  }

  setupEventListeners() {
    // Use document-level touch events for better multi-touch handling
    document.addEventListener('touchstart', (e) => this.onTouchStart(e), { passive: false });
    document.addEventListener('touchmove', (e) => this.onTouchMove(e), { passive: false });
    document.addEventListener('touchend', (e) => this.onTouchEnd(e), { passive: false });
    document.addEventListener('touchcancel', (e) => this.onTouchEnd(e), { passive: false });
  }

  onTouchStart(e) {
    e.preventDefault();
    
    for (const touch of e.changedTouches) {
      const x = touch.clientX;
      const y = touch.clientY;
      const jumpRect = this.jumpButton.getBoundingClientRect();

      // Check if touch is on jump button
      if (this.isInsideRect(x, y, jumpRect)) {
        this.touches.set(touch.identifier, { type: 'jump', x, y });
        this.onJumpStart();
        continue;
      }

      // Check if touch is on joystick area (left side of screen)
      if (x < window.innerWidth * 0.4 && this.joystickTouchId === null) {
        this.touches.set(touch.identifier, { type: 'joystick', x, y });
        this.startJoystick(touch);
        continue;
      }

      // Otherwise, it's a look touch (right side of screen)
      if (this.lookTouchId === null) {
        this.touches.set(touch.identifier, { type: 'look', x, y });
        this.startLook(touch);
      }
    }
  }

  onTouchMove(e) {
    e.preventDefault();

    for (const touch of e.changedTouches) {
      const touchData = this.touches.get(touch.identifier);
      if (!touchData) continue;

      if (touchData.type === 'joystick' && touch.identifier === this.joystickTouchId) {
        this.updateJoystick(touch);
      } else if (touchData.type === 'look' && touch.identifier === this.lookTouchId) {
        this.updateLook(touch);
      }
    }
  }

  onTouchEnd(e) {
    e.preventDefault();

    for (const touch of e.changedTouches) {
      const touchData = this.touches.get(touch.identifier);
      if (!touchData) continue;

      if (touchData.type === 'jump') {
        this.onJumpEnd();
      } else if (touchData.type === 'joystick' && touch.identifier === this.joystickTouchId) {
        this.endJoystick();
      } else if (touchData.type === 'look' && touch.identifier === this.lookTouchId) {
        this.endLook();
      }

      this.touches.delete(touch.identifier);
    }
  }

  isInsideRect(x, y, rect) {
    return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
  }

  // Joystick methods
  startJoystick(touch) {
    this.joystickActive = true;
    this.joystickTouchId = touch.identifier;
    
    // Position joystick base at touch point
    this.joystickBase.style.left = `${touch.clientX - 70}px`;
    this.joystickBase.style.bottom = 'auto';
    this.joystickBase.style.top = `${touch.clientY - 70}px`;
    
    this.joystickStart = { x: touch.clientX, y: touch.clientY };
    this.joystickCurrent = { x: touch.clientX, y: touch.clientY };
    
    this.updateJoystickVisual();
  }

  updateJoystick(touch) {
    this.joystickCurrent = { x: touch.clientX, y: touch.clientY };
    this.updateJoystickVisual();
    this.calculateJoystickOutput();
  }

  endJoystick() {
    this.joystickActive = false;
    this.joystickTouchId = null;
    this.joystickOutput = { x: 0, y: 0 };
    
    // Reset thumb position
    this.joystickThumb.style.transform = 'translate(-50%, -50%)';
    
    if (this.onJoystickMove) {
      this.onJoystickMove({ x: 0, y: 0 });
    }
  }

  updateJoystickVisual() {
    if (!this.joystickThumb) return;

    const dx = this.joystickCurrent.x - this.joystickStart.x;
    const dy = this.joystickCurrent.y - this.joystickStart.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const maxDistance = this.joystickRadius;

    // Clamp to radius
    let clampedX = dx;
    let clampedY = dy;
    if (distance > maxDistance) {
      clampedX = (dx / distance) * maxDistance;
      clampedY = (dy / distance) * maxDistance;
    }

    this.joystickThumb.style.transform = `translate(calc(-50% + ${clampedX}px), calc(-50% + ${clampedY}px))`;
  }

  calculateJoystickOutput() {
    const dx = this.joystickCurrent.x - this.joystickStart.x;
    const dy = this.joystickCurrent.y - this.joystickStart.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const maxDistance = this.joystickRadius;

    // Normalize to -1 to 1
    let normalizedX = dx / maxDistance;
    let normalizedY = dy / maxDistance;

    // Clamp to unit circle
    const magnitude = Math.sqrt(normalizedX * normalizedX + normalizedY * normalizedY);
    if (magnitude > 1) {
      normalizedX /= magnitude;
      normalizedY /= magnitude;
    }

    // Apply deadzone
    if (Math.abs(normalizedX) < this.joystickDeadzone) normalizedX = 0;
    if (Math.abs(normalizedY) < this.joystickDeadzone) normalizedY = 0;

    this.joystickOutput = { x: normalizedX, y: normalizedY };

    if (this.onJoystickMove) {
      this.onJoystickMove(this.joystickOutput);
    }
  }

  // Look methods
  startLook(touch) {
    this.lookActive = true;
    this.lookTouchId = touch.identifier;
    this.lookLastPos = { x: touch.clientX, y: touch.clientY };
    this.lookDelta = { x: 0, y: 0 };
  }

  updateLook(touch) {
    const dx = touch.clientX - this.lookLastPos.x;
    const dy = touch.clientY - this.lookLastPos.y;

    this.lookDelta = {
      x: dx * this.lookSensitivity,
      y: dy * this.lookSensitivity
    };

    this.lookLastPos = { x: touch.clientX, y: touch.clientY };

    if (this.onLook) {
      this.onLook(this.lookDelta);
    }
  }

  endLook() {
    this.lookActive = false;
    this.lookTouchId = null;
    this.lookDelta = { x: 0, y: 0 };
  }

  // Button handlers
  onJumpStart() {
    this.jumpPressed = true;
    this.jumpButton.style.transform = 'scale(0.9)';
    this.jumpButton.style.background = 'rgba(123, 44, 191, 0.9)';
    
    if (this.onJump) {
      this.onJump(true);
    }
  }

  onJumpEnd() {
    this.jumpPressed = false;
    this.jumpButton.style.transform = 'scale(1)';
    this.jumpButton.style.background = 'rgba(123, 44, 191, 0.6)';
    
    if (this.onJump) {
      this.onJump(false);
    }
  }

  show() {
    if (this.isMobile) {
      this.joystickBase.style.display = 'block';
      this.jumpButton.style.display = 'flex';
      this.jumpButton.style.alignItems = 'center';
      this.jumpButton.style.justifyContent = 'center';
      this.elements.lookZone.style.display = 'block';
    }
  }

  hide() {
    if (this.joystickBase) {
      this.joystickBase.style.display = 'none';
    }
    if (this.jumpButton) {
      this.jumpButton.style.display = 'none';
    }
    if (this.elements.lookZone) {
      this.elements.lookZone.style.display = 'none';
    }
  }

  destroy() {
    // Remove DOM elements
    if (this.joystickContainer) {
      this.joystickContainer.remove();
    }
    if (this.joystickBase) {
      this.joystickBase.remove();
    }
    if (this.jumpButton) {
      this.jumpButton.remove();
    }
    if (this.elements.lookZone) {
      this.elements.lookZone.remove();
    }
    
    // Remove event listeners
    document.removeEventListener('touchstart', this.onTouchStart);
    document.removeEventListener('touchmove', this.onTouchMove);
    document.removeEventListener('touchend', this.onTouchEnd);
    document.removeEventListener('touchcancel', this.onTouchEnd);
  }
}
